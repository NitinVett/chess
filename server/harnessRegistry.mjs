/**
 * Curated metadata and default model catalogs for the supported AI coding harnesses.
 */

export const HARNESS_IDS = ['antigravity', 'codex', 'claude'];

export const HARNESS_CATALOG = {
  antigravity: {
    id: 'antigravity',
    name: 'Antigravity',
    cliName: 'agy',
    provider: 'Google Antigravity',
    description: 'Play against Gemini & partner models through the Antigravity CLI (agy).',
    installCommandWin: 'irm https://antigravity.google/cli/install.ps1 | iex',
    installCommandUnix: 'curl -fsSL https://antigravity.google/cli/install.sh | bash',
    docsUrl: 'https://antigravity.google/docs/cli/reference',
    defaultModel: 'gemini-3.6-flash',
    supportsEffort: true,
    models: [
      { id: 'gemini-3.6-pro', label: 'Gemini 3.6 Pro', tier: 'Strongest' },
      { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', tier: 'Fast' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', tier: 'Reasoning' },
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', tier: 'Quick' },
      { id: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6', tier: 'Partner' },
      { id: 'claude-opus-4-6', label: 'Claude Opus 4.6', tier: 'Partner' },
    ],
  },
  codex: {
    id: 'codex',
    name: 'Codex',
    cliName: 'codex',
    provider: 'OpenAI Codex',
    description: 'Play against OpenAI reasoning & Codex models using your ChatGPT or API login.',
    installCommandWin: 'npm install -g @openai/codex',
    installCommandUnix: 'npm install -g @openai/codex',
    docsUrl: 'https://developers.openai.com/codex/cli',
    defaultModel: 'gpt-5.4-mini',
    supportsEffort: true,
    models: [
      { id: 'gpt-5.4', label: 'GPT-5.4', tier: 'Flagship' },
      { id: 'gpt-5.4-mini', label: 'GPT-5.4 Mini', tier: 'Fast' },
      { id: 'gpt-5.3-codex', label: 'GPT-5.3 Codex', tier: 'Codex' },
      { id: 'gpt-5.2-codex', label: 'GPT-5.2 Codex', tier: 'Codex' },
      { id: 'gpt-5.1-codex-mini', label: 'GPT-5.1 Codex Mini', tier: 'Compact' },
      { id: 'o4-mini', label: 'o4-mini', tier: 'Reasoning' },
      { id: 'o3', label: 'o3', tier: 'Deep' },
    ],
  },
  claude: {
    id: 'claude',
    name: 'Claude Code',
    cliName: 'claude',
    provider: 'Anthropic Claude Code',
    description: 'Play against Claude models using your Claude.ai subscription or Console account.',
    installCommandWin: 'winget install Anthropic.ClaudeCode',
    installCommandUnix: 'curl -fsSL https://claude.ai/install.sh | bash',
    docsUrl: 'https://docs.anthropic.com/en/docs/claude-code',
    defaultModel: 'sonnet',
    supportsEffort: true,
    models: [
      { id: 'sonnet', label: 'Claude Sonnet (latest)', tier: 'Balanced' },
      { id: 'opus', label: 'Claude Opus (latest)', tier: 'Strongest' },
      { id: 'haiku', label: 'Claude Haiku (latest)', tier: 'Fastest' },
      { id: 'fable', label: 'Claude Fable (latest)', tier: 'Alias' },
    ],
  },
};

export function isValidHarnessId(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(HARNESS_CATALOG, id);
}

export function isValidModelId(model) {
  return (
    typeof model === 'string' &&
    model.trim().length > 0 &&
    model.trim().length <= 120 &&
    /^[a-zA-Z0-9._:/-]+$/.test(model.trim())
  );
}

export function isValidEffort(effort) {
  return effort === 'low' || effort === 'medium' || effort === 'high';
}
