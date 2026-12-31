import { useEffect, useState } from 'react';
import { Cpu, RotateCcw, Undo2 } from 'lucide-react';
import { formatEvalScore, formatPvLineWithNumbers } from '../lib/chessHelpers';
import type { EngineAnalysis } from '../types/chess';

interface AnalysisPanelProps {
  currentFen: string;
  analysis: EngineAnalysis | null;
  engineEnabled: boolean;
  engineStatus: 'idle' | 'loading' | 'ready' | 'error';
  engineError?: string;
  canTakeback: boolean;
  onToggleEngine: () => void;
  onPlayUciMove: (uci: string) => void;
  onLoadFen: (fen: string) => { ok: true } | { ok: false; error: string };
  onLoadPgn: (pgn: string) => { ok: true } | { ok: false; error: string };
  onResetBoard: () => void;
  onTakeback: () => void;
}

export function AnalysisPanel({
  currentFen,
  analysis,
  engineEnabled,
  engineStatus,
  engineError,
  canTakeback,
  onToggleEngine,
  onPlayUciMove,
  onLoadFen,
  onLoadPgn,
  onResetBoard,
  onTakeback,
}: AnalysisPanelProps) {
  const [fenInput, setFenInput] = useState(currentFen);
  const [pgnInput, setPgnInput] = useState('');
  const [importTab, setImportTab] = useState<'fen' | 'pgn'>('fen');
  const [importFeedback, setImportFeedback] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    setFenInput(currentFen);
  }, [currentFen]);

  const handleLoadFen = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoadFen(fenInput);
    if (res.ok) {
      setImportFeedback({ type: 'ok', text: 'FEN position loaded.' });
    } else {
      setImportFeedback({ type: 'error', text: res.error });
    }
  };

  const handleLoadPgn = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoadPgn(pgnInput);
    if (res.ok) {
      setPgnInput('');
      setImportFeedback({ type: 'ok', text: 'PGN game loaded.' });
    } else {
      setImportFeedback({ type: 'error', text: res.error });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Live Stockfish Analysis card */}
      <div className="overflow-hidden rounded-[4px] bg-[#211f1c] ring-1 ring-white/6">
        <div className="flex items-center justify-between border-b border-white/6 px-3 py-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 text-[#8cc449]" />
            <span className="text-[12px] font-semibold text-[#e6e3dc]">
              Stockfish 18
            </span>
            {engineEnabled && analysis && analysis.depth > 0 && (
              <span className="font-mono-chess rounded bg-[#2c2a26] px-1.5 py-0.5 text-[10px] text-[#9b978e]">
                d{analysis.depth}
              </span>
            )}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={engineEnabled}
            onClick={onToggleEngine}
            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
              engineEnabled ? 'bg-[#629924]' : 'bg-[#3a3732]'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform ${
                engineEnabled ? 'translate-x-[18px]' : 'translate-x-[3px]'
              }`}
            />
          </button>
        </div>

        {engineEnabled ? (
          <div className="divide-y divide-white/5">
            {engineStatus === 'error' ? (
              <div className="px-3 py-3 text-[12px] text-[#e07070]">
                {engineError ?? 'Stockfish WASM failed to initialize.'}
              </div>
            ) : !analysis || analysis.lines.length === 0 ? (
              <div className="px-3 py-3 text-[12px] text-[#8a867e]">
                {engineStatus === 'loading'
                  ? 'Loading Stockfish WASM engine...'
                  : analysis && !analysis.isSearching
                  ? 'Game over — no legal continuations.'
                  : 'Evaluating position...'}
              </div>
            ) : (
              analysis.lines.slice(0, 3).map((line) => {
                const scoreText = formatEvalScore(line.scoreType, line.score);
                const whiteEdge = line.score >= 0;
                const formattedPv = formatPvLineWithNumbers(analysis.fen, line.pvSan);
                return (
                  <button
                    key={line.multipv}
                    type="button"
                    disabled={!line.bestMoveUci}
                    onClick={() => {
                      if (line.bestMoveUci) onPlayUciMove(line.bestMoveUci);
                    }}
                    title={
                      line.bestMoveUci
                        ? `Play ${line.pvSan[0] ?? line.bestMoveUci}`
                        : undefined
                    }
                    className="flex w-full items-start gap-2.5 px-3 py-2 text-left transition-colors hover:bg-white/[0.04] disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span
                      className={`font-mono-chess mt-0.5 inline-flex w-11 shrink-0 justify-center rounded px-1 py-0.5 text-[11px] font-bold ${
                        whiteEdge
                          ? 'bg-[#e6e3dc] text-[#1c1b19]'
                          : 'bg-[#34322e] text-[#e6e3dc] ring-1 ring-white/10'
                      }`}
                    >
                      {scoreText}
                    </span>
                    <span className="font-mono-chess line-clamp-2 text-[11.5px] leading-relaxed text-[#c6c3bb]">
                      {formattedPv || '—'}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        ) : (
          <div className="px-3 py-2.5 text-[12px] text-[#7c7972]">
            Engine evaluation paused. Toggle on for eval bar, best-move arrow, and top 3 lines.
          </div>
        )}
      </div>

      {/* Sandbox Tools: Undo / Reset / Load FEN or PGN */}
      <div className="overflow-hidden rounded-[4px] bg-[#211f1c] p-3 ring-1 ring-white/6">
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onTakeback}
            disabled={!canTakeback}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-1.5 text-[12px] font-medium text-[#d4d1c9] transition-colors hover:bg-[#373430] hover:text-white disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo Move
          </button>
          <button
            type="button"
            onClick={onResetBoard}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-1.5 text-[12px] font-medium text-[#d4d1c9] transition-colors hover:bg-[#373430] hover:text-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Board
          </button>
        </div>

        {/* FEN / PGN tabs */}
        <div className="mb-2 flex items-center gap-1 rounded-[4px] bg-[#181614] p-0.5">
          <button
            type="button"
            onClick={() => {
              setImportTab('fen');
              setImportFeedback(null);
            }}
            className={`flex-1 rounded-[3px] py-1 text-[11px] font-semibold transition-colors ${
              importTab === 'fen'
                ? 'bg-[#2c2a26] text-white'
                : 'text-[#8a867e] hover:text-[#c8c5be]'
            }`}
          >
            Set FEN
          </button>
          <button
            type="button"
            onClick={() => {
              setImportTab('pgn');
              setImportFeedback(null);
            }}
            className={`flex-1 rounded-[3px] py-1 text-[11px] font-semibold transition-colors ${
              importTab === 'pgn'
                ? 'bg-[#2c2a26] text-white'
                : 'text-[#8a867e] hover:text-[#c8c5be]'
            }`}
          >
            Import PGN
          </button>
        </div>

        {importTab === 'fen' ? (
          <form onSubmit={handleLoadFen} className="flex flex-col gap-2">
            <input
              type="text"
              value={fenInput}
              onChange={(e) => {
                setFenInput(e.target.value);
                setImportFeedback(null);
              }}
              placeholder="Paste FEN string..."
              aria-label="FEN position input"
              className="font-mono-chess w-full rounded-[4px] border border-white/10 bg-[#171613] px-2.5 py-1.5 text-[11px] text-[#dedbd4] placeholder:text-[#66635c] focus:border-[#629924] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-[4px] bg-[#302e2a] py-1.5 text-[12px] font-medium text-[#e6e3dc] transition-colors hover:bg-[#3d3a35]"
            >
              Load FEN
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoadPgn} className="flex flex-col gap-2">
            <textarea
              rows={3}
              value={pgnInput}
              onChange={(e) => {
                setPgnInput(e.target.value);
                setImportFeedback(null);
              }}
              placeholder="Paste PGN moves (e.g. 1. e4 e5 2. Nf3 Nc6)..."
              aria-label="PGN import input"
              className="font-mono-chess w-full resize-none rounded-[4px] border border-white/10 bg-[#171613] px-2.5 py-1.5 text-[11px] text-[#dedbd4] placeholder:text-[#66635c] focus:border-[#629924] focus:outline-none"
            />
            <button
              type="submit"
              className="w-full rounded-[4px] bg-[#302e2a] py-1.5 text-[12px] font-medium text-[#e6e3dc] transition-colors hover:bg-[#3d3a35]"
            >
              Load PGN
            </button>
          </form>
        )}

        {importFeedback && (
          <p
            className={`mt-2 text-[11px] ${
              importFeedback.type === 'ok' ? 'text-[#8cc449]' : 'text-[#e07070]'
            }`}
          >
            {importFeedback.text}
          </p>
        )}
      </div>
    </div>
  );
}
