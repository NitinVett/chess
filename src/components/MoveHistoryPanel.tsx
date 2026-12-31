import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronFirst,
  ChevronLast,
  ChevronLeft,
  ChevronRight,
  Copy,
} from 'lucide-react';
import { getStartingMoveNumber } from '../lib/chessHelpers';
import type { GameMode, MoveRecord } from '../types/chess';

interface MoveHistoryPanelProps {
  mode: GameMode;
  initialFen: string;
  currentFen: string;
  currentPgn: string;
  records: MoveRecord[];
  viewPly: number;
  isViewingHistory: boolean;
  onGoToPly: (ply: number) => void;
  onStepBack: () => void;
  onStepForward: () => void;
  onJumpToStart: () => void;
  onJumpToLatest: () => void;
}

interface MoveRow {
  moveNumber: number;
  white: MoveRecord | null;
  black: MoveRecord | null;
}

export function MoveHistoryPanel({
  mode,
  initialFen,
  currentFen,
  currentPgn,
  records,
  viewPly,
  isViewingHistory,
  onGoToPly,
  onStepBack,
  onStepForward,
  onJumpToStart,
  onJumpToLatest,
}: MoveHistoryPanelProps) {
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);
  const [copiedField, setCopiedField] = useState<'fen' | 'pgn' | null>(null);

  const rows = useMemo<MoveRow[]>(() => {
    const start = getStartingMoveNumber(initialFen);
    const result: MoveRow[] = [];
    let currentRow: MoveRow | null = null;
    let moveNum = start.moveNumber;

    for (const rec of records) {
      if (rec.color === 'w') {
        currentRow = { moveNumber: moveNum, white: rec, black: null };
        result.push(currentRow);
      } else {
        if (!currentRow || currentRow.black !== null) {
          currentRow = { moveNumber: moveNum, white: null, black: rec };
          result.push(currentRow);
        } else {
          currentRow.black = rec;
        }
        moveNum += 1;
      }
    }
    return result;
  }, [initialFen, records]);

  // Keep active ply scrolled into view
  useEffect(() => {
    activeMoveRef.current?.scrollIntoView({ block: 'nearest' });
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

  return (
    <div className="flex flex-col overflow-hidden rounded-[4px] bg-[#211f1c] ring-1 ring-white/6">
      {/* Header + transport controls */}
      <div className="flex items-center justify-between border-b border-white/6 px-3 py-2">
        <span className="text-[11px] font-semibold tracking-wider text-[#8e8a82] uppercase">
          Moves
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onJumpToStart}
            disabled={viewPly === 0}
            title="First move (Home)"
            aria-label="Jump to start"
            className="rounded p-1 text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronFirst className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onStepBack}
            disabled={viewPly === 0}
            title="Previous move (Left Arrow)"
            aria-label="Previous move"
            className="rounded p-1 text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onStepForward}
            disabled={viewPly >= records.length}
            title="Next move (Right Arrow)"
            aria-label="Next move"
            className="rounded p-1 text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onJumpToLatest}
            disabled={viewPly >= records.length}
            title="Latest move (End)"
            aria-label="Jump to latest move"
            className="rounded p-1 text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white disabled:opacity-30 disabled:hover:bg-transparent"
          >
            <ChevronLast className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* History banner when viewing an earlier ply */}
      {isViewingHistory && (
        <div className="flex items-center justify-between gap-2 border-b border-white/6 bg-[#2c2820] px-3 py-1.5 text-[11px]">
          <span className="text-[#d4b86a]">
            {mode === 'analysis'
              ? `Move ${viewPly}/${records.length} — play here to branch`
              : `Viewing move ${viewPly}/${records.length} (read-only)`}
          </span>
          <button
            type="button"
            onClick={onJumpToLatest}
            className="shrink-0 rounded bg-[#629924]/25 px-2 py-0.5 font-medium text-[#a3d468] transition-colors hover:bg-[#629924]/40"
          >
            Latest
          </button>
        </div>
      )}

      {/* Move list table */}
      <div className="chess-scroll h-[196px] overflow-y-auto px-1.5 py-1 sm:h-[224px]">
        {rows.length === 0 ? (
          <div className="flex h-full items-center justify-center text-[12px] text-[#6d6a63]">
            No moves played yet
          </div>
        ) : (
          <div className="flex flex-col text-[13px]">
            {rows.map((row) => (
              <div
                key={`${row.moveNumber}-${row.white?.ply ?? 'none'}-${row.black?.ply ?? 'none'}`}
                className="grid grid-cols-[36px_1fr_1fr] items-center rounded-[3px] odd:bg-white/[0.015]"
              >
                <span className="font-mono-chess py-1 pl-2 text-[11px] text-[#6d6a63] select-none">
                  {row.moveNumber}.
                </span>

                {row.white ? (
                  <button
                    ref={viewPly === row.white.ply ? activeMoveRef : null}
                    type="button"
                    onClick={() => onGoToPly(row.white!.ply)}
                    className={`font-mono-chess rounded-[3px] px-2 py-1 text-left transition-colors ${
                      viewPly === row.white.ply
                        ? 'bg-[#629924]/30 font-semibold text-[#e9f5d8]'
                        : 'text-[#d4d1c9] hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {row.white.san}
                  </button>
                ) : (
                  <span className="px-2 py-1 text-[#5c5953]">...</span>
                )}

                {row.black ? (
                  <button
                    ref={viewPly === row.black.ply ? activeMoveRef : null}
                    type="button"
                    onClick={() => onGoToPly(row.black!.ply)}
                    className={`font-mono-chess rounded-[3px] px-2 py-1 text-left transition-colors ${
                      viewPly === row.black.ply
                        ? 'bg-[#629924]/30 font-semibold text-[#e9f5d8]'
                        : 'text-[#d4d1c9] hover:bg-white/6 hover:text-white'
                    }`}
                  >
                    {row.black.san}
                  </button>
                ) : (
                  <span />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer: Copy FEN / Copy PGN */}
      <div className="flex items-center justify-between gap-2 border-t border-white/6 bg-[#1c1a17] px-2.5 py-1.5">
        <span className="font-mono-chess truncate text-[10px] text-[#6e6b64]" title={currentFen}>
          {records.length} {records.length === 1 ? 'ply' : 'plies'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void handleCopy('fen')}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white"
          >
            {copiedField === 'fen' ? (
              <Check className="h-3 w-3 text-[#8cc449]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedField === 'fen' ? 'Copied FEN' : 'Copy FEN'}
          </button>
          <button
            type="button"
            onClick={() => void handleCopy('pgn')}
            className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-[#a8a49c] transition-colors hover:bg-white/8 hover:text-white"
          >
            {copiedField === 'pgn' ? (
              <Check className="h-3 w-3 text-[#8cc449]" />
            ) : (
              <Copy className="h-3 w-3" />
            )}
            {copiedField === 'pgn' ? 'Copied PGN' : 'Copy PGN'}
          </button>
        </div>
      </div>
    </div>
  );
}
