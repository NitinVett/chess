export type HarnessMoveResponse =
  | {
      resigned: false;
      uci: string;
      san: string;
      comment: string | null;
      latencyMs: number;
      harness: 'antigravity' | 'codex' | 'claude';
      model: string;
      retries: number;
    }
  | {
      resigned: true;
      reason: string;
      invalidMoves: string[];
      latencyMs: number;
      harness: 'antigravity' | 'codex' | 'claude';
      model: string;
      retries: number;
    };

export declare function requestHarnessMove(
  request: {
    harness: 'antigravity' | 'codex' | 'claude';
    model: string;
    effort?: 'low' | 'medium' | 'high';
    fen: string;
    pgn?: string;
  },
  signal?: AbortSignal,
  invokeImpl?: (params: {
    harnessId: 'antigravity' | 'codex' | 'claude';
    binaryPath: string;
    model: string;
    effort?: 'low' | 'medium' | 'high';
    prompt: string;
    signal?: AbortSignal;
  }) => Promise<string>
): Promise<HarnessMoveResponse>;
