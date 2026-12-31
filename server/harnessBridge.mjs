import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  HARNESS_CATALOG,
  HARNESS_IDS,
  isValidEffort,
  isValidHarnessId,
  isValidModelId,
} from './harnessRegistry.mjs';
import {
  buildChessPrompt,
  extractTextFromCliOutput,
  getLegalMovesForFen,
  parseChessMoveResponse,
} from './moveParser.mjs';

const IS_WIN = process.platform === 'win32';
const ANSI_REGEX = /\u001b\[[0-9;]*[a-zA-Z]/g;

const CHESS_OUTPUT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    move: { type: 'string', description: 'Exact legal UCI chess move, e.g. e2e4 or e7e8q' },
    comment: { type: 'string', description: 'One concise sentence explaining the chess move' },
  },
  required: ['move', 'comment'],
};

/** @type {Map<string, { status: any, checkedAt: number }>} */
const statusCache = new Map();
const STATUS_CACHE_TTL_MS = 12_000;

/** @type {Map<string, {
 *   id: string,
 *   harnessId: string,
 *   state: 'running' | 'completed' | 'failed' | 'cancelled',
 *   startedAt: number,
 *   finishedAt?: number,
 *   verificationUrl?: string,
 *   deviceCode?: string,
 *   output: string,
 *   error?: string,
 *   child?: import('node:child_process').ChildProcess,
 * }>} */
const activeLoginSessions = new Map();

function stripAnsi(str) {
  return (str || '').replace(ANSI_REGEX, '');
}

function killProcessTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (IS_WIN && child.pid) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      child.kill('SIGTERM');
    }
  } catch {
    // ignore cleanup errors
  }
}

/**
 * Spawn a CLI executable cleanly on Windows (.exe / .cmd / .bat) and Unix.
 * @param {string} binaryPath
 * @param {string[]} args
 * @param {{ stdin?: string, timeoutMs?: number, signal?: AbortSignal, cwd?: string }} [options]
 * @returns {Promise<{ code: number | null, stdout: string, stderr: string, timedOut: boolean, aborted: boolean }>}
 */
export function runCli(binaryPath, args, options = {}) {
  const { stdin, timeoutMs = 60_000, signal, cwd = os.tmpdir() } = options;

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      resolve({ code: null, stdout: '', stderr: 'Aborted', timedOut: false, aborted: true });
      return;
    }

    const isBatchScript = IS_WIN && /\.(cmd|bat)$/i.test(binaryPath);
    const spawnCmd = isBatchScript ? process.env.ComSpec || 'cmd.exe' : binaryPath;
    const spawnArgs = isBatchScript ? ['/d', '/s', '/c', binaryPath, ...args] : args;

    let child;
    try {
      child = spawn(spawnCmd, spawnArgs, {
        cwd,
        env: { ...process.env, NO_COLOR: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      reject(err);
      return;
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let aborted = false;
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve(result);
    };

    const onAbort = () => {
      aborted = true;
      killProcessTree(child);
      finish({ code: null, stdout, stderr: stderr || 'Cancelled', timedOut: false, aborted: true });
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(err);
    });

    child.on('close', (code) => {
      finish({ code, stdout, stderr, timedOut, aborted });
    });

    if (stdin !== undefined) {
      child.stdin?.end(stdin, 'utf8');
    } else {
      child.stdin?.end();
    }
  });
}

function getCandidatePaths(harnessId) {
  const home = os.homedir();
  const localAppData = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');

  const envMap = {
    antigravity: process.env.AGY_CLI_PATH,
    codex: process.env.CODEX_CLI_PATH,
    claude: process.env.CLAUDE_CLI_PATH,
  };

  const candidates = [];
  if (envMap[harnessId]) {
    candidates.push(envMap[harnessId]);
  }

  if (IS_WIN) {
    if (harnessId === 'antigravity') {
      candidates.push(
        path.join(home, '.local', 'bin', 'agy.exe'),
        path.join(home, '.local', 'bin', 'agy.cmd'),
        path.join(localAppData, 'antigravity-cli', 'agy.exe'),
        path.join(localAppData, 'Programs', 'antigravity-cli', 'agy.exe'),
        path.join(localAppData, 'Programs', 'antigravity', 'resources', 'app', 'bin', 'agy.cmd'),
        path.join(home, '.antigravity', 'bin', 'agy.exe'),
        path.join(appData, 'npm', 'agy.cmd')
      );
    } else if (harnessId === 'codex') {
      candidates.push(
        path.join(appData, 'npm', 'codex.cmd'),
        path.join(home, '.local', 'bin', 'codex.exe')
      );
    } else if (harnessId === 'claude') {
      candidates.push(
        path.join(home, '.local', 'bin', 'claude.exe'),
        path.join(localAppData, 'Programs', 'claude', 'claude.exe'),
        path.join(appData, 'npm', 'claude.cmd')
      );
    }
  } else {
    const cliName = HARNESS_CATALOG[harnessId].cliName;
    candidates.push(
      path.join(home, '.local', 'bin', cliName),
      `/usr/local/bin/${cliName}`,
      `/opt/homebrew/bin/${cliName}`
    );
  }

  return candidates;
}

/**
 * Locate the executable for a harness CLI on PATH or standard install paths.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 * @returns {Promise<string | null>}
 */
export async function resolveHarnessBinary(harnessId) {
  const cliName = HARNESS_CATALOG[harnessId].cliName;

  // 1. Check explicit env override first
  const envCandidates = getCandidatePaths(harnessId);
  if (
    (harnessId === 'antigravity' && process.env.AGY_CLI_PATH) ||
    (harnessId === 'codex' && process.env.CODEX_CLI_PATH) ||
    (harnessId === 'claude' && process.env.CLAUDE_CLI_PATH)
  ) {
    if (fs.existsSync(envCandidates[0])) {
      return envCandidates[0];
    }
  }

  // 2. Search PATH using `where` (Windows) or `which` (Unix)
  try {
    const locator = IS_WIN ? 'where.exe' : 'which';
    const res = await runCli(locator, [cliName], { timeoutMs: 4000 });
    if (res.code === 0 && res.stdout.trim()) {
      const paths = res.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line && fs.existsSync(line));

      if (paths.length > 0) {
        if (IS_WIN) {
          // Prefer .exe over .cmd over .bat; skip extensionless Unix shims and .ps1
          const exe = paths.find((p) => /\.exe$/i.test(p));
          if (exe) return exe;
          const cmd = paths.find((p) => /\.(cmd|bat)$/i.test(p));
          if (cmd) return cmd;
        }
        return paths[0];
      }
    }
  } catch {
    // fall through to candidate paths
  }

  // 3. Check standard install directories
  for (const candidate of envCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Parse live model IDs from `agy models` output (JSON or plain text lines).
 * @param {string} raw
 * @returns {Array<{ id: string, label: string, tier?: string }>}
 */
function parseDiscoveredAgyModels(raw) {
  const clean = stripAnsi(raw).trim();
  if (!clean) return [];

  // Try JSON first
  try {
    const parsed = JSON.parse(clean);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.models)
        ? parsed.models
        : [];
    const results = [];
    for (const item of list) {
      if (typeof item === 'string' && isValidModelId(item)) {
        results.push({ id: item, label: item, tier: 'Live' });
      } else if (item && typeof item === 'object' && typeof item.id === 'string' && isValidModelId(item.id)) {
        results.push({
          id: item.id,
          label: typeof item.name === 'string' ? item.name : typeof item.label === 'string' ? item.label : item.id,
          tier: 'Live',
        });
      }
    }
    if (results.length > 0) return results;
  } catch {
    // fall back to text parsing
  }

  const discovered = [];
  const seen = new Set();
  for (const line of clean.split(/\r?\n/)) {
    const match = line.trim().match(/^([a-z][a-z0-9._:/-]{2,64})\b/i);
    if (!match) continue;
    const id = match[1];
    if (
      /^(model|name|id|available|default|alias|usage|error|warning|antigravity|agy)$/i.test(id)
    ) {
      continue;
    }
    if (!seen.has(id) && (id.includes('-') || id.includes('.'))) {
      seen.add(id);
      discovered.push({ id, label: id, tier: 'Live' });
    }
  }
  return discovered;
}

function mergeModels(discovered, curated) {
  const byId = new Map();
  for (const m of discovered) {
    byId.set(m.id, m);
  }
  for (const m of curated) {
    if (!byId.has(m.id)) {
      byId.set(m.id, m);
    }
  }
  return Array.from(byId.values());
}

/**
 * Load live Codex models from Codex CLI's local non-secret models_cache.json if present.
 * @returns {Array<{ id: string, label: string, tier?: string }>}
 */
function readCodexCachedModels() {
  try {
    const codexHome = process.env.CODEX_HOME || path.join(os.homedir(), '.codex');
    const cachePath = path.join(codexHome, 'models_cache.json');
    if (!fs.existsSync(cachePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    const list = Array.isArray(parsed?.models) ? parsed.models : [];
    const visible = list
      .filter(
        (m) =>
          m &&
          typeof m.slug === 'string' &&
          isValidModelId(m.slug) &&
          m.visibility !== 'hide'
      )
      .sort((a, b) => {
        const pa = typeof a.priority === 'number' ? a.priority : 999;
        const pb = typeof b.priority === 'number' ? b.priority : 999;
        return pa - pb;
      });
    return visible.map((m) => ({
      id: m.slug,
      label: typeof m.display_name === 'string' && m.display_name.trim() ? m.display_name.trim() : m.slug,
      tier: typeof m.default_reasoning_level === 'string' ? m.default_reasoning_level : 'Codex',
    }));
  } catch {
    return [];
  }
}

/**
 * Extract a concise, user-friendly error message from harness CLI output.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 * @param {string} stdout
 * @param {string} stderr
 * @param {number | null} code
 */
function formatCliError(harnessId, stdout, stderr, code) {
  const cleanOut = stripAnsi(stdout).trim();
  const cleanErr = stripAnsi(stderr).trim();

  if (harnessId === 'claude' || harnessId === 'antigravity') {
    for (const candidate of [cleanOut, cleanErr]) {
      if (!candidate) continue;
      try {
        const obj = JSON.parse(candidate);
        if (obj && typeof obj === 'object') {
          if (typeof obj.result === 'string' && obj.result.trim()) return obj.result.trim();
          if (typeof obj.error === 'string' && obj.error.trim()) return obj.error.trim();
          if (obj.error && typeof obj.error.message === 'string') return obj.error.message.trim();
          if (typeof obj.message === 'string' && obj.message.trim()) return obj.message.trim();
        }
      } catch {
        // not JSON
      }
    }
  }

  if (harnessId === 'codex') {
    const combined = `${cleanErr}\n${cleanOut}`;
    const errLines = combined
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => /^ERROR:/i.test(l));
    if (errLines.length > 0) {
      return errLines[errLines.length - 1].replace(/^ERROR:\s*/i, '').trim();
    }
  }

  const fallback = (cleanErr || cleanOut).split(/\r?\n/).filter(Boolean).slice(-3).join(' ');
  return fallback || `${HARNESS_CATALOG[harnessId].name} exited with code ${code}`;
}

/**
 * Inspect installation, version, auth status, and available models for one harness.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 * @param {{ forceRefresh?: boolean }} [options]
 */
export async function getHarnessStatus(harnessId, options = {}) {
  if (!isValidHarnessId(harnessId)) {
    throw new Error(`Unknown harness: ${harnessId}`);
  }

  const cached = statusCache.get(harnessId);
  if (!options.forceRefresh && cached && Date.now() - cached.checkedAt < STATUS_CACHE_TTL_MS) {
    return cached.status;
  }

  const meta = HARNESS_CATALOG[harnessId];
  const binaryPath = await resolveHarnessBinary(harnessId);
  const installCommand = IS_WIN ? meta.installCommandWin : meta.installCommandUnix;

  if (!binaryPath) {
    const status = {
      id: meta.id,
      name: meta.name,
      cliName: meta.cliName,
      provider: meta.provider,
      description: meta.description,
      installed: false,
      authenticated: false,
      version: null,
      accountLabel: null,
      authMethod: null,
      installCommand,
      docsUrl: meta.docsUrl,
      defaultModel: meta.defaultModel,
      supportsEffort: meta.supportsEffort,
      models: meta.models,
      statusMessage: `${meta.cliName} CLI not found on PATH`,
    };
    statusCache.set(harnessId, { status, checkedAt: Date.now() });
    return status;
  }

  let version = null;
  let authenticated = false;
  let accountLabel = null;
  let authMethod = null;
  let statusMessage = null;
  let models = meta.models;

  try {
    const verRes = await runCli(binaryPath, ['--version'], { timeoutMs: 6000 });
    if (verRes.code === 0) {
      version = stripAnsi(verRes.stdout || verRes.stderr).trim().split(/\r?\n/)[0] || null;
    }
  } catch {
    // ignore version failure
  }

  if (harnessId === 'claude') {
    try {
      const authRes = await runCli(binaryPath, ['auth', 'status'], { timeoutMs: 8000 });
      const raw = stripAnsi(authRes.stdout).trim();
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          authenticated = Boolean(parsed.loggedIn);
          authMethod = parsed.authMethod || null;
          if (authenticated) {
            const sub = parsed.subscriptionType ? ` (${parsed.subscriptionType})` : '';
            accountLabel = parsed.email ? `${parsed.email}${sub}` : `${authMethod || 'Signed in'}${sub}`;
          }
        } catch {
          authenticated = authRes.code === 0 && /logged\s*in/i.test(raw);
          accountLabel = authenticated ? 'Signed in' : null;
        }
      }
      if (!authenticated) {
        statusMessage = 'Sign in with Claude Code to play against Claude models.';
      }
    } catch (err) {
      statusMessage = err instanceof Error ? err.message : 'Unable to check Claude auth status.';
    }
  } else if (harnessId === 'codex') {
    try {
      const authRes = await runCli(binaryPath, ['login', 'status'], { timeoutMs: 8000 });
      const combined = stripAnsi(`${authRes.stdout}\n${authRes.stderr}`).trim();
      const isLoggedIn =
        authRes.code === 0 &&
        /logged\s*in/i.test(combined) &&
        !/not\s+logged\s+in/i.test(combined);
      authenticated = isLoggedIn;
      if (isLoggedIn) {
        const line = combined.split(/\r?\n/).find((l) => /logged\s*in/i.test(l)) || combined;
        accountLabel = line.replace(/^logged\s+in\s+(using|with|as)\s+/i, '').trim() || 'Signed in';
        authMethod = /chatgpt/i.test(line) ? 'ChatGPT' : /api/i.test(line) ? 'API Key' : 'Codex';
      } else {
        statusMessage = 'Sign in with Codex (ChatGPT or API key) to play against OpenAI models.';
      }
      const cachedCodexModels = readCodexCachedModels();
      if (cachedCodexModels.length > 0) {
        models = cachedCodexModels;
      }
    } catch (err) {
      statusMessage = err instanceof Error ? err.message : 'Unable to check Codex login status.';
    }
  } else if (harnessId === 'antigravity') {
    try {
      const modelsRes = await runCli(binaryPath, ['models'], { timeoutMs: 10_000 });
      const combined = stripAnsi(`${modelsRes.stdout}\n${modelsRes.stderr}`).trim();
      const needsAuth = /not\s+(logged|signed|authenticated)|login|unauthorized|credentials/i.test(
        combined
      );
      if (modelsRes.code === 0 && !needsAuth) {
        authenticated = true;
        authMethod = 'Google Account';
        accountLabel = 'Google Account';
        const discovered = parseDiscoveredAgyModels(modelsRes.stdout);
        if (discovered.length > 0) {
          models = mergeModels(discovered, meta.models);
        }
      } else {
        authenticated = false;
        statusMessage = 'Sign in with Antigravity to play against Gemini & partner models.';
      }
    } catch (err) {
      statusMessage = err instanceof Error ? err.message : 'Unable to check Antigravity status.';
    }
  }

  const status = {
    id: meta.id,
    name: meta.name,
    cliName: meta.cliName,
    provider: meta.provider,
    description: meta.description,
    installed: true,
    authenticated,
    version,
    accountLabel,
    authMethod,
    installCommand,
    docsUrl: meta.docsUrl,
    defaultModel: models[0]?.id || meta.defaultModel,
    supportsEffort: meta.supportsEffort,
    models,
    statusMessage,
  };

  statusCache.set(harnessId, { status, checkedAt: Date.now() });
  return status;
}

export async function getAllHarnessesStatus(options = {}) {
  const results = await Promise.all(HARNESS_IDS.map((id) => getHarnessStatus(id, options)));
  return {
    platform: process.platform,
    harnesses: results,
    checkedAt: Date.now(),
  };
}

/**
 * Start a harness CLI OAuth/browser login session.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 * @param {{ method?: string }} [options]
 */
export async function startHarnessLogin(harnessId, options = {}) {
  if (!isValidHarnessId(harnessId)) {
    throw new Error(`Unknown harness: ${harnessId}`);
  }

  const binaryPath = await resolveHarnessBinary(harnessId);
  if (!binaryPath) {
    const meta = HARNESS_CATALOG[harnessId];
    throw new Error(
      `${meta.name} CLI (${meta.cliName}) is not installed on this machine. Install it first to sign in.`
    );
  }

  // Cancel any stale running login session for this harness
  const existing = activeLoginSessions.get(harnessId);
  if (existing && existing.state === 'running' && existing.child) {
    killProcessTree(existing.child);
    existing.state = 'cancelled';
  }

  let args;
  if (harnessId === 'claude') {
    args = options.method === 'console' ? ['auth', 'login', '--console'] : ['auth', 'login', '--claudeai'];
  } else if (harnessId === 'codex') {
    args = options.method === 'device' ? ['login', '--device-auth'] : ['login'];
  } else {
    args = ['acp', '--login'];
  }

  const isBatchScript = IS_WIN && /\.(cmd|bat)$/i.test(binaryPath);
  const spawnCmd = isBatchScript ? process.env.ComSpec || 'cmd.exe' : binaryPath;
  const spawnArgs = isBatchScript ? ['/d', '/s', '/c', binaryPath, ...args] : args;

  const session = {
    id: randomUUID(),
    harnessId,
    state: 'running',
    startedAt: Date.now(),
    verificationUrl: undefined,
    deviceCode: undefined,
    output: '',
    error: undefined,
    child: undefined,
  };

  const child = spawn(spawnCmd, spawnArgs, {
    cwd: os.tmpdir(),
    env: { ...process.env, NO_COLOR: '1' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  session.child = child;
  activeLoginSessions.set(harnessId, session);

  const appendOutput = (chunk) => {
    const clean = stripAnsi(chunk.toString('utf8'));
    session.output = (session.output + clean).slice(-4000);
    if (!session.verificationUrl) {
      const urlMatch = session.output.match(/https?:\/\/[^\s"'<>]+/i);
      if (urlMatch) {
        session.verificationUrl = urlMatch[0].replace(/[).,;]+$/, '');
      }
    }
    if (!session.deviceCode) {
      const codeMatch = session.output.match(/\b[A-Z0-9]{4}-[A-Z0-9]{4,5}\b/);
      if (codeMatch) {
        session.deviceCode = codeMatch[0];
      }
    }
  };

  child.stdout?.on('data', appendOutput);
  child.stderr?.on('data', appendOutput);

  child.on('error', (err) => {
    session.state = 'failed';
    session.finishedAt = Date.now();
    session.error = err.message;
  });

  child.on('close', (code) => {
    if (session.state === 'cancelled') return;
    session.finishedAt = Date.now();
    statusCache.delete(harnessId);
    if (code === 0) {
      session.state = 'completed';
    } else {
      session.state = 'failed';
      session.error =
        session.output.trim().split(/\r?\n/).slice(-2).join(' ') ||
        `Login exited with code ${code}`;
    }
  });

  // Wait briefly so we capture any initial OAuth URL or immediate failure
  await new Promise((r) => setTimeout(r, 900));
  return serializeLoginSession(session);
}

export function getLoginSession(harnessId) {
  const session = activeLoginSessions.get(harnessId);
  if (!session) return null;
  return serializeLoginSession(session);
}

export function cancelHarnessLogin(harnessId) {
  const session = activeLoginSessions.get(harnessId);
  if (session && session.state === 'running' && session.child) {
    session.state = 'cancelled';
    session.finishedAt = Date.now();
    killProcessTree(session.child);
  }
  return session ? serializeLoginSession(session) : null;
}

function serializeLoginSession(session) {
  return {
    id: session.id,
    harnessId: session.harnessId,
    state: session.state,
    startedAt: session.startedAt,
    finishedAt: session.finishedAt ?? null,
    verificationUrl: session.verificationUrl ?? null,
    deviceCode: session.deviceCode ?? null,
    output: session.output.trim(),
    error: session.error ?? null,
  };
}

/**
 * Sign out of a harness CLI.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 */
export async function logoutHarness(harnessId) {
  if (!isValidHarnessId(harnessId)) {
    throw new Error(`Unknown harness: ${harnessId}`);
  }
  cancelHarnessLogin(harnessId);

  const binaryPath = await resolveHarnessBinary(harnessId);
  if (!binaryPath) {
    throw new Error(`${HARNESS_CATALOG[harnessId].name} CLI is not installed.`);
  }

  const args =
    harnessId === 'claude' ? ['auth', 'logout'] : harnessId === 'codex' ? ['logout'] : ['logout'];
  const res = await runCli(binaryPath, args, { timeoutMs: 12_000 });
  statusCache.delete(harnessId);

  const nextStatus = await getHarnessStatus(harnessId, { forceRefresh: true });
  return {
    ok: res.code === 0 || !nextStatus.authenticated,
    status: nextStatus,
    message: stripAnsi(res.stdout || res.stderr).trim() || 'Signed out.',
  };
}

/**
 * Run one CLI turn for a specific harness and return the raw assistant text.
 * @param {{
 *   harnessId: 'antigravity' | 'codex' | 'claude',
 *   binaryPath: string,
 *   model: string,
 *   effort?: 'low' | 'medium' | 'high',
 *   prompt: string,
 *   signal?: AbortSignal,
 * }} params
 */
async function invokeHarnessOnce({ harnessId, binaryPath, model, effort, prompt, signal }) {
  if (harnessId === 'claude') {
    const args = [
      '-p',
      '--model',
      model,
      '--output-format',
      'json',
      '--no-session-persistence',
      '--tools',
      '',
      '--disable-slash-commands',
      '--system-prompt',
      'You are playing chess. Choose one legal move from the provided list and reply ONLY with a valid JSON object: {"move":"<uci>","comment":"<short sentence>"}.',
    ];
    if (effort && isValidEffort(effort)) {
      args.push('--effort', effort);
    }

    const res = await runCli(binaryPath, args, {
      stdin: prompt,
      timeoutMs: 90_000,
      signal,
    });

    if (res.aborted) {
      throw new DOMException('Move request cancelled', 'AbortError');
    }
    if (res.timedOut) {
      throw new Error('Claude Code timed out while choosing a move.');
    }
    if (res.code !== 0) {
      throw new Error(formatCliError('claude', res.stdout, res.stderr, res.code));
    }
    return extractTextFromCliOutput('claude', res.stdout);
  }

  if (harnessId === 'codex') {
    const tmpId = randomUUID();
    const schemaPath = path.join(os.tmpdir(), `nocturne-chess-schema-${tmpId}.json`);
    const outPath = path.join(os.tmpdir(), `nocturne-chess-out-${tmpId}.txt`);

    try {
      await fsp.writeFile(schemaPath, JSON.stringify(CHESS_OUTPUT_SCHEMA), 'utf8');
      const args = [
        'exec',
        '--ephemeral',
        '--skip-git-repo-check',
        '-c',
        'approval_policy="never"',
        '--sandbox',
        'read-only',
        '--color',
        'never',
        '--model',
        model,
        '--output-schema',
        schemaPath,
        '-o',
        outPath,
      ];
      if (effort && isValidEffort(effort)) {
        args.push('--effort', effort);
      }
      args.push('-');

      const res = await runCli(binaryPath, args, {
        stdin: prompt,
        timeoutMs: 90_000,
        signal,
      });

      if (res.aborted) {
        throw new DOMException('Move request cancelled', 'AbortError');
      }
      if (res.timedOut) {
        throw new Error('Codex timed out while choosing a move.');
      }

      let messageText = '';
      if (fs.existsSync(outPath)) {
        messageText = (await fsp.readFile(outPath, 'utf8')).trim();
      }

      if (!messageText && res.code !== 0) {
        throw new Error(formatCliError('codex', res.stdout, res.stderr, res.code));
      }

      return messageText || stripAnsi(res.stdout).trim();
    } finally {
      await fsp.rm(schemaPath, { force: true }).catch(() => {});
      await fsp.rm(outPath, { force: true }).catch(() => {});
    }
  }

  // Antigravity (`agy`)
  const args = [
    '-m',
    model,
    '--output-format',
    'json',
    '-p',
    'Choose the best legal chess move for the board state provided on stdin. Respond ONLY with a valid JSON object: {"move":"<uci>","comment":"<short sentence>"}.',
  ];
  if (effort && isValidEffort(effort)) {
    args.push('--effort', effort);
  }

  const res = await runCli(binaryPath, args, {
    stdin: prompt,
    timeoutMs: 90_000,
    signal,
  });

  if (res.aborted) {
    throw new DOMException('Move request cancelled', 'AbortError');
  }
  if (res.timedOut) {
    throw new Error('Antigravity CLI timed out while choosing a move.');
  }
  if (res.code !== 0) {
    throw new Error(formatCliError('antigravity', res.stdout, res.stderr, res.code));
  }

  return extractTextFromCliOutput('antigravity', res.stdout);
}

/**
 * Request a validated chess move from the selected AI harness & model.
 * Automatically retries once if the model produces an illegal or unparseable move.
 * If both attempts fail to produce a legal move, returns `{ resigned: true, ... }`.
 * @param {{
 *   harness: 'antigravity' | 'codex' | 'claude',
 *   model: string,
 *   effort?: 'low' | 'medium' | 'high',
 *   fen: string,
 *   pgn?: string,
 * }} request
 * @param {AbortSignal} [signal]
 * @param {typeof invokeHarnessOnce} [invokeImpl]
 */
export async function requestHarnessMove(request, signal, invokeImpl = invokeHarnessOnce) {
  const { harness, model, effort, fen, pgn } = request || {};

  if (!isValidHarnessId(harness)) {
    throw new Error(`Unsupported harness "${harness}".`);
  }
  if (!isValidModelId(model)) {
    throw new Error('Invalid model identifier.');
  }
  if (typeof fen !== 'string' || !fen.trim()) {
    throw new Error('Missing FEN position.');
  }

  const { chess, sideToMove, legalMoves } = getLegalMovesForFen(fen);
  if (chess.isGameOver() || legalMoves.length === 0) {
    throw new Error('Position has no legal moves.');
  }

  const binaryPath =
    invokeImpl === invokeHarnessOnce ? await resolveHarnessBinary(harness) : 'mock-cli';
  if (!binaryPath) {
    const meta = HARNESS_CATALOG[harness];
    throw new Error(`${meta.name} CLI (${meta.cliName}) is not installed.`);
  }

  const cleanModel = model.trim();
  const cleanEffort = isValidEffort(effort) ? effort : undefined;
  const startedAt = Date.now();

  let previousInvalidMove;
  const invalidMoves = [];
  const maxAttempts = 2;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const prompt = buildChessPrompt({
      fen,
      pgn,
      sideToMove,
      legalMoves,
      previousInvalidMove,
    });

    const rawText = await invokeImpl({
      harnessId: harness,
      binaryPath,
      model: cleanModel,
      effort: cleanEffort,
      prompt,
      signal,
    });

    const parsed = parseChessMoveResponse(rawText, legalMoves);
    if (parsed.ok) {
      return {
        resigned: false,
        uci: parsed.uci,
        san: parsed.san,
        comment: parsed.comment || null,
        latencyMs: Date.now() - startedAt,
        harness,
        model: cleanModel,
        retries: attempt - 1,
      };
    }

    previousInvalidMove = parsed.rawMove || parsed.reason;
    if (parsed.rawMove) {
      invalidMoves.push(parsed.rawMove);
    }

    if (attempt === maxAttempts) {
      return {
        resigned: true,
        reason: parsed.reason,
        invalidMoves,
        latencyMs: Date.now() - startedAt,
        harness,
        model: cleanModel,
        retries: attempt - 1,
      };
    }
  }

  throw new Error('Unable to generate a move.');
}
