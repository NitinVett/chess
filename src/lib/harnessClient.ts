import type {
  HarnessEffort,
  HarnessId,
  HarnessInfo,
  HarnessLoginSession,
  HarnessMoveResult,
} from '../types/chess';

export interface HarnessesStatusResponse {
  platform: string;
  harnesses: HarnessInfo[];
  checkedAt: number;
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(res.ok ? 'Invalid server response.' : `Server error (${res.status}).`);
  }
  if (!res.ok) {
    const errMsg =
      data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export async function fetchHarnessesStatus(
  forceRefresh = false
): Promise<HarnessesStatusResponse> {
  const url = forceRefresh ? '/api/harnesses/status?refresh=1' : '/api/harnesses/status';
  const res = await fetch(url, { cache: 'no-store' });
  return parseJsonResponse<HarnessesStatusResponse>(res);
}

export async function startHarnessLoginApi(
  harnessId: HarnessId,
  method?: string
): Promise<HarnessLoginSession> {
  const res = await fetch(`/api/harnesses/${harnessId}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(method ? { method } : {}),
  });
  const data = await parseJsonResponse<{ session: HarnessLoginSession }>(res);
  return data.session;
}

export async function pollHarnessLoginApi(
  harnessId: HarnessId
): Promise<{ session: HarnessLoginSession | null; status: HarnessInfo }> {
  const res = await fetch(`/api/harnesses/${harnessId}/login-status`, {
    cache: 'no-store',
  });
  return parseJsonResponse<{ session: HarnessLoginSession | null; status: HarnessInfo }>(res);
}

export async function cancelHarnessLoginApi(harnessId: HarnessId): Promise<void> {
  await fetch(`/api/harnesses/${harnessId}/login-cancel`, { method: 'POST' });
}

export async function logoutHarnessApi(
  harnessId: HarnessId
): Promise<{ ok: boolean; status: HarnessInfo; message: string }> {
  const res = await fetch(`/api/harnesses/${harnessId}/logout`, { method: 'POST' });
  return parseJsonResponse<{ ok: boolean; status: HarnessInfo; message: string }>(res);
}

export async function requestHarnessMoveApi(
  params: {
    harness: HarnessId;
    model: string;
    effort?: HarnessEffort;
    fen: string;
    pgn?: string;
  },
  signal?: AbortSignal
): Promise<HarnessMoveResult> {
  const res = await fetch('/api/harnesses/move', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
    signal,
  });
  return parseJsonResponse<HarnessMoveResult>(res);
}

export function getHarnessLabel(harnessId: HarnessId): string {
  switch (harnessId) {
    case 'antigravity':
      return 'Antigravity';
    case 'codex':
      return 'Codex';
    case 'claude':
      return 'Claude Code';
  }
}

export function formatHarnessModelLabel(
  harnesses: HarnessInfo[],
  harnessId: HarnessId,
  modelId: string
): string {
  const harness = harnesses.find((h) => h.id === harnessId);
  const found = harness?.models.find((m) => m.id === modelId);
  if (found) return found.label;
  return modelId || harness?.defaultModel || 'AI Model';
}
