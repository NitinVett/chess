import { Chess } from 'chess.js';
import type { PersistedState } from '../types/chess';
import { STANDARD_START_FEN } from './chessHelpers';

const STORAGE_KEY = 'chess-agent-arena:v1';
const LEGACY_STORAGE_KEY = 'nocturne-chess:v1';

export function loadPersistedState(): PersistedState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ??
      window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (parsed.version !== 1) return null;

    const initialFen = typeof parsed.initialFen === 'string' ? parsed.initialFen : STANDARD_START_FEN;
    // Verify FEN is valid
    new Chess(initialFen);

    // Migrate any legacy 'local' or 'analysis' mode into the unified AI + inline analysis workspace
    const wasLegacyAnalysis = (parsed as { mode?: string }).mode === 'analysis';
    const mode = 'ai' as const;

    const movesUci = Array.isArray(parsed.movesUci)
      ? parsed.movesUci.filter((m): m is string => typeof m === 'string')
      : [];

    const viewPly =
      typeof parsed.viewPly === 'number'
        ? Math.max(0, Math.min(movesUci.length, Math.floor(parsed.viewPly)))
        : movesUci.length;

    const orientation = parsed.orientation === 'b' ? 'b' : 'w';
    const playerColor = parsed.playerColor === 'b' ? 'b' : 'w';
    const sideChoice =
      parsed.sideChoice === 'w' || parsed.sideChoice === 'b' || parsed.sideChoice === 'random'
        ? parsed.sideChoice
        : 'w';

    const difficulty =
      parsed.difficulty === 'beginner' ||
      parsed.difficulty === 'casual' ||
      parsed.difficulty === 'club' ||
      parsed.difficulty === 'master' ||
      parsed.difficulty === 'max'
        ? parsed.difficulty
        : 'club';

    const opponentKind = parsed.opponentKind === 'harness' ? 'harness' : 'stockfish';
    const harnessId =
      parsed.harnessId === 'antigravity' ||
      parsed.harnessId === 'codex' ||
      parsed.harnessId === 'claude'
        ? parsed.harnessId
        : 'claude';
    const harnessModel =
      typeof parsed.harnessModel === 'string' && parsed.harnessModel.trim().length > 0
        ? parsed.harnessModel.trim()
        : harnessId === 'codex'
          ? 'gpt-5.4-mini'
          : harnessId === 'antigravity'
            ? 'gemini-3.6-flash'
            : 'sonnet';
    const harnessEffort =
      parsed.harnessEffort === 'low' ||
      parsed.harnessEffort === 'medium' ||
      parsed.harnessEffort === 'high'
        ? parsed.harnessEffort
        : 'low';

    return {
      version: 1,
      mode,
      initialFen,
      movesUci,
      viewPly,
      orientation,
      playerColor,
      sideChoice,
      difficulty,
      opponentKind,
      harnessId,
      harnessModel,
      harnessEffort,
      muted: Boolean(parsed.muted),
      analysisEngineEnabled:
        typeof parsed.analysisEngineEnabled === 'boolean'
          ? parsed.analysisEngineEnabled || wasLegacyAnalysis
          : true,
      manualOutcome: parsed.manualOutcome ?? null,
    };
  } catch {
    return null;
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or private browsing errors
  }
}
