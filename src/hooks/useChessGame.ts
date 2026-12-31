import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PieceSymbol, Square } from 'chess.js';
import { chessAudio } from '../lib/audio';
import {
  STANDARD_START_FEN,
  buildPgn,
  computeGameOutcome,
  computeMaterialSummary,
  findKingSquare,
  getDifficultyConfig,
  getSoundForMove,
  parsePgnToStartAndMoves,
  parseUciMove,
  replayPosition,
  validateFenString,
} from '../lib/chessHelpers';
import { stockfishEngine } from '../lib/stockfishEngine';
import { getHarnessLabel, requestHarnessMoveApi } from '../lib/harnessClient';
import { loadPersistedState, savePersistedState } from '../lib/storage';
import type {
  DifficultyId,
  EngineAnalysis,
  GameMode,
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

export function useChessGame(harnesses?: HarnessInfo[]) {
  const [state, setState] = useState<PersistedState>(() => getInitialState());
  const [aiThinking, setAiThinking] = useState(false);
  const [aiThinkingElapsedSec, setAiThinkingElapsedSec] = useState(0);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLastThought, setAiLastThought] = useState<AiThoughtInfo | null>(null);
  const [aiRetryNonce, setAiRetryNonce] = useState(0);
  const [engineStatus, setEngineStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [engineError, setEngineError] = useState<string | undefined>(undefined);
  const [analysis, setAnalysis] = useState<EngineAnalysis | null>(null);

  const harnessAbortRef = useRef<AbortController | null>(null);

  const abortHarnessRequest = useCallback(() => {
    if (harnessAbortRef.current) {
      harnessAbortRef.current.abort();
      harnessAbortRef.current = null;
    }
  }, []);

  // Track latest viewPly inside async callbacks without stale closures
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

  // Reconstruct viewed position (for board display, captured material, and analysis)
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

  // Determine whether the user is allowed to make a move on the board right now
  const canInteract = useMemo(() => {
    if (state.mode === 'analysis') {
      // Analysis allows playing from any viewed ply (truncates future moves)
      return !viewedChess.isGameOver();
    }
    // View-only history in Play vs AI and Local Pass-and-Play
    if (isViewingHistory) return false;
    if (liveOutcome.status === 'over') return false;
    if (state.mode === 'ai') {
      return liveChess.turn() === state.playerColor && !aiThinking;
    }
    return true;
  }, [
    state.mode,
    state.playerColor,
    viewedChess,
    isViewingHistory,
    liveOutcome.status,
    liveChess,
    aiThinking,
  ]);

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
  const isAiTurn =
    state.mode === 'ai' &&
    liveOutcome.status === 'playing' &&
    liveTurn !== state.playerColor;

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

    const applyBestUci = (bestUci: string) => {
      setState((prev) => {
        if (prev.mode !== 'ai' || prev.manualOutcome) return prev;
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

          return {
            ...prev,
            movesUci: nextMoves,
            viewPly: wasAtLatest ? nextMoves.length : prev.viewPly,
          };
        } catch {
          return prev;
        }
      });
    };

    if (state.opponentKind === 'harness') {
      // Wait cleanly if we already know the selected harness is not ready yet
      if (selectedHarnessInstalled === false) {
        setAiThinking(false);
        setAiError(
          `${getHarnessLabel(state.harnessId)} CLI is not installed. Open Sign In to install it or switch harnesses.`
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
              if (prev.mode !== 'ai' || prev.manualOutcome) return prev;
              const { chess: currentLive } = replayPosition(prev.initialFen, prev.movesUci);
              if (currentLive.fen() !== liveFen) return prev;

              const winner = prev.playerColor;
              const loserLabel = winner === 'w' ? 'Black' : 'White';
              const winnerLabel = winner === 'w' ? 'White' : 'Black';
              const attempted =
                res.invalidMoves.length > 0
                  ? ` (${res.invalidMoves.join(', ')})`
                  : '';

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

    // Stockfish WASM path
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

  // Live Stockfish Analysis loop (Analysis mode only)
  const viewedFen = viewedChess.fen();
  const viewedIsGameOver = viewedChess.isGameOver();
  const viewedIsCheckmate = viewedChess.isCheckmate();
  const viewedTurn = viewedChess.turn();

  useEffect(() => {
    if (state.mode !== 'analysis' || !state.analysisEngineEnabled) {
      if (state.mode !== 'ai') {
        stockfishEngine.stop();
      }
      setAnalysis(null);
      return;
    }

    if (viewedIsGameOver) {
      stockfishEngine.stop();
      const terminalLine = viewedIsCheckmate
        ? {
            multipv: 1,
            depth: 0,
            scoreType: 'mate' as const,
            score: viewedTurn === 'w' ? -0.001 : 0.001, // handled cleanly via winner sign
            pvUci: [],
            pvSan: [],
            bestMoveUci: '',
          }
        : null;
      setAnalysis({
        fen: viewedFen,
        depth: 0,
        lines: terminalLine
          ? [
              {
                ...terminalLine,
                score: viewedTurn === 'w' ? -1 : 1,
              },
            ]
          : [],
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
    state.mode,
    state.analysisEngineEnabled,
    viewedFen,
    viewedIsGameOver,
    viewedIsCheckmate,
    viewedTurn,
  ]);

  // Execute a player move from UI
  const makeMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
      const current = stateRef.current;

      // Determine base move list: truncate in analysis if viewing history, block in AI/local
      const baseMoves =
        current.mode === 'analysis'
          ? current.movesUci.slice(0, current.viewPly)
          : current.movesUci;

      if (current.mode !== 'analysis' && current.viewPly < current.movesUci.length) {
        return false;
      }

      const { chess } = replayPosition(current.initialFen, baseMoves);
      if (current.mode !== 'analysis' && current.manualOutcome) return false;
      if (chess.isGameOver()) return false;
      if (current.mode === 'ai' && chess.turn() !== current.playerColor) return false;

      try {
        const moved = chess.move({ from, to, promotion });
        if (!moved) return false;
        const uci = `${moved.from}${moved.to}${moved.promotion ?? ''}`;
        const nextMoves = [...baseMoves, uci];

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
    },
    []
  );

  // Play a UCI move (e.g. clicking an engine line in Analysis mode)
  const playUciMove = useCallback(
    (uci: string): boolean => {
      const parsed = parseUciMove(uci);
      if (!parsed) return false;
      return makeMove(parsed.from, parsed.to, parsed.promotion);
    },
    [makeMove]
  );

  // Switch game mode
  const setMode = useCallback((nextMode: GameMode) => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);
    if (nextMode !== 'ai') {
      setAiLastThought(null);
    }

    setState((prev) => {
      if (prev.mode === nextMode) return prev;
      if (nextMode === 'analysis') {
        // Carry the current board game seamlessly into Analysis mode!
        return {
          ...prev,
          mode: 'analysis',
          manualOutcome: null,
        };
      }
      if (nextMode === 'ai') {
        const resolved = resolveSideChoice(prev.sideChoice);
        return {
          ...prev,
          mode: 'ai',
          initialFen: STANDARD_START_FEN,
          movesUci: [],
          viewPly: 0,
          playerColor: resolved,
          orientation: resolved,
          manualOutcome: null,
        };
      }
      // Local pass-and-play starts fresh on standard board
      return {
        ...prev,
        mode: 'local',
        initialFen: STANDARD_START_FEN,
        movesUci: [],
        viewPly: 0,
        orientation: 'w',
        manualOutcome: null,
      };
    });
  }, [abortHarnessRequest]);

  // Start a new AI game with explicit difficulty & side choice
  const startNewAiGame = useCallback(
    (difficulty: DifficultyId, sideChoice: SideChoice) => {
      stockfishEngine.stop();
      abortHarnessRequest();
      setAiThinking(false);
      setAiError(null);
      setAiLastThought(null);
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

  const startNewLocalGame = useCallback(() => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);
    setAiLastThought(null);
    setState((prev) => ({
      ...prev,
      mode: 'local',
      initialFen: STANDARD_START_FEN,
      movesUci: [],
      viewPly: 0,
      orientation: 'w',
      manualOutcome: null,
    }));
  }, [abortHarnessRequest]);

  const resetAnalysisBoard = useCallback(() => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setState((prev) => ({
      ...prev,
      mode: 'analysis',
      initialFen: STANDARD_START_FEN,
      movesUci: [],
      viewPly: 0,
      manualOutcome: null,
    }));
  }, [abortHarnessRequest]);

  const sendToAnalysis = useCallback(() => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);
    setState((prev) => ({
      ...prev,
      mode: 'analysis',
      manualOutcome: null,
    }));
  }, [abortHarnessRequest]);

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

  const setHarnessEffort = useCallback(
    (harnessEffort: HarnessEffort) => {
      setState((prev) => ({ ...prev, harnessEffort }));
    },
    []
  );

  const retryAiMove = useCallback(() => {
    setAiError(null);
    setAiRetryNonce((n) => n + 1);
  }, []);

  // Takeback / Undo
  const canTakeback = useMemo(() => {
    if (state.movesUci.length === 0) return false;
    if (state.mode === 'ai') {
      // If player is Black and only White's first move has been played, there is no player move to undo
      if (state.playerColor === 'b' && state.movesUci.length < 2) return false;
      return true;
    }
    return true;
  }, [state.mode, state.movesUci.length, state.playerColor]);

  const takeback = useCallback(() => {
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);

    setState((prev) => {
      if (prev.movesUci.length === 0) return prev;

      if (prev.mode === 'ai') {
        const { chess: currentLive } = replayPosition(prev.initialFen, prev.movesUci);
        // If it's currently player's turn (and game didn't end on player's move), undo 2 plies (AI + player).
        // If AI is thinking or player just delivered checkmate/draw, undo 1 ply back to player's turn.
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
      }

      if (prev.mode === 'analysis') {
        const targetLen = Math.max(0, prev.viewPly - 1);
        const nextMoves = prev.movesUci.slice(0, targetLen);
        return {
          ...prev,
          movesUci: nextMoves,
          viewPly: nextMoves.length,
          manualOutcome: null,
        };
      }

      // Local pass-and-play: undo 1 ply
      const nextMoves = prev.movesUci.slice(0, prev.movesUci.length - 1);
      return {
        ...prev,
        movesUci: nextMoves,
        viewPly: nextMoves.length,
        manualOutcome: null,
      };
    });
  }, []);

  const resign = useCallback(() => {
    if (liveOutcome.status === 'over') return;
    stockfishEngine.stop();
    abortHarnessRequest();
    setAiThinking(false);
    setAiError(null);

    const loser: PlayerColor =
      stateRef.current.mode === 'ai'
        ? stateRef.current.playerColor
        : liveChess.turn();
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
  }, [liveOutcome.status, liveChess]);

  const agreeDraw = useCallback(() => {
    if (liveOutcome.status === 'over') return;
    stockfishEngine.stop();
    setAiThinking(false);
    chessAudio.play('gameOver');
    setState((prev) => ({
      ...prev,
      viewPly: prev.movesUci.length,
      manualOutcome: {
        status: 'over',
        result: '1/2-1/2',
        reason: 'agreement',
        winner: null,
      },
    }));
  }, [liveOutcome.status]);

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

  const loadFen = useCallback((fen: string): { ok: true } | { ok: false; error: string } => {
    const validated = validateFenString(fen);
    if (!validated.ok) return validated;

    stockfishEngine.stop();
    setAiThinking(false);
    setState((prev) => ({
      ...prev,
      mode: 'analysis',
      initialFen: validated.fen,
      movesUci: [],
      viewPly: 0,
      manualOutcome: null,
    }));
    return { ok: true };
  }, []);

  const loadPgn = useCallback((pgn: string): { ok: true } | { ok: false; error: string } => {
    const parsed = parsePgnToStartAndMoves(pgn);
    if (!parsed) {
      return { ok: false, error: 'Could not parse PGN. Check move notation or headers.' };
    }

    stockfishEngine.stop();
    setAiThinking(false);
    setState((prev) => ({
      ...prev,
      mode: 'analysis',
      initialFen: parsed.initialFen,
      movesUci: parsed.movesUci,
      viewPly: parsed.movesUci.length,
      manualOutcome: null,
    }));
    return { ok: true };
  }, []);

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
    engineStatus,
    engineError,
    analysis,
    currentPgn,
    canTakeback,
    // Actions
    makeMove,
    playUciMove,
    setMode,
    startNewAiGame,
    startNewLocalGame,
    resetAnalysisBoard,
    sendToAnalysis,
    setDifficulty,
    setSideChoice,
    setOpponentKind,
    setHarnessConfig,
    setHarnessModel,
    setHarnessEffort,
    retryAiMove,
    takeback,
    resign,
    agreeDraw,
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
