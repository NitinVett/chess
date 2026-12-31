import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  STANDARD_START_FEN,
  buildPgn,
  computeGameOutcome,
  computeMaterialSummary,
  evalToWhitePercent,
  formatEvalScore,
  formatPvLineWithNumbers,
  parsePgnToStartAndMoves,
  replayPosition,
  uciPvToSan,
  validateFenString,
} from '../chessHelpers';
import { parseBestMoveLine, parseUciInfoLine } from '../uciParser';

describe('uciParser', () => {
  it('parses centipawn info line and normalizes for White and Black', () => {
    const line =
      'info depth 16 seldepth 22 multipv 2 score cp 145 nodes 12000 pv e2e4 e7e5 g1f3';
    const whiteTurn = parseUciInfoLine(line, 'w');
    expect(whiteTurn).toEqual({
      depth: 16,
      multipv: 2,
      scoreType: 'cp',
      score: 145,
      pvUci: ['e2e4', 'e7e5', 'g1f3'],
    });

    const blackTurn = parseUciInfoLine(line, 'b');
    expect(blackTurn?.score).toBe(-145);
  });

  it('parses mate scores and ignores bound lines', () => {
    const mateLine = 'info depth 12 multipv 1 score mate 3 pv d1h5 g7g6 h5e5';
    expect(parseUciInfoLine(mateLine, 'w')?.score).toBe(3);
    expect(parseUciInfoLine(mateLine, 'b')?.score).toBe(-3);

    const boundLine = 'info depth 12 multipv 1 score cp 80 lowerbound pv e2e4';
    expect(parseUciInfoLine(boundLine, 'w')).toBeNull();
  });

  it('parses bestmove lines cleanly', () => {
    expect(parseBestMoveLine('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMoveLine('bestmove e7e8q')).toBe('e7e8q');
    expect(parseBestMoveLine('bestmove (none)')).toBeNull();
  });
});

describe('chessHelpers', () => {
  it('computes captured material and net advantage accurately', () => {
    // White captured Black's queen and one pawn
    const chess = new Chess('rnb1kbnr/pppp1ppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    const summary = computeMaterialSummary(chess.fen());
    expect(summary.capturedByWhite).toEqual(['q', 'p']);
    expect(summary.capturedByBlack).toEqual([]);
    expect(summary.whiteAdvantage).toBe(10);
    expect(summary.blackAdvantage).toBe(0);
  });

  it('detects checkmate, stalemate, and insufficient material outcomes', () => {
    // Fool's mate (Black wins)
    const { chess: foolsMate } = replayPosition(STANDARD_START_FEN, [
      'f2f3',
      'e7e5',
      'g2g4',
      'd8h4',
    ]);
    const mateOutcome = computeGameOutcome(foolsMate);
    expect(mateOutcome).toEqual({
      status: 'over',
      result: '0-1',
      reason: 'checkmate',
      winner: 'b',
    });

    // Stalemate
    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(computeGameOutcome(stalemate)).toEqual({
      status: 'over',
      result: '1/2-1/2',
      reason: 'stalemate',
      winner: null,
    });

    // Insufficient material (K vs K)
    const insufficient = new Chess('8/8/8/4k3/8/8/8/4K3 w - - 0 1');
    expect(computeGameOutcome(insufficient)).toEqual({
      status: 'over',
      result: '1/2-1/2',
      reason: 'insufficient',
      winner: null,
    });
  });

  it('converts UCI PV to SAN and formats move numbers', () => {
    const san = uciPvToSan(STANDARD_START_FEN, ['e2e4', 'e7e5', 'g1f3', 'b8c6']);
    expect(san).toEqual(['e4', 'e5', 'Nf3', 'Nc6']);
    expect(formatPvLineWithNumbers(STANDARD_START_FEN, san)).toBe(
      '1. e4 e5 2. Nf3 Nc6'
    );
  });

  it('round-trips PGN export and import', () => {
    const moves = ['e2e4', 'c7c5', 'g1f3', 'd7d6', 'd2d4', 'c5d4', 'f3d4'];
    const pgn = buildPgn(STANDARD_START_FEN, moves);
    const parsed = parsePgnToStartAndMoves(pgn);
    expect(parsed).not.toBeNull();
    expect(parsed?.movesUci).toEqual(moves);
  });

  it('validates FEN strings and formats eval scores & bar percents', () => {
    expect(validateFenString(STANDARD_START_FEN).ok).toBe(true);
    expect(validateFenString('not-a-fen').ok).toBe(false);

    expect(formatEvalScore('cp', 142)).toBe('+1.4');
    expect(formatEvalScore('cp', -260)).toBe('-2.6');
    expect(formatEvalScore('cp', 2)).toBe('0.0');
    expect(formatEvalScore('mate', 3)).toBe('M3');
    expect(formatEvalScore('mate', -2)).toBe('-M2');

    expect(evalToWhitePercent('cp', 0)).toBeCloseTo(50, 1);
    expect(evalToWhitePercent('mate', 1)).toBe(100);
    expect(evalToWhitePercent('mate', -1)).toBe(0);
  });
});
