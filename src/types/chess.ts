import type { PieceSymbol, Square } from 'chess.js';

export type GameMode = 'ai';
export type PlayerColor = 'w' | 'b';
export type SideChoice = 'w' | 'b' | 'random';
export type DifficultyId = 'beginner' | 'casual' | 'club' | 'master' | 'max';
export type OpponentKind = 'stockfish' | 'harness';
export type HarnessId = 'antigravity' | 'codex' | 'claude';
export type HarnessEffort = 'low' | 'medium' | 'high';

export interface HarnessModelOption {
  id: string;
  label: string;
  tier?: string;
}

export interface HarnessInfo {
  id: HarnessId;
  name: string;
  cliName: string;
  provider: string;
  description: string;
  installed: boolean;
  authenticated: boolean;
  version: string | null;
  accountLabel: string | null;
  authMethod: string | null;
  installCommand: string;
  docsUrl: string;
  defaultModel: string;
  supportsEffort: boolean;
  models: HarnessModelOption[];
  statusMessage: string | null;
}

export interface HarnessLoginSession {
  id: string;
  harnessId: HarnessId;
  state: 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: number;
  finishedAt: number | null;
  verificationUrl: string | null;
  deviceCode: string | null;
  output: string;
  error: string | null;
}

export type HarnessMoveResult =
  | {
      resigned?: false;
      uci: string;
      san: string;
      comment: string | null;
      latencyMs: number;
      harness: HarnessId;
      model: string;
      retries: number;
    }
  | {
      resigned: true;
      reason: string;
      invalidMoves: string[];
      latencyMs: number;
      harness: HarnessId;
      model: string;
      retries: number;
    };

export interface DifficultyConfig {
  id: DifficultyId;
  label: string;
  eloLabel: string;
  description: string;
  skillLevel: number;
  limitStrength: boolean;
  uciElo?: number;
  depth?: number;
  moveTimeMs: number;
}

export type GameOverReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'fifty-move'
  | 'resignation'
  | 'agreement';

export type GameOutcome =
  | { status: 'playing' }
  | {
      status: 'over';
      result: '1-0' | '0-1' | '1/2-1/2';
      reason: GameOverReason;
      winner: PlayerColor | null;
      detail?: string;
    };

export interface MoveRecord {
  ply: number; // 1-indexed ply number
  san: string;
  uci: string;
  from: Square;
  to: Square;
  piece: PieceSymbol;
  color: PlayerColor;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  flags: string;
  fenAfter: string;
}

export interface EngineLine {
  multipv: number;
  depth: number;
  scoreType: 'cp' | 'mate';
  /** Normalized to White's perspective: positive = White advantage, negative = Black advantage */
  score: number;
  pvUci: string[];
  pvSan: string[];
  bestMoveUci: string;
}

export interface EngineAnalysis {
  fen: string;
  depth: number;
  lines: EngineLine[];
  isSearching: boolean;
}

export interface ChatMessage {
  id: string;
  role: 'opponent' | 'coach' | 'user' | 'system';
  text: string;
  ply?: number;
  moveLabel?: string;
  moveSan?: string;
  model?: string;
  latencyMs?: number;
  suggestedSan?: string;
  suggestedUci?: string;
  timestamp: number;
}

export interface PersistedState {
  version: 1;
  mode: GameMode;
  initialFen: string;
  movesUci: string[];
  viewPly: number;
  orientation: PlayerColor;
  playerColor: PlayerColor;
  sideChoice: SideChoice;
  difficulty: DifficultyId;
  opponentKind: OpponentKind;
  harnessId: HarnessId;
  harnessModel: string;
  harnessEffort: HarnessEffort;
  muted: boolean;
  analysisEngineEnabled: boolean;
  manualOutcome: Exclude<GameOutcome, { status: 'playing' }> | null;
}
