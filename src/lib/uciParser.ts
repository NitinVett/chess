import type { PlayerColor } from '../types/chess';

export interface ParsedInfoLine {
  depth: number;
  multipv: number;
  scoreType: 'cp' | 'mate';
  /** Normalized to White's perspective */
  score: number;
  pvUci: string[];
}

/**
 * Parses a Stockfish UCI `info` line containing depth, score (cp or mate), and pv.
 * Normalizes score from side-to-move perspective to White's perspective.
 */
export function parseUciInfoLine(
  line: string,
  sideToMove: PlayerColor
): ParsedInfoLine | null {
  if (!line.startsWith('info ')) return null;
  if (line.includes('lowerbound') || line.includes('upperbound')) return null;

  const tokens = line.trim().split(/\s+/);
  let depth = 0;
  let multipv = 1;
  let scoreType: 'cp' | 'mate' | null = null;
  let rawScore = 0;
  let pvStart = -1;

  for (let i = 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === 'depth' && i + 1 < tokens.length) {
      depth = Number.parseInt(tokens[++i], 10);
    } else if (token === 'multipv' && i + 1 < tokens.length) {
      multipv = Number.parseInt(tokens[++i], 10) || 1;
    } else if (token === 'score' && i + 2 < tokens.length) {
      const kind = tokens[++i];
      const val = Number.parseInt(tokens[++i], 10);
      if ((kind === 'cp' || kind === 'mate') && Number.isFinite(val)) {
        scoreType = kind;
        rawScore = val;
      }
    } else if (token === 'pv') {
      pvStart = i + 1;
      break;
    }
  }

  if (!scoreType || pvStart === -1 || pvStart >= tokens.length) return null;

  const pvUci = tokens.slice(pvStart);
  const perspectiveSign = sideToMove === 'w' ? 1 : -1;

  return {
    depth,
    multipv,
    scoreType,
    score: rawScore * perspectiveSign,
    pvUci,
  };
}

export function parseBestMoveLine(line: string): string | null {
  if (!line.startsWith('bestmove ')) return null;
  const parts = line.trim().split(/\s+/);
  const move = parts[1];
  if (!move || move === '(none)') return null;
  return move;
}
