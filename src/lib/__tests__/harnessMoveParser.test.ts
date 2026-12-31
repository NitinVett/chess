import { describe, expect, it } from 'vitest';
import { outcomeReasonLabel } from '../chessHelpers';
import {
  buildChessPrompt,
  extractTextFromCliOutput,
  getLegalMovesForFen,
  matchLegalMove,
  parseChessMoveResponse,
} from '../../../server/moveParser.mjs';
import { requestHarnessMove } from '../../../server/harnessBridge.mjs';
import {
  HARNESS_CATALOG,
  isValidEffort,
  isValidHarnessId,
  isValidModelId,
} from '../../../server/harnessRegistry.mjs';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('harness move parser', () => {
  it('computes all 20 opening legal moves from start FEN', () => {
    const { sideToMove, legalMoves } = getLegalMovesForFen(START_FEN);
    expect(sideToMove).toBe('w');
    expect(legalMoves).toHaveLength(20);
    expect(legalMoves.some((m) => m.uci === 'e2e4' && m.san === 'e4')).toBe(true);
    expect(legalMoves.some((m) => m.uci === 'g1f3' && m.san === 'Nf3')).toBe(true);
  });

  it('matches UCI, SAN, castling, and promotion moves accurately', () => {
    const { legalMoves } = getLegalMovesForFen(START_FEN);
    expect(matchLegalMove('e2e4', legalMoves)?.uci).toBe('e2e4');
    expect(matchLegalMove('E2E4', legalMoves)?.uci).toBe('e2e4');
    expect(matchLegalMove('Nf3', legalMoves)?.uci).toBe('g1f3');
    expect(matchLegalMove('e4', legalMoves)?.uci).toBe('e2e4');
    expect(matchLegalMove('e2e5', legalMoves)).toBeNull();

    // Castling position
    const castleFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';
    const castleMoves = getLegalMovesForFen(castleFen).legalMoves;
    expect(matchLegalMove('O-O', castleMoves)?.uci).toBe('e1g1');
    expect(matchLegalMove('0-0-0', castleMoves)?.uci).toBe('e1c1');

    // Promotion position (Black king on a8, White pawn on e7 promotes with check)
    const promoFen = 'k7/4P3/8/8/8/8/8/4K3 w - - 0 1';
    const promoMoves = getLegalMovesForFen(promoFen).legalMoves;
    expect(matchLegalMove('e7e8q', promoMoves)?.san).toBe('e8=Q+');
    expect(matchLegalMove('e8=Q', promoMoves)?.uci).toBe('e7e8q');
  });

  it('extracts JSON move + comment from plain JSON, fenced JSON, and CLI envelopes', () => {
    const { legalMoves } = getLegalMovesForFen(START_FEN);

    const direct = parseChessMoveResponse(
      '{"move":"e2e4","comment":"Claims the center and opens lines."}',
      legalMoves
    );
    expect(direct).toEqual({
      ok: true,
      uci: 'e2e4',
      san: 'e4',
      comment: 'Claims the center and opens lines.',
    });

    const fenced = parseChessMoveResponse(
      'Here is my move:\n```json\n{"move": "Nf3", "comment": "Develops knight"}\n```',
      legalMoves
    );
    expect(fenced).toEqual({
      ok: true,
      uci: 'g1f3',
      san: 'Nf3',
      comment: 'Develops knight',
    });

    const claudeEnvelope = JSON.stringify({
      type: 'result',
      result: '{"move":"d2d4","comment":"Controls d4 and e5."}',
    });
    const extracted = extractTextFromCliOutput('claude', claudeEnvelope);
    expect(parseChessMoveResponse(extracted, legalMoves)).toEqual({
      ok: true,
      uci: 'd2d4',
      san: 'd4',
      comment: 'Controls d4 and e5.',
    });
  });

  it('rejects illegal moves and builds retry prompt with correction', () => {
    const { legalMoves } = getLegalMovesForFen(START_FEN);
    const bad = parseChessMoveResponse('{"move":"e2e6","comment":"Invalid jump"}', legalMoves);
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.rawMove).toBe('e2e6');
    }

    const prompt = buildChessPrompt({
      fen: START_FEN,
      sideToMove: 'w',
      legalMoves,
      previousInvalidMove: 'e2e6',
    });
    expect(prompt).toContain('IMPORTANT CORRECTION');
    expect(prompt).toContain('e2e6');
  });

  it('validates harness IDs, model IDs, and effort levels safely', () => {
    expect(isValidHarnessId('antigravity')).toBe(true);
    expect(isValidHarnessId('codex')).toBe(true);
    expect(isValidHarnessId('claude')).toBe(true);
    expect(isValidHarnessId('unknown')).toBe(false);

    expect(isValidModelId('gpt-5.4-mini')).toBe(true);
    expect(isValidModelId('claude-sonnet-4-6')).toBe(true);
    expect(isValidModelId('gemini-3.6-pro')).toBe(true);
    expect(isValidModelId('sonnet; rm -rf /')).toBe(false);
    expect(isValidModelId('')).toBe(false);

    expect(isValidEffort('low')).toBe(true);
    expect(isValidEffort('high')).toBe(true);
    expect(isValidEffort('turbo')).toBe(false);

    expect(HARNESS_CATALOG.antigravity.cliName).toBe('agy');
    expect(HARNESS_CATALOG.codex.cliName).toBe('codex');
    expect(HARNESS_CATALOG.claude.cliName).toBe('claude');
  });

  it('retries once on an illegal move and succeeds if the second attempt is legal', async () => {
    const replies = [
      '{"move":"e2e6","comment":"illegal jump"}',
      '{"move":"e2e4","comment":"plays e4"}',
    ];
    let calls = 0;

    const result = await requestHarnessMove(
      { harness: 'claude', model: 'sonnet', fen: START_FEN },
      undefined,
      async ({ prompt }) => {
        const reply = replies[calls++];
        if (calls === 2) {
          expect(prompt).toContain('IMPORTANT CORRECTION');
          expect(prompt).toContain('e2e6');
        }
        return reply;
      }
    );

    expect(calls).toBe(2);
    expect(result.resigned).toBe(false);
    if (!result.resigned) {
      expect(result.uci).toBe('e2e4');
      expect(result.san).toBe('e4');
      expect(result.retries).toBe(1);
    }
  });

  it('counts two failed illegal-move attempts as the bot resigning', async () => {
    const replies = [
      '{"move":"e2e6","comment":"illegal 1"}',
      '{"move":"d1h8","comment":"illegal 2"}',
    ];
    let calls = 0;

    const result = await requestHarnessMove(
      { harness: 'codex', model: 'gpt-6.3-astra', fen: START_FEN },
      undefined,
      async () => replies[calls++]
    );

    expect(calls).toBe(2);
    expect(result.resigned).toBe(true);
    if (result.resigned) {
      expect(result.invalidMoves).toEqual(['e2e6', 'd1h8']);
      expect(result.retries).toBe(1);
    }

    expect(
      outcomeReasonLabel({
        status: 'over',
        result: '1-0',
        reason: 'resignation',
        winner: 'w',
        detail: 'Black resigned after 2 illegal move attempts (e2e6, d1h8) — White wins',
      })
    ).toBe('Black resigned after 2 illegal move attempts (e2e6, d1h8) — White wins');
  });
});
