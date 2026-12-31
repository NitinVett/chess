import { Chess } from 'chess.js';

/**
 * Compute all legal moves for a FEN position in both UCI and SAN formats.
 * @param {string} fen
 * @returns {{ chess: Chess, sideToMove: 'w' | 'b', legalMoves: Array<{ uci: string, san: string }> }}
 */
export function getLegalMovesForFen(fen) {
  const chess = new Chess(fen);
  const verbose = chess.moves({ verbose: true });
  const legalMoves = verbose.map((m) => ({
    uci: `${m.from}${m.to}${m.promotion ?? ''}`,
    san: m.san,
  }));
  return {
    chess,
    sideToMove: chess.turn(),
    legalMoves,
  };
}

/**
 * Build a concise, structured chess move prompt for an LLM harness.
 * @param {{
 *   fen: string,
 *   pgn?: string,
 *   sideToMove: 'w' | 'b',
 *   legalMoves: Array<{ uci: string, san: string }>,
 *   previousInvalidMove?: string,
 * }} params
 */
export function buildChessPrompt({ fen, pgn, sideToMove, legalMoves, previousInvalidMove }) {
  const sideLabel = sideToMove === 'w' ? 'White' : 'Black';
  const legalList = legalMoves.map((m) => `${m.uci} (${m.san})`).join(', ');
  const trimmedPgn = typeof pgn === 'string' ? pgn.trim() : '';

  const lines = [
    `You are playing a serious game of chess as ${sideLabel}.`,
    `Choose the strongest legal move in this position.`,
    ``,
    `Current FEN: ${fen}`,
  ];

  if (trimmedPgn) {
    lines.push(`Game history (PGN): ${trimmedPgn}`);
  }

  lines.push(`Side to move: ${sideLabel}`);
  lines.push(`Legal moves (UCI with SAN in parentheses): ${legalList}`);

  if (previousInvalidMove) {
    lines.push(
      ``,
      `IMPORTANT CORRECTION: Your previous answer ("${previousInvalidMove}") is NOT a legal move in this position.`,
      `You MUST select an exact UCI string from the Legal moves list above.`
    );
  }

  lines.push(
    ``,
    `Respond with ONLY a single JSON object and nothing else (no markdown, no code fences):`,
    `{"move":"<exact UCI move from the legal list, e.g. e2e4>","comment":"<brief 1-sentence chess reason>"}`
  );

  return lines.join('\n');
}

/**
 * Extract the assistant text content from harness-specific CLI stdout formats.
 * @param {'antigravity' | 'codex' | 'claude'} harnessId
 * @param {string} stdout
 * @returns {string}
 */
export function extractTextFromCliOutput(harnessId, stdout) {
  const trimmed = (stdout || '').trim();
  if (!trimmed) return '';

  if (harnessId === 'claude' || harnessId === 'antigravity') {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'string') return parsed.trim();
      if (Array.isArray(parsed)) {
        for (let i = parsed.length - 1; i >= 0; i--) {
          const item = parsed[i];
          if (item && typeof item === 'object') {
            if (typeof item.result === 'string' && item.result.trim()) return item.result.trim();
            if (typeof item.text === 'string' && item.text.trim()) return item.text.trim();
            if (typeof item.response === 'string' && item.response.trim()) return item.response.trim();
          }
        }
      } else if (parsed && typeof parsed === 'object') {
        if (typeof parsed.result === 'string') return parsed.result.trim();
        if (typeof parsed.response === 'string') return parsed.response.trim();
        if (typeof parsed.text === 'string') return parsed.text.trim();
        if (typeof parsed.output === 'string') return parsed.output.trim();
        if (typeof parsed.message === 'string') return parsed.message.trim();
        if (typeof parsed.content === 'string') return parsed.content.trim();
      }
    } catch {
      // Not a single JSON envelope — could be JSONL or raw text; try last JSON line.
      const lines = trimmed.split(/\r?\n/).filter(Boolean);
      for (let i = lines.length - 1; i >= 0; i--) {
        try {
          const obj = JSON.parse(lines[i]);
          if (obj && typeof obj === 'object') {
            if (typeof obj.result === 'string' && obj.result.trim()) return obj.result.trim();
            if (typeof obj.response === 'string' && obj.response.trim()) return obj.response.trim();
            if (typeof obj.text === 'string' && obj.text.trim()) return obj.text.trim();
          }
        } catch {
          // ignore non-JSON lines
        }
      }
    }
  }

  return trimmed;
}

/**
 * Normalize a SAN move string for lenient matching.
 * @param {string} str
 */
function normalizeSan(str) {
  return str
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/0-0-0/g, 'O-O-O')
    .replace(/0-0/g, 'O-O')
    .replace(/[!?+#]+$/g, '');
}

/**
 * Match a candidate move string against the legal moves list.
 * @param {string} candidate
 * @param {Array<{ uci: string, san: string }>} legalMoves
 * @returns {{ uci: string, san: string } | null}
 */
export function matchLegalMove(candidate, legalMoves) {
  if (!candidate || typeof candidate !== 'string') return null;
  const cleaned = candidate.trim().replace(/^["'`]+|["'`]+$/g, '').replace(/[.,;:!?]+$/g, '');
  if (!cleaned) return null;

  // 1. Exact UCI match (case-insensitive)
  const lower = cleaned.toLowerCase();
  const compactUci = lower.replace(/[-x\s]/g, '');
  for (const m of legalMoves) {
    if (m.uci.toLowerCase() === lower || m.uci.toLowerCase() === compactUci) {
      return m;
    }
  }

  // 2. Exact SAN match
  for (const m of legalMoves) {
    if (m.san === cleaned) return m;
  }

  // 3. Normalized SAN match (ignoring trailing +, #, !, ?, and 0-0 -> O-O)
  const norm = normalizeSan(cleaned);
  for (const m of legalMoves) {
    if (normalizeSan(m.san) === norm) return m;
  }

  // 4. Case-insensitive SAN match only if unique
  const lowerNorm = norm.toLowerCase();
  const ciMatches = legalMoves.filter((m) => normalizeSan(m.san).toLowerCase() === lowerNorm);
  if (ciMatches.length === 1) {
    return ciMatches[0];
  }

  return null;
}

/**
 * Try to extract a JSON object from text (supports code fences and surrounding prose).
 * @param {string} text
 * @returns {Record<string, unknown> | null}
 */
function extractJsonObject(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;

  // Direct JSON
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // continue
  }

  // Markdown fenced block
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    try {
      const parsed = JSON.parse(fenceMatch[1].trim());
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // continue
    }
  }

  // First balanced-looking {...} substring
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const slice = trimmed.slice(firstBrace, lastBrace + 1);
    try {
      const parsed = JSON.parse(slice);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // continue
    }
  }

  return null;
}

/**
 * Parse an LLM response and validate it against the position's legal moves.
 * @param {string} rawText
 * @param {Array<{ uci: string, san: string }>} legalMoves
 * @returns {{ ok: true, uci: string, san: string, comment?: string } | { ok: false, rawMove?: string, reason: string }}
 */
export function parseChessMoveResponse(rawText, legalMoves) {
  const text = (rawText || '').trim();
  if (!text) {
    return { ok: false, reason: 'Model returned an empty response.' };
  }

  // 1. Structured JSON extraction
  const jsonObj = extractJsonObject(text);
  if (jsonObj) {
    const rawMove =
      typeof jsonObj.move === 'string'
        ? jsonObj.move
        : typeof jsonObj.uci === 'string'
          ? jsonObj.uci
          : typeof jsonObj.bestMove === 'string'
            ? jsonObj.bestMove
            : undefined;
    const rawComment =
      typeof jsonObj.comment === 'string'
        ? jsonObj.comment.trim()
        : typeof jsonObj.reason === 'string'
          ? jsonObj.reason.trim()
          : undefined;

    if (rawMove) {
      const matched = matchLegalMove(rawMove, legalMoves);
      if (matched) {
        return {
          ok: true,
          uci: matched.uci,
          san: matched.san,
          comment: rawComment ? rawComment.slice(0, 220) : undefined,
        };
      }
      return {
        ok: false,
        rawMove,
        reason: `Model suggested illegal move "${rawMove}".`,
      };
    }
  }

  // 2. Fallback: look for UCI move pattern (e.g. e2e4 or e7e8q) in raw text
  const uciMatches = text.match(/\b[a-h][1-8][a-h][1-8][qrbn]?\b/gi) || [];
  for (const token of uciMatches) {
    const matched = matchLegalMove(token, legalMoves);
    if (matched) {
      return { ok: true, uci: matched.uci, san: matched.san };
    }
  }

  // 3. Fallback: check single-word or line tokens against legal SAN moves
  const tokens = text
    .split(/[\s,()]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  for (const token of tokens) {
    const matched = matchLegalMove(token, legalMoves);
    if (matched) {
      return { ok: true, uci: matched.uci, san: matched.san };
    }
  }

  return {
    ok: false,
    rawMove: text.slice(0, 80),
    reason: 'Could not extract a legal chess move from model output.',
  };
}
