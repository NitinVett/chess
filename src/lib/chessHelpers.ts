import { Chess, DEFAULT_POSITION, type PieceSymbol, type Square } from 'chess.js';
import type { ChessSoundKind } from './audio';
import type {
  DifficultyConfig,
  DifficultyId,
  GameOutcome,
  MoveRecord,
  PlayerColor,
} from '../types/chess';

export const STANDARD_START_FEN = DEFAULT_POSITION;

export const DIFFICULTY_TIERS: DifficultyConfig[] = [
  {
    id: 'beginner',
    label: 'Beginner',
    eloLabel: '~800',
    description: 'Relaxed play with frequent tactical oversights',
    skillLevel: 0,
    limitStrength: false,
    depth: 2,
    moveTimeMs: 140,
  },
  {
    id: 'casual',
    label: 'Casual',
    eloLabel: '~1200',
    description: 'Solid basics, occasional middlegame mistakes',
    skillLevel: 4,
    limitStrength: false,
    depth: 5,
    moveTimeMs: 220,
  },
  {
    id: 'club',
    label: 'Club',
    eloLabel: '~1600',
    description: 'Sharp tactics and disciplined positional play',
    skillLevel: 10,
    limitStrength: true,
    uciElo: 1600,
    depth: 10,
    moveTimeMs: 360,
  },
  {
    id: 'master',
    label: 'Master',
    eloLabel: '~2100',
    description: 'Relentless calculation and clean endgame technique',
    skillLevel: 16,
    limitStrength: true,
    uciElo: 2100,
    depth: 14,
    moveTimeMs: 550,
  },
  {
    id: 'max',
    label: 'Stockfish Max',
    eloLabel: 'Max',
    description: 'Full-strength Stockfish WASM with no Elo limiter',
    skillLevel: 20,
    limitStrength: false,
    moveTimeMs: 850,
  },
];

export function getDifficultyConfig(id: DifficultyId): DifficultyConfig {
  return DIFFICULTY_TIERS.find((d) => d.id === id) ?? DIFFICULTY_TIERS[2];
}

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceSymbol, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const CAPTURED_DISPLAY_ORDER: Exclude<PieceSymbol, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];

export interface MaterialSummary {
  /** Black pieces captured by White (displayed on White's strip) */
  capturedByWhite: PieceSymbol[];
  /** White pieces captured by Black (displayed on Black's strip) */
  capturedByBlack: PieceSymbol[];
  /** Net material advantage for White (> 0 if White is up) */
  whiteAdvantage: number;
  /** Net material advantage for Black (> 0 if Black is up) */
  blackAdvantage: number;
}

export function computeMaterialSummary(fen: string): MaterialSummary {
  const chess = new Chess(fen);
  const board = chess.board();

  const onBoard: Record<PlayerColor, Record<Exclude<PieceSymbol, 'k'>, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0 },
  };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of board) {
    for (const cell of row) {
      if (!cell || cell.type === 'k') continue;
      onBoard[cell.color][cell.type] += 1;
      if (cell.color === 'w') {
        whiteMaterial += PIECE_VALUES[cell.type];
      } else {
        blackMaterial += PIECE_VALUES[cell.type];
      }
    }
  }

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];

  for (const piece of CAPTURED_DISPLAY_ORDER) {
    const missingBlack = Math.max(0, STARTING_COUNTS[piece] - onBoard.b[piece]);
    for (let i = 0; i < missingBlack; i++) {
      capturedByWhite.push(piece);
    }

    const missingWhite = Math.max(0, STARTING_COUNTS[piece] - onBoard.w[piece]);
    for (let i = 0; i < missingWhite; i++) {
      capturedByBlack.push(piece);
    }
  }

  const diff = whiteMaterial - blackMaterial;
  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: diff > 0 ? diff : 0,
    blackAdvantage: diff < 0 ? -diff : 0,
  };
}

export function computeGameOutcome(
  chess: Chess,
  manualOutcome?: Exclude<GameOutcome, { status: 'playing' }> | null
): GameOutcome {
  if (manualOutcome) return manualOutcome;

  if (chess.isCheckmate()) {
    const winner: PlayerColor = chess.turn() === 'w' ? 'b' : 'w';
    return {
      status: 'over',
      result: winner === 'w' ? '1-0' : '0-1',
      reason: 'checkmate',
      winner,
    };
  }
  if (chess.isStalemate()) {
    return { status: 'over', result: '1/2-1/2', reason: 'stalemate', winner: null };
  }
  if (chess.isThreefoldRepetition()) {
    return { status: 'over', result: '1/2-1/2', reason: 'threefold', winner: null };
  }
  if (chess.isInsufficientMaterial()) {
    return { status: 'over', result: '1/2-1/2', reason: 'insufficient', winner: null };
  }
  if (chess.isDrawByFiftyMoves() || chess.isDraw()) {
    return { status: 'over', result: '1/2-1/2', reason: 'fifty-move', winner: null };
  }

  return { status: 'playing' };
}

export function outcomeReasonLabel(outcome: Exclude<GameOutcome, { status: 'playing' }>): string {
  if (outcome.detail) {
    return outcome.detail;
  }
  switch (outcome.reason) {
    case 'checkmate':
      return outcome.winner === 'w' ? 'White wins by checkmate' : 'Black wins by checkmate';
    case 'resignation':
      return outcome.winner === 'w' ? 'Black resigned — White wins' : 'White resigned — Black wins';
    case 'stalemate':
      return 'Draw by stalemate';
    case 'threefold':
      return 'Draw by threefold repetition';
    case 'insufficient':
      return 'Draw by insufficient material';
    case 'fifty-move':
      return 'Draw by 50-move rule';
    case 'agreement':
      return 'Draw by agreement';
  }
}

export function parseUciMove(uci: string): {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
} | null {
  const trimmed = uci.trim();
  if (trimmed.length < 4 || trimmed.length > 5) return null;
  const from = trimmed.slice(0, 2) as Square;
  const to = trimmed.slice(2, 4) as Square;
  const promotion = trimmed.length === 5 ? (trimmed[4].toLowerCase() as PieceSymbol) : undefined;
  return { from, to, promotion };
}

export function replayPosition(
  initialFen: string,
  movesUci: string[]
): { chess: Chess; records: MoveRecord[] } {
  const chess = new Chess(initialFen);
  const records: MoveRecord[] = [];

  for (let i = 0; i < movesUci.length; i++) {
    const parsed = parseUciMove(movesUci[i]);
    if (!parsed) break;
    try {
      const moved = chess.move(parsed);
      if (!moved) break;
      records.push({
        ply: i + 1,
        san: moved.san,
        uci: `${moved.from}${moved.to}${moved.promotion ?? ''}`,
        from: moved.from,
        to: moved.to,
        piece: moved.piece,
        color: moved.color,
        captured: moved.captured,
        promotion: moved.promotion,
        flags: moved.flags,
        fenAfter: chess.fen(),
      });
    } catch {
      break;
    }
  }

  return { chess, records };
}

export function uciPvToSan(fen: string, pvUci: string[], maxPlies = 8): string[] {
  const sanMoves: string[] = [];
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return sanMoves;
  }

  const limit = Math.min(pvUci.length, maxPlies);
  for (let i = 0; i < limit; i++) {
    const parsed = parseUciMove(pvUci[i]);
    if (!parsed) break;
    try {
      const res = chess.move(parsed);
      if (!res) break;
      sanMoves.push(res.san);
    } catch {
      break;
    }
  }
  return sanMoves;
}

export function formatPvLineWithNumbers(fen: string, pvSan: string[]): string {
  if (pvSan.length === 0) return '';
  const parts = fen.split(' ');
  const turn = (parts[1] as PlayerColor) || 'w';
  let moveNum = Number.parseInt(parts[5] || '1', 10) || 1;
  let currentTurn: PlayerColor = turn;

  const tokens: string[] = [];
  for (let i = 0; i < pvSan.length; i++) {
    if (currentTurn === 'w') {
      tokens.push(`${moveNum}. ${pvSan[i]}`);
      currentTurn = 'b';
    } else {
      if (i === 0) {
        tokens.push(`${moveNum}... ${pvSan[i]}`);
      } else {
        tokens.push(pvSan[i]);
      }
      moveNum += 1;
      currentTurn = 'w';
    }
  }
  return tokens.join(' ');
}

export function formatEvalScore(scoreType: 'cp' | 'mate', score: number): string {
  if (scoreType === 'mate') {
    if (score === 0) return '0-0';
    return score > 0 ? `M${score}` : `-M${Math.abs(score)}`;
  }
  const pawns = score / 100;
  if (Math.abs(pawns) < 0.05) return '0.0';
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`;
}

/** Maps White-perspective score to White fill percentage [4, 96] (or 0 / 100 for mate). */
export function evalToWhitePercent(scoreType: 'cp' | 'mate', score: number): number {
  if (scoreType === 'mate') {
    return score > 0 ? 100 : 0;
  }
  // Smooth logistic curve (~+4.0 pawns -> ~85%, +10.0 -> ~96%)
  const clamped = Math.max(-1500, Math.min(1500, score));
  const winChance = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
  return Math.max(4, Math.min(96, winChance));
}

export function findKingSquare(chess: Chess, color: PlayerColor): Square | null {
  const board = chess.board();
  for (const row of board) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return null;
}

export function getSoundForMove(
  record: MoveRecord,
  resultingChess: Chess
): ChessSoundKind {
  if (resultingChess.isGameOver()) return 'gameOver';
  if (resultingChess.inCheck()) return 'check';
  if (record.promotion) return 'promote';
  if (record.flags.includes('k') || record.flags.includes('q')) return 'castle';
  if (record.captured) return 'capture';
  return 'move';
}

export function buildPgn(
  initialFen: string,
  movesUci: string[],
  result?: string
): string {
  const { chess } = replayPosition(initialFen, movesUci);
  if (initialFen !== STANDARD_START_FEN) {
    chess.setHeader('SetUp', '1');
    chess.setHeader('FEN', initialFen);
  }
  if (result) {
    chess.setHeader('Result', result);
  }
  return chess.pgn();
}

export function parsePgnToStartAndMoves(
  pgnText: string
): { initialFen: string; movesUci: string[] } | null {
  const trimmed = pgnText.trim();
  if (!trimmed) return null;

  try {
    const chess = new Chess();
    chess.loadPgn(trimmed);
    const headers = chess.getHeaders();
    const initialFen = headers.FEN || STANDARD_START_FEN;
    const verbose = chess.history({ verbose: true });
    const movesUci = verbose.map((m) => `${m.from}${m.to}${m.promotion ?? ''}`);
    // Verify replayability
    const check = new Chess(initialFen);
    for (const uci of movesUci) {
      const p = parseUciMove(uci);
      if (!p || !check.move(p)) return null;
    }
    return { initialFen, movesUci };
  } catch {
    return null;
  }
}

export function validateFenString(fen: string): { ok: true; fen: string } | { ok: false; error: string } {
  const trimmed = fen.trim();
  if (!trimmed) return { ok: false, error: 'FEN string is empty.' };
  try {
    const chess = new Chess(trimmed);
    return { ok: true, fen: chess.fen() };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid FEN string.',
    };
  }
}

export function getStartingMoveNumber(fen: string): { moveNumber: number; turn: PlayerColor } {
  const parts = fen.split(' ');
  const turn = parts[1] === 'b' ? 'b' : 'w';
  const moveNumber = Number.parseInt(parts[5] || '1', 10) || 1;
  return { moveNumber, turn };
}
