import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Chess, PieceSymbol, Square } from 'chess.js';
import { chessAudio } from '../lib/audio';
import {
  STANDARD_START_FEN,
  buildPgn,
  computeGameOutcome,
  computeMaterialSummary,
  findKingSquare,
  formatEvalScore,
  formatPvLineWithNumbers,
  getDifficultyConfig,
  getSoundForMove,
  getStartingMoveNumber,
  outcomeReasonLabel,
  parsePgnToStartAndMoves,
  parseUciMove,
  replayPosition,
  validateFenString,
} from '../lib/chessHelpers';
import { stockfishEngine } from '../lib/stockfishEngine';
import { getHarnessLabel, requestHarnessMoveApi } from '../lib/harnessClient';
import { loadPersistedState, savePersistedState } from '../lib/storage';
import type {
  ChatMessage,
  DifficultyId,
  EngineAnalysis,
  GameOutcome,
  HarnessEffort,
  HarnessId,
  HarnessInfo,
  MoveRecord,
  OpponentKind,
  PersistedState,
  PlayerColor,
  SideChoice,
} from '../types/chess';

export interface AiThoughtInfo {
  moveSan: string;
  comment: string | null;
  model: string;
  harness: HarnessId;
  latencyMs: number;
}

function makeMessageId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatMoveLabel(
  initialFen: string,
  plyIndex1Based: number,
  color: PlayerColor,
  san: string
): string {
  const start = getStartingMoveNumber(initialFen);
  const startOffset = start.turn === 'b' ? 1 : 0;
  const moveNum = start.moveNumber + Math.floor((plyIndex1Based - 1 + startOffset) / 2);
  return color === 'w' ? `${moveNum}. ${san}` : `${moveNum}... ${san}`;
}

function resolveSideChoice(choice: SideChoice): PlayerColor {
  if (choice === 'random') {
    return Math.random() < 0.5 ? 'w' : 'b';
  }
  return choice;
}

function getInitialState(): PersistedState {
  const saved = loadPersistedState();
  if (saved) return saved;
  return {
    version: 1,
    mode: 'ai',
    initialFen: STANDARD_START_FEN,
    movesUci: [],
    viewPly: 0,
    orientation: 'w',
    playerColor: 'w',
    sideChoice: 'w',
    difficulty: 'club',
    opponentKind: 'stockfish',
    harnessId: 'claude',
    harnessModel: 'sonnet',
    harnessEffort: 'low',
    muted: false,
    analysisEngineEnabled: true,
    manualOutcome: null,
  };
}

/**
 * Local position-aware coach reply powered by chess.js + live Stockfish analysis.
 * Structured so an async LLM coaching endpoint (/api/harnesses/coach) can be swapped in cleanly later.
 */
function buildLocalCoachReply(
  prompt: string,
  chess: Chess,
  analysis: EngineAnalysis | null,
  engineEnabled: boolean
): Omit<ChatMessage, 'id' | 'timestamp'> {
  const lower = prompt.toLowerCase();
  const sideToMove = chess.turn() === 'w' ? 'White' : 'Black';
  const topLine = analysis?.lines[0] ?? null;
  const secondLine = analysis?.lines[1] ?? null;
  const inCheck = chess.inCheck();

  if (chess.isGameOver()) {
    const outcome = computeGameOutcome(chess);
    return {
      role: 'coach',
      text:
        outcome.status === 'over'
          ? `This position is finished (${outcome.result} — ${outcomeReasonLabel(outcome)}). Step back in the move ribbon below to inspect earlier moments.`
          : 'This position has no legal moves remaining.',
    };
  }

  const bestSan = topLine?.pvSan[0];
  const bestUci = topLine?.bestMoveUci;
  const evalText = topLine ? formatEvalScore(topLine.scoreType, topLine.score) : null;
  const formattedPv = topLine ? formatPvLineWithNumbers(chess.fen(), topLine.pvSan.slice(0, 5)) : '';

  if (lower.includes('hint')) {
    if (bestUci && bestSan) {
      const parsed = parseUciMove(bestUci);
      const piece = parsed ? chess.get(parsed.from) : null;
      const pieceNames: Record<PieceSymbol, string> = {
        p: 'pawn',
        n: 'knight',
        b: 'bishop',
        r: 'rook',
        q: 'queen',
        k: 'king',
      };
      const pieceHint = piece ? `your ${pieceNames[piece.type]} on ${parsed?.from}` : 'an active piece';
      return {
        role: 'coach',
        text: inCheck
          ? `${sideToMove} is in check—look closely at ${pieceHint} to resolve the threat cleanly.`
          : `Look at ${pieceHint}. Stockfish evaluates this position at ${evalText ?? '0.0'} and favors a move starting from ${parsed?.from ?? 'that square'}. Click the move chip below if you want the exact line.`,
        suggestedSan: bestSan,
        suggestedUci: bestUci,
      };
    }
    return {
      role: 'coach',
      text: engineEnabled
        ? 'Stockfish is still evaluating this position—give it a moment and ask again for a hint.'
        : 'Toggle Stockfish ON in the top bar for live engine hints and best-move arrows.',
    };
  }

  if (lower.includes('threat')) {
    const captures = chess
      .moves({ verbose: true })
      .filter((m) => m.captured)
      .slice(0, 3)
      .map((m) => m.san);
    const captureText =
      captures.length > 0
        ? `Immediate tactical captures available for ${sideToMove}: ${captures.join(', ')}.`
        : `No immediate direct captures for ${sideToMove} on this turn.`;

    if (topLine && bestSan && bestUci) {
      return {
        role: 'coach',
        text: `${inCheck ? `${sideToMove} is currently in check. ` : ''}${captureText} The sharpest continuation is ${formattedPv} (${evalText}).`,
        suggestedSan: bestSan,
        suggestedUci: bestUci,
      };
    }
    return {
      role: 'coach',
      text: `${inCheck ? `${sideToMove} is currently in check. ` : ''}${captureText} Enable Stockfish in the top bar to see deep tactical threats.`,
    };
  }

  // General plan / open question
  if (topLine && bestSan && bestUci) {
    const altNote =
      secondLine && secondLine.pvSan[0]
        ? ` An alternative is ${secondLine.pvSan[0]} (${formatEvalScore(secondLine.scoreType, secondLine.score)}).`
        : '';
    return {
      role: 'coach',
      text: `Current evaluation is ${evalText} (depth ${topLine.depth}) with ${sideToMove} to move. Top line: ${formattedPv}.${altNote}`,
      suggestedSan: bestSan,
      suggestedUci: bestUci,
    };
  }

  return {
    role: 'coach',
    text: engineEnabled
      ? `Evaluating ${sideToMove}'s position with Stockfish—ask again in a second for candidate lines.`
      : `${sideToMove} is to move. Toggle Stockfish ON in the header for live evaluation and candidate moves (full interactive LLM coaching will plug right into this chat next).`,
  };
}

export function useChessGame(harnesses?: HarnessInfo[]) {
  const [state, setState] = useState<PersistedState>(() => getInitialState());
  const [aiThinking, setAiThinking] = useState(false);
  const [aiThinkingElapsedSec, setAiThinkingElapsedSec] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLastThought, setAiLastThought] = useState<AiThoughtInfo | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [aiRetryNonce, setAiRetryNonce] = useState(0);
  const [engineStatus, setEngineStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [engineError, setEngineError] = useState<string | undefined>(undefined);
  const [analysis, setAnalysis] = useState<EngineAnalysis | null>(null);

  const harnessAbortRef = useRef<AbortController | null>(null);
  const lastOutcomeLoggedRef = useRef<string | null>(null);

  const abortHarnessRequest = useCallback(() => {
    if (harnessAbortRef.current) {
      harnessAbortRef.current.abort();
      harnessAbortRef.current = null;
    }
  }, []);

  // Track latest state inside async callbacks without stale closures
  const stateRef = useRef(state);
  stateRef.current = state;

  // Sync audio mute
  useEffect(() => {
    chessAudio.setMuted(state.muted);
  }, [state.muted]);

  // Persist to localStorage
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Subscribe to Stockfish engine status
  useEffect(() => {
    const unsub = stockfishEngine.onStatusChange((status, err) => {
      setEngineStatus(status);
      setEngineError(err);
    });
    return unsub;
  }, []);

  // Reconstruct live position and move records
  const { chess: liveChess, records } = useMemo(
    () => replayPosition(state.initialFen, state.movesUci),
    [state.initialFen, state.movesUci]
  );

  const safeViewPly = Math.max(0, Math.min(records.length, state.viewPly));
  const isViewingHistory = safeViewPly < records.length;

  // Reconstruct viewed position (for board display, captured material, and inline analysis)
  const { chess: viewedChess } = useMemo(() => {
    if (!isViewingHistory) return { chess: liveChess };
    return replayPosition(state.initialFen, state.movesUci.slice(0, safeViewPly));
  }, [isViewingHistory, liveChess, state.initialFen, state.movesUci, safeViewPly]);

  const liveOutcome: GameOutcome = useMemo(
    () => computeGameOutcome(liveChess, state.manualOutcome),
    [liveChess, state.manualOutcome]
  );

  const viewedOutcome: GameOutcome = useMemo(
    () =>
      isViewingHistory
        ? computeGameOutcome(viewedChess, null)
        : liveOutcome,
    [isViewingHistory, viewedChess, liveOutcome]
  );

  const material = useMemo(
    () => computeMaterialSummary(viewedChess.fen()),
    [viewedChess]
  );

  const lastMove: MoveRecord | null =
    safeViewPly > 0 ? records[safeViewPly - 1] ?? null : null;

  const checkSquare: Square | null = useMemo(() => {
    if (!viewedChess.inCheck()) return null;
    return findKingSquare(viewedChess, viewedChess.turn());
  }, [viewedChess]);

  // Log game completion into the chat stream once per outcome
  useEffect(() => {
    if (liveOutcome.status !== 'over') {
      lastOutcomeLoggedRef.current = null;
      return;
    }
    const key = `${records.length}:${liveOutcome.result}:${liveOutcome.reason}`;
    if (lastOutcomeLoggedRef.current === key) return;
    lastOutcomeLoggedRef.current = key;
    setChatMessages((prev) => [
      ...prev,
      {
        id: makeMessageId(),
        role: 'system',
        text: `${liveOutcome.result} — ${outcomeReasonLabel(liveOutcome)}.`,
        ply: records.length,
        timestamp: Date.now(),
      },
    ]);
  }, [liveOutcome, records.length]);

  // Determine whether the user is allowed to make a move on the board right now
  const canInteract = useMemo(() => {
    if (isViewingHistory) return false;
    if (liveOutcome.status === 'over') return false;
    return liveChess.turn() === state.playerColor && !aiThinking;
  }, [state.playerColor, isViewingHistory, liveOutcome.status, liveChess, aiThinking]);

  // Track elapsed thinking seconds for AI harness moves
  useEffect(() => {
    if (!aiThinking || state.opponentKind !== 'harness') {
      setAiThinkingElapsedSec(0);
      return;
    }
    const started = Date.now();
    setAiThinkingElapsedSec(0);
    const id = window.setInterval(() => {
      setAiThinkingElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(id);
  }, [aiThinking, state.opponentKind]);

  // Play vs AI turn loop (Stockfish WASM OR AI Harness CLI)
  const liveFen = liveChess.fen();
  const liveTurn = liveChess.turn();
  const livePgn = useMemo(
    () => buildPgn(state.initialFen, state.movesUci),
    [state.initialFen, state.movesUci]
  );
  const isAiTurn = liveOutcome.status === 'playing' && liveTurn !== state.playerColor;

  const selectedHarness = useMemo(
    () => harnesses?.find((h) => h.id === state.harnessId),
    [harnesses, state.harnessId]
  );
  const selectedHarnessInstalled = selectedHarness?.installed;
  const selectedHarnessAuthed = selectedHarness?.authenticated;

  useEffect(() => {
    if (!isAiTurn) {
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      return;
    }

    let cancelled = false;
    setAiError(null);

    const applyBestUci = (bestUci: string): { ply: number; san: string; color: PlayerColor } | null => {
      let appliedInfo: { ply: number; san: string; color: PlayerColor } | null = null;
      setState((prev) => {
        if (prev.manualOutcome) return prev;
        const { chess: currentLive } = replayPosition(prev.initialFen, prev.movesUci);
        if (currentLive.fen() !== liveFen) return prev;

        const parsed = parseUciMove(bestUci);
        if (!parsed) return prev;
        try {
          const moved = currentLive.move(parsed);
          if (!moved) return prev;
          const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
          const nextMoves = [...prev.movesUci, uci];
          const wasAtLatest = prev.viewPly >= prev.movesUci.length;

          const record: MoveRecord = {
            ply: nextMoves.length,
            san: moved.san,
            uci,
            from: moved.from,
            to: moved.to,
            piece: moved.piece,
            color: moved.color,
            captured: moved.captured,
            promotion: moved.promotion,
            flags: moved.flags,
            fenAfter: currentLive.fen(),
          };
          chessAudio.play(getSoundForMove(record, currentLive));
          appliedInfo = { ply: nextMoves.length, san: moved.san, color: moved.color };

          return {
            ...prev,
            movesUci: nextMoves,
            viewPly: wasAtLatest ? nextMoves.length : prev.viewPly,
          };
        } catch {
          return prev;
        }
      });
      return appliedInfo;
    };

    if (state.opponentKind === 'harness') {
      if (selectedHarnessInstalled === false) {
        setAiThinking(false);
        setAiError(
          `${getHarnessLabel(state.harnessId)} CLI is not installed. Open Harnesses to install it or switch opponents.`
        );
        return;
      }
      if (selectedHarnessAuthed === false) {
        setAiThinking(false);
        setAiError(
          `Sign in with ${getHarnessLabel(state.harnessId)} to play against ${state.harnessModel}.`
        );
        return;
      }

      const controller = new AbortController();
      harnessAbortRef.current = controller;
      setAiThinking(true);

      const nextPlyExpected = stateRef.current.movesUci.length + 1;
      const moveColor: PlayerColor = liveTurn;
      const initFenSnap = stateRef.current.initialFen;

      void requestHarnessMoveApi(
        {
          harness: state.harnessId,
          model: state.harnessModel,
          effort: state.harnessEffort,
          fen: liveFen,
          pgn: livePgn,
        },
        controller.signal
      )
        .then((res) => {
          if (cancelled) return;
          if (res.resigned) {
            setState((prev) => {
              if (prev.manualOutcome) return prev;
              const { chess: currentLive } = replayPosition(prev.initialFen, prev.movesUci);
              if (currentLive.fen() !== liveFen) return prev;

              const winner = prev.playerColor;
              const loserLabel = winner === 'w' ? 'Black' : 'White';
              const winnerLabel = winner === 'w' ? 'White' : 'Black';
              const attempted =
                res.invalidMoves.length > 0 ? ` (${res.invalidMoves.join(', ')})` : '';

              chessAudio.play('gameOver');
              return {
                ...prev,
                viewPly: prev.movesUci.length,
                manualOutcome: {
                  status: 'over',
                  result: winner === 'w' ? '1-0' : '0-1',
                  reason: 'resignation',
                  winner,
                  detail: `${loserLabel} resigned after 2 illegal move attempts${attempted} — ${winnerLabel} wins`,
                },
              };
            });
            return;
          }

          setAiLastThought({
            moveSan: res.san,
            comment: res.comment,
            model: res.model,
            harness: res.harness,
            latencyMs: res.latencyMs,
          });

          const moveLabel = formatMoveLabel(initFenSnap, nextPlyExpected, moveColor, res.san);
          setChatMessages((prev) => [
            ...prev,
            {
              id: makeMessageId(),
              role: 'opponent',
              text: res.comment?.trim() || `Played ${res.san}.`,
              ply: nextPlyExpected,
              moveLabel,
              moveSan: res.san,
              model: res.model,
              latencyMs: res.latencyMs,
              timestamp: Date.now(),
            },
          ]);

          applyBestUci(res.uci);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          if (err instanceof Error && err.name === 'AbortError') return;
          setAiError(
            err instanceof Error ? err.message : 'AI harness failed to return a move.'
          );
        })
        .finally(() => {
          if (harnessAbortRef.current === controller) {
            harnessAbortRef.current = null;
          }
          if (!cancelled) setAiThinking(false);
        });

      return () => {
        cancelled = true;
        controller.abort();
        if (harnessAbortRef.current === controller) {
          harnessAbortRef.current = null;
        }
        setAiThinking(false);
      };
    }

    // Stockfish WASM opponent path
    setAiThinking(true);
    const diffConfig = getDifficultyConfig(state.difficulty);

    void stockfishEngine
      .getBestMove(liveFen, diffConfig, 360)
      .then((bestUci) => {
        if (cancelled || !bestUci) return;
        applyBestUci(bestUci);
      })
      .catch(() => {
        // Error surfaced via engineStatus listener
      })
      .finally(() => {
        if (!cancelled) setAiThinking(false);
      });

    return () => {
      cancelled = true;
      stockfishEngine.stop();
      setAiThinking(false);
    };
  }, [
    isAiTurn,
    liveFen,
    liveTurn,
    livePgn,
    state.opponentKind,
    state.difficulty,
    state.harnessId,
    state.harnessModel,
    state.harnessEffort,
    selectedHarnessInstalled,
    selectedHarnessAuthed,
    aiRetryNonce,
    abortHarnessRequest,
  ]);

  // Inline Stockfish Analysis loop (runs anytime Engine toggle is ON and Stockfish isn't busy making an AI move)
  const viewedFen = viewedChess.fen();
  const viewedIsGameOver = viewedChess.isGameOver();
  const viewedIsCheckmate = viewedChess.isCheckmate();
  const viewedTurn = viewedChess.turn();
  const stockfishBusyWithOpponent = isAiTurn && state.opponentKind === 'stockfish';

  useEffect(() => {
    if (!state.analysisEngineEnabled) {
      if (!stockfishBusyWithOpponent) {
        stockfishEngine.stop();
      }
      setAnalysis(null);
      return;
    }

    if (stockfishBusyWithOpponent) {
      // Hold previous analysis briefly while Stockfish picks its opponent move (~300ms)
      return;
    }

    if (viewedIsGameOver) {
      stockfishEngine.stop();
      const terminalLine = viewedIsCheckmate
        ? {
            multipv: 1,
            depth: 0,
            scoreType: 'mate' as const,
            score: viewedTurn === 'w' ? -1 : 1,
            pvUci: [],
            pvSan: [],
            bestMoveUci: '',
          }
        : null;
      setAnalysis({
        fen: viewedFen,
        depth: 0,
        lines: terminalLine ? [terminalLine] : [],
        isSearching: false,
      });
      return;
    }

    let cancelled = false;
    void stockfishEngine
      .analyzePosition(
        viewedFen,
        (nextAnalysis) => {
          if (!cancelled) {
            setAnalysis(nextAnalysis);
          }
        },
        { multiPv: 3, depth: 18 }
      )
      .catch(() => {
        // Error surfaced via engineStatus listener
      });

    return () => {
      cancelled = true;
      stockfishEngine.stop();
    };
  }, [
    state.analysisEngineEnabled,
    stockfishBusyWithOpponent,
    viewedFen,
    viewedIsGameOver,
    viewedIsCheckmate,
    viewedTurn,
  ]);

  // Execute a player move from UI
  const makeMove = useCallback((from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    const current = stateRef.current;

    if (current.viewPly < current.movesUci.length) {
      return false;
    }

    const { chess } = replayPosition(current.initialFen, current.movesUci);
    if (current.manualOutcome) return false;
    if (chess.isGameOver()) return false;
    if (chess.turn() !== current.playerColor) return false;

    try {
      const moved = chess.move({ from, to, promotion });
      if (!moved) return false;
      const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
      const nextMoves = [...current.movesUci, uci];

      const record: MoveRecord = {
        ply: nextMoves.length,
        san: moved.san,
        uci,
        from: moved.from,
        to: moved.to,
        piece: moved.piece,
        color: moved.color,
        captured: moved.captured,
        promotion: moved.promotion,
        flags: moved.flags,
        fenAfter: chess.fen(),
      };
      chessAudio.play(getSoundForMove(record, chess));

      setState((prev) => ({
        ...prev,
        movesUci: nextMoves,
        viewPly: nextMoves.length,
        manualOutcome: null,
      }));
      return true;
    } catch {
      return false;
    }
  }, []);

  // Play a UCI move (e.g. clicking an inline engine line or coach move chip)
  const playUciMove = useCallback(
    (uci: string): boolean => {
      const parsed = parseUciMove(uci);
      if (!parsed) return false;
      return makeMove(parsed.from, parsed.to, parsed.promotion);
    },
    [makeMove]
  );

  // Send a coaching prompt in the AI Coach & Chat panel
  const sendCoachPrompt = useCallback(
    (rawPrompt: string) => {
      const text = rawPrompt.trim();
      if (!text) return;

      const userMsg: ChatMessage = {
        id: makeMessageId(),
        role: 'user',
        text,
        ply: safeViewPly,
        timestamp: Date.now(),
      };

      const replyPayload = buildLocalCoachReply(
        text,
        viewedChess,
        analysis,
        stateRef.current.analysisEngineEnabled
      );

      const coachMsg: ChatMessage = {
        id: makeMessageId(),
        ...replyPayload,
        ply: safeViewPly,
        timestamp: Date.now() + 1,
      };

      setChatMessages((prev) => [...prev, userMsg, coachMsg]);
    },
    [viewedChess, analysis, safeViewPly]
  );

  // Start a new AI game with explicit difficulty & side choice
  const startNewAiGame = useCallback(
    (difficulty: DifficultyId, sideChoice: SideChoice) => {
      stockfishEngine.stop();
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      setAiLastThought(null);
      setChatMessages([]);
      lastOutcomeLoggedRef.current = null;
      const resolved = resolveSideChoice(sideChoice);
      setState((prev) => ({
        ...prev,
        mode: 'ai',
        difficulty,
        sideChoice,
        playerColor: resolved,
        orientation: resolved,
        initialFen: STANDARD_START_FEN,
        movesUci: [],
        viewPly: 0,
        manualOutcome: null,
      }));
    },
    [abortHarnessRequest]
  );

  const setDifficulty = useCallback((difficulty: DifficultyId) => {
    setState((prev) => ({ ...prev, difficulty }));
  }, []);

  const setSideChoice = useCallback((sideChoice: SideChoice) => {
    setState((prev) => ({ ...prev, sideChoice }));
  }, []);

  const setOpponentKind = useCallback(
    (opponentKind: OpponentKind) => {
      stockfishEngine.stop();
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      if (opponentKind === 'stockfish') {
        setAiLastThought(null);
      }
      setState((prev) => ({ ...prev, opponentKind }));
    },
    [abortHarnessRequest]
  );

  const setHarnessConfig = useCallback(
    (harnessId: HarnessId, harnessModel?: string) => {
      abortHarnessRequest();
      setAiError(null);
      setState((prev) => ({
        ...prev,
        opponentKind: 'harness',
        harnessId,
        harnessModel:
          harnessModel !== undefined
            ? harnessModel
            : harnessId === 'codex'
              ? 'gpt-5.4-mini'
              : harnessId === 'antigravity'
                ? 'gemini-3.6-flash'
                : 'sonnet',
      }));
    },
    [abortHarnessRequest]
  );

  const setHarnessModel = useCallback(
    (harnessModel: string) => {
      abortHarnessRequest();
      setAiError(null);
      setState((prev) => ({ ...prev, harnessModel }));
    },
    [abortHarnessRequest]
  );

  const setHarnessEffort = useCallback((harnessEffort: HarnessEffort) => {
    setState((prev) => ({ ...prev, harnessEffort }));
  }, []);

  const retryAiMove = useCallback(() => {
    setAiError(null);
    setAiRetryNonce((n) => n + 1);
  }, []);

  // Takeback / Undo
  const canTakeback = useMemo(() => {
    if (state.movesUci.length === 0) return false;
    if (state.playerColor === 'b' && state.movesUci.length < 2) return false;
    return true;
  }, [state.movesUci.length, state.playerColor]);

  const takeback = useCallback(() => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);

    setState((prev) => {
      if (prev.movesUci.length === 0) return prev;
      const { chess: currentLive } = replayPosition(prev.initialFen, prev.movesUci);
      const isCurrentlyPlayerTurn = currentLive.turn() === prev.playerColor;
      const pliesToRemove = isCurrentlyPlayerTurn ? 2 : 1;
      if (prev.movesUci.length < pliesToRemove) return prev;
      const nextMoves = prev.movesUci.slice(0, prev.movesUci.length - pliesToRemove);
      return {
        ...prev,
        movesUci: nextMoves,
        viewPly: nextMoves.length,
        manualOutcome: null,
      };
    });
  }, [abortHarnessRequest]);

  const resign = useCallback(() => {
    if (liveOutcome.status === 'over') return;
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);

    const loser: PlayerColor = stateRef.current.playerColor;
    const winner: PlayerColor = loser === 'w' ? 'b' : 'w';

    chessAudio.play('gameOver');
    setState((prev) => ({
      ...prev,
      viewPly: prev.movesUci.length,
      manualOutcome: {
        status: 'over',
        result: winner === 'w' ? '1-0' : '0-1',
        reason: 'resignation',
        winner,
      },
    }));
  }, [liveOutcome.status, abortHarnessRequest]);

  // History navigation
  const goToPly = useCallback((ply: number) => {
    setState((prev) => ({
      ...prev,
      viewPly: Math.max(0, Math.min(prev.movesUci.length, ply)),
    }));
  }, []);

  const stepBack = useCallback(() => {
    setState((prev) => ({
      ...prev,
      viewPly: Math.max(0, prev.viewPly - 1),
    }));
  }, []);

  const stepForward = useCallback(() => {
    setState((prev) => ({
      ...prev,
      viewPly: Math.min(prev.movesUci.length, prev.viewPly + 1),
    }));
  }, []);

  const jumpToStart = useCallback(() => {
    setState((prev) => ({ ...prev, viewPly: 0 }));
  }, []);

  const jumpToLatest = useCallback(() => {
    setState((prev) => ({ ...prev, viewPly: prev.movesUci.length }));
  }, []);

  const flipBoard = useCallback(() => {
    setState((prev) => ({
      ...prev,
      orientation: prev.orientation === 'w' ? 'b' : 'w',
    }));
  }, []);

  const toggleMute = useCallback(() => {
    setState((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const toggleAnalysisEngine = useCallback(() => {
    setState((prev) => ({
      ...prev,
      analysisEngineEnabled: !prev.analysisEngineEnabled,
    }));
  }, []);

  const loadFen = useCallback(
    (fen: string): { ok: true } | { ok: false; error: string } => {
      const validated = validateFenString(fen);
      if (!validated.ok) return validated;

      stockfishEngine.stop();
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      setAiLastThought(null);
      lastOutcomeLoggedRef.current = null;

      const { turn } = getStartingMoveNumber(validated.fen);
      setChatMessages([
        {
          id: makeMessageId(),
          role: 'system',
          text: `Loaded custom FEN position (${turn === 'w' ? 'White' : 'Black'} to move). Inline Stockfish analysis enabled.`,
          ply: 0,
          timestamp: Date.now(),
        },
      ]);

      setState((prev) => ({
        ...prev,
        mode: 'ai',
        initialFen: validated.fen,
        movesUci: [],
        viewPly: 0,
        playerColor: turn,
        orientation: turn,
        analysisEngineEnabled: true,
        manualOutcome: null,
      }));
      return { ok: true };
    },
    [abortHarnessRequest]
  );

  const loadPgn = useCallback(
    (pgn: string): { ok: true } | { ok: false; error: string } => {
      const parsed = parsePgnToStartAndMoves(pgn);
      if (!parsed) {
        return { ok: false, error: 'Could not parse PGN. Check move notation or headers.' };
      }

      stockfishEngine.stop();
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      setAiLastThought(null);
      lastOutcomeLoggedRef.current = null;

      const { chess } = replayPosition(parsed.initialFen, parsed.movesUci);
      const turn = chess.turn();

      setChatMessages([
        {
          id: makeMessageId(),
          role: 'system',
          text: `Imported PGN (${parsed.movesUci.length} plies). Use the move ribbon to step through or continue playing as ${turn === 'w' ? 'White' : 'Black'}.`,
          ply: parsed.movesUci.length,
          timestamp: Date.now(),
        },
      ]);

      setState((prev) => ({
        ...prev,
        mode: 'ai',
        initialFen: parsed.initialFen,
        movesUci: parsed.movesUci,
        viewPly: parsed.movesUci.length,
        playerColor: turn,
        orientation: turn,
        analysisEngineEnabled: true,
        manualOutcome: null,
      }));
      return { ok: true };
    },
    [abortHarnessRequest]
  );

  const currentPgn = useMemo(() => {
    const res = liveOutcome.status === 'over' ? liveOutcome.result : undefined;
    return buildPgn(state.initialFen, state.movesUci, res);
  }, [state.initialFen, state.movesUci, liveOutcome]);

  // Subtle keyboard arrow navigation when not typing in inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBack();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepForward();
      } else if (e.key === 'ArrowUp' || e.key === 'Home') {
        e.preventDefault();
        jumpToStart();
      } else if (e.key === 'ArrowDown' || e.key === 'End') {
        e.preventDefault();
        jumpToLatest();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stepBack, stepForward, jumpToStart, jumpToLatest]);

  return {
    state,
    liveChess,
    viewedChess,
    records,
    viewPly: safeViewPly,
    isViewingHistory,
    liveOutcome,
    viewedOutcome,
    material,
    lastMove,
    checkSquare,
    canInteract,
    aiThinking,
    aiThinkingElapsedSec,
    aiError,
    aiLastThought,
    chatMessages,
    engineStatus,
    engineError,
    analysis,
    currentPgn,
    canTakeback,
    // Actions
    makeMove,
    playUciMove,
    sendCoachPrompt,
    startNewAiGame,
    setDifficulty,
    setSideChoice,
    setOpponentKind,
    setHarnessConfig,
    setHarnessModel,
    setHarnessEffort,
    retryAiMove,
    takeback,
    resign,
    goToPly,
    stepBack,
    stepForward,
    jumpToStart,
    jumpToLatest,
    flipBoard,
    toggleMute,
    toggleAnalysisEngine,
    loadFen,
    loadPgn,
  };
}
