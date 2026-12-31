import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileInput,
  Flag,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import {
  formatEvalScore,
  formatPvLineWithNumbers,
  getStartingMoveNumber,
  outcomeReasonLabel,
} from '../lib/chessHelpers';
import type {
  DifficultyId,
  EngineAnalysis,
  GameOutcome,
  MoveRecord,
  PlayerColor,
  SideChoice,
} from '../types/chess';

interface InlineMatchDeckProps {
  initialFen: string;
  currentFen: string;
  currentPgn: string;
  records: MoveRecord[];
  viewPly: number;
  isViewingHistory: boolean;
  outcome: GameOutcome;
  difficulty: DifficultyId;
  sideChoice: SideChoice;
  playerColor: PlayerColor;
  canTakeback: boolean;
  canPlayEngineMove: boolean;
  engineEnabled: boolean;
  engineStatus: 'idle' | 'loading' | 'ready' | 'error';
  engineError?: string;
  analysis: EngineAnalysis | null;
  onGoToPly: (ply: number) => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onJumpToStart: () => void;
  onJumpToLatest: () => void;
  onTakeback: () => void;
  onResign: () => void;
  onPlayUciMove: (uci: string) => void;
  onStartNewGame: (difficulty: DifficultyId, sideChoice: SideChoice) => void;
  onLoadFen: (fen: string) => { ok: true } | { ok: false; error: string };
  onLoadPgn: (pgn: string) => { ok: true } | { ok: false; error: string };
}

export function InlineMatchDeck({
  initialFen,
  currentFen,
  currentPgn,
  records,
  viewPly,
  isViewingHistory,
  outcome,
  difficulty,
  sideChoice,
  playerColor,
  canTakeback,
  canPlayEngineMove,
  engineEnabled,
  engineStatus,
  engineError,
  analysis,
  onGoToPly,
  onStepBack,
  onStepForward,
  onJumpToStart,
  onJumpToLatest,
  onTakeback,
  onResign,
  onPlayUciMove,
  onStartNewGame,
  onLoadFen,
  onLoadPgn,
}: InlineMatchDeckProps) {
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importTab, setImportTab] = useState<'fen' | 'pgn'>('fen');
  const [fenDraft, setFenDraft] = useState(currentFen);
  const [pgnDraft, setPgnDraft] = useState('');
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  const isOver = outcome.status === 'over';
  const startInfo = getStartingMoveNumber(initialFen);
  const startOffset = startInfo.turn === 'b' ? 1 : 0;

  useEffect(() => {
    setFenDraft(currentFen);
  }, [currentFen]);

  useEffect(() => {
    activeMoveRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [viewPly, records.length]);

  const handleCopy = async (kind: 'fen' | 'pgn') => {
    const text = kind === 'fen' ? currentFen : currentPgn || '*';
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(kind);
      window.setTimeout(() => {
        setCopiedField((curr) => (curr === kind ? null : curr));
      }, 1500);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoadFen(fenDraft);
    if (res.ok) {
      setImportFeedback({ type: 'ok', text: 'FEN position loaded.' });
      setImportOpen(false);
    } else {
      setImportFeedback({ type: 'error', text: res.error });
    }
  };

  const handleLoadPgn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoadPgn(pgnDraft);
    if (res.ok) {
      setPgnDraft('');
      setImportFeedback({ type: 'ok', text: 'PGN imported.' });
      setImportOpen(false);
    } else {
      setImportFeedback({ type: 'error', text: res.error });
    }
  };

  return (
    <div className="overflow-hidden rounded-[10px] border border-[#e8d5b5]/11 bg-[#191613]">
      {/* Outcome Banner when match ends */}
      {isOver && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#d4a959]/30 bg-gradient-to-r from-[#d4a959]/14 via-[#231d17] to-[#191613] px-3.5 py-2.5">
          <div>
            <span className="font-mono-chess text-[10.5px] font-bold tracking-wider text-[#e9c57e] uppercase">
              {outcome.result}
            </span>
            <p className="font-serif-salon text-[17px] leading-tight font-semibold text-[#f4ede2]">
              {outcomeReasonLabel(outcome)}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onStartNewGame(difficulty, sideChoice)}
              className="inline-flex items-center gap-1.5 rounded-[7px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-3 py-1.5 text-[11.5px] font-bold text-[#16110b] transition-all hover:brightness-108"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rematch
            </button>
            <button
              type="button"
              onClick={() => {
                const opposite: SideChoice = playerColor === 'w' ? 'b' : 'w';
                onStartNewGame(difficulty, opposite);
              }}
              className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#e8d5b5]/14 bg-[#221d18] px-2.5 py-1.5 text-[11.5px] font-medium text-[#e7ddd0] transition-colors hover:border-[#d4a959]/40"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
              Swap
            </button>
          </div>
        </div>
      )}

      {/* History Viewing Banner */}
      {isViewingHistory && (
        <div className="flex items-center justify-between gap-2 border-b border-[#e8d5b5]/10 bg-[#251f18] px-3 py-1.5 text-[11px]">
          <span className="text-[#e7c27a]">
            Viewing move {viewPly} of {records.length} (read-only history)
          </span>
          <button
            type="button"
            onClick={onJumpToLatest}
            className="rounded-[5px] border border-[#d4a959]/40 bg-[#d4a959]/16 px-2 py-0.5 font-semibold text-[#f6dfb1] transition-colors hover:bg-[#d4a959]/25"
          >
            Jump to Latest
          </button>
        </div>
      )}

      {/* Horizontal Move Ribbon + Transport Scrubber */}
      <div className="flex items-center gap-2 border-b border-[#e8d5b5]/10 px-2.5 py-2">
        <div className="chess-scroll flex flex-1 items-center gap-1 overflow-x-auto pb-0.5">
          {records.length === 0 ? (
            <span className="px-1.5 text-[11.5px] text-[#7c7162]">
              Make a move on the board to begin...
            </span>
          ) : (
            records.map((rec, idx) => {
              const moveNum = startInfo.moveNumber + Math.floor((idx + startOffset) / 2);
              const showNum = rec.color === 'w' || idx === 0;
              const prefix = showNum ? (rec.color === 'w' ? `${moveNum}.` : `${moveNum}...`) : '';
              const active = viewPly === rec.ply;

              return (
                <button
                  key={rec.ply}
                  ref={active ? activeMoveRef : null}
                  type="button"
                  onClick={() => onGoToPly(rec.ply)}
                  className={`font-mono-chess shrink-0 rounded-[5px] px-2 py-1 text-[11.5px] transition-colors ${
                    active
                      ? 'bg-[#d4a959]/18 font-semibold text-[#f8e0b0] ring-1 ring-[#d4a959]/45'
                      : 'text-[#b5a998] hover:bg-[#221d18] hover:text-[#f4ede2]'
                  }`}
                >
                  {prefix && <span className="mr-1 text-[#7c7162]">{prefix}</span>}
                  {rec.san}
                </button>
              );
            })
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onJumpToStart}
            disabled={viewPly === 0}
            title="First move (Home)"
            aria-label="Jump to start"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] transition-colors hover:border-[#d4a959]/40 hover:text-[#f4ede2] disabled:opacity-30"
          >
            <ChevronFirst className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onStepBack}
            disabled={viewPly === 0}
            title="Previous move (Left Arrow)"
            aria-label="Previous move"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] transition-colors hover:border-[#d4a959]/40 hover:text-[#f4ede2] disabled:opacity-30"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={viewPly >= records.length}
            title="Next move (Right Arrow)"
            aria-label="Next move"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] transition-colors hover:border-[#d4a959]/40 hover:text-[#f4ede2] disabled:opacity-30"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onJumpToLatest}
            disabled={viewPly >= records.length}
            title="Latest move (End)"
            aria-label="Jump to latest move"
            className="flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] transition-colors hover:border-[#d4a959]/40 hover:text-[#f4ede2] disabled:opacity-30"
          >
            <ChevronLast className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Stockfish Top Lines (no separate Analysis tab!) */}
      {engineEnabled && (
        <div className="divide-y divide-[#e8d5b5]/6 border-b border-[#e8d5b5]/10 bg-[#d4a959]/[0.04]">
          {engineStatus === 'error' ? (
            <div className="px-3 py-2 text-[11.5px] text-[#e48e87]">
              {engineError ?? 'Stockfish WASM failed to initialize.'}
            </div>
          ) : !analysis || analysis.lines.length === 0 ? (
            <div className="flex items-center justify-between px-3 py-2 text-[11.5px] text-[#8d8170]">
              <span>
                {engineStatus === 'loading'
                  ? 'Loading Stockfish 18 WASM engine...'
                  : analysis && !analysis.isSearching
                    ? 'Game over — no legal continuations.'
                    : 'Evaluating position...'}
              </span>
              <span className="font-mono-chess text-[10px] text-[#7b7061]">Stockfish 18</span>
            </div>
          ) : (
            analysis.lines.slice(0, 3).map((line, index) => {
              const scoreText = formatEvalScore(line.scoreType, line.score);
              const whiteEdge = line.score >= 0;
              const formattedPv = formatPvLineWithNumbers(analysis.fen, line.pvSan);
              return (
                <button
                  key={line.multipv}
                  type="button"
                  disabled={!canPlayEngineMove || !line.bestMoveUci}
                  onClick={() => {
                    if (line.bestMoveUci) onPlayUciMove(line.bestMoveUci);
                  }}
                  title={
                    canPlayEngineMove && line.bestMoveUci
                      ? `Play ${line.pvSan[0] ?? line.bestMoveUci}`
                      : undefined
                  }
                  className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors hover:bg-[#d4a959]/[0.08] disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span
                    className={`font-mono-chess inline-flex w-10 shrink-0 justify-center rounded-[4px] px-1 py-0.5 text-[10.5px] font-bold ${
                      whiteEdge
                        ? 'bg-[#ece2d1] text-[#191511]'
                        : 'border border-[#e8d5b5]/15 bg-[#2a241e] text-[#f4ede2]'
                    }`}
                  >
                    {scoreText}
                  </span>
                  <span className="font-mono-chess min-w-0 flex-1 truncate text-[11.5px] text-[#ded3c3]">
                    {formattedPv || '—'}
                  </span>
                  {index === 0 && analysis.depth > 0 && (
                    <span className="font-mono-chess shrink-0 text-[10px] text-[#847868]">
                      d{analysis.depth}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}

      {/* Collapsible FEN / PGN Import Drawer */}
      {importOpen && (
        <div className="border-b border-[#e8d5b5]/10 bg-[#15120f] p-3">
          <div className="mb-2 flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/10 bg-[#110f0d] p-0.5">
            <button
              type="button"
              onClick={() => {
                setImportTab('fen');
                setImportFeedback(null);
              }}
              className={`flex-1 rounded-[4px] py-1 text-[11px] font-semibold transition-colors ${
                importTab === 'fen'
                  ? 'bg-[#251f19] text-[#f6dfb1]'
                  : 'text-[#847868] hover:text-[#dfd5c7]'
              }`}
            >
              Load FEN
            </button>
            <button
              type="button"
              onClick={() => {
                setImportTab('pgn');
                setImportFeedback(null);
              }}
              className={`flex-1 rounded-[4px] py-1 text-[11px] font-semibold transition-colors ${
                importTab === 'pgn'
                  ? 'bg-[#251f19] text-[#f6dfb1]'
                  : 'text-[#847868] hover:text-[#dfd5c7]'
              }`}
            >
              Import PGN
            </button>
          </div>

          {importTab === 'fen' ? (
            <form onSubmit={handleLoadFen} className="flex gap-2">
              <input
                type="text"
                value={fenDraft}
                onChange={(e) => {
                  setFenDraft(e.target.value);
                  setImportFeedback(null);
                }}
                placeholder="Paste FEN string..."
                aria-label="FEN position input"
                className="font-mono-chess min-w-0 flex-1 rounded-[6px] border border-[#e8d5b5]/12 bg-[#110f0d] px-2.5 py-1.5 text-[11px] text-[#f4ede2] placeholder-[#716658] outline-none focus:border-[#d4a959]"
              />
              <button
                type="submit"
                className="shrink-0 rounded-[6px] border border-[#d4a959]/40 bg-[#d4a959]/16 px-3 py-1.5 text-[11.5px] font-semibold text-[#f6dfb1] transition-colors hover:bg-[#d4a959]/25"
              >
                Load
              </button>
            </form>
          ) : (
            <form onSubmit={handleLoadPgn} className="flex flex-col gap-2">
              <textarea
                rows={2}
                value={pgnDraft}
                onChange={(e) => {
                  setPgnDraft(e.target.value);
                  setImportFeedback(null);
                }}
                placeholder="Paste PGN moves (e.g. 1. e4 c5 2. Nf3 d6)..."
                aria-label="PGN import input"
                className="font-mono-chess w-full resize-none rounded-[6px] border border-[#e8d5b5]/12 bg-[#110f0d] px-2.5 py-1.5 text-[11px] text-[#f4ede2] placeholder-[#716658] outline-none focus:border-[#d4a959]"
              />
              <button
                type="submit"
                className="self-end rounded-[6px] border border-[#d4a959]/40 bg-[#d4a959]/16 px-3 py-1 text-[11.5px] font-semibold text-[#f6dfb1] transition-colors hover:bg-[#d4a959]/25"
              >
                Import PGN
              </button>
            </form>
          )}

          {importFeedback && (
            <p
              className={`mt-1.5 text-[11px] ${
                importFeedback.type === 'ok' ? 'text-[#d4a959]' : 'text-[#e48e87]'
              }`}
            >
              {importFeedback.text}
            </p>
          )}
        </div>
      )}

      {/* Bottom Action & Utility Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#14110e] px-2.5 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTakeback}
            disabled={!canTakeback}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/10 bg-[#221d18] px-2.5 py-1 text-[11.5px] font-medium text-[#cfc3b2] transition-colors hover:border-[#d4a959]/35 hover:text-[#f4ede2] disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>

          {!isOver && (
            <button
              type="button"
              onClick={onResign}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/10 bg-[#221d18] px-2.5 py-1 text-[11.5px] font-medium text-[#e4968f] transition-colors hover:border-[#c96a62]/45 hover:bg-[#31201e]"
            >
              <Flag className="h-3.5 w-3.5" />
              Resign
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-[6px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
              importOpen
                ? 'border-[#d4a959]/45 bg-[#d4a959]/16 text-[#f6dfb1]'
                : 'border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] hover:border-[#d4a959]/35 hover:text-[#f4ede2]'
            }`}
          >
            <FileInput className="h-3 w-3" />
            FEN / PGN
          </button>

          <button
            type="button"
            onClick={() => void handleCopy('fen')}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/10 bg-[#221d18] px-2 py-1 text-[11px] font-medium text-[#b2a695] transition-colors hover:border-[#d4a959]/35 hover:text-[#f4ede2]"
          >
            {copiedField === 'fen' ? (
              <Check className="h-3 w-3 text-[#d4a959]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedField === 'fen' ? 'Copied' : 'FEN'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopy('pgn')}
            className="inline-flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/10 bg-[#221d18] px-2 py-1 text-[11px] font-medium text-[#b2a695] transition-colors hover:border-[#d4a959]/35 hover:text-[#f4ede2]"
          >
            {copiedField === 'pgn' ? (
              <Check className="h-3 w-3 text-[#d4a959]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedField === 'pgn' ? 'Copied' : 'PGN'}
          </button>
        </div>
      </div>
    </div>
  );
}
