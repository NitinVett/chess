import type { Chess } from 'chess.js';

export interface LegalMove {
  uci: string;
  san: string;
}

export declare function getLegalMovesForFen(fen: string): {
  chess: Chess;
  sideToMove: 'w' | 'b';
  legalMoves: LegalMove[];
};

export declare function buildChessPrompt(params: {
  fen: string;
  pgn?: string;
  sideToMove: 'w' | 'b';
  legalMoves: LegalMove[];
  previousInvalidMove?: string;
}): string;

export declare function extractTextFromCliOutput(
  harnessId: 'antigravity' | 'codex' | 'claude',
  stdout: string
): string;

export declare function matchLegalMove(
  candidate: string,
  legalMoves: LegalMove[]
): LegalMove | null;

export declare function parseChessMoveResponse(
  rawText: string,
  legalMoves: LegalMove[]
):
  | { ok: true; uci: string; san: string; comment?: string }
  | { ok: false; rawMove?: string; reason: string };
