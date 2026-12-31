import type { PieceSymbol } from 'chess.js';
import type { PlayerColor } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

interface PlayerBarProps {
  name: string;
  subtitle?: string;
  color: PlayerColor;
  isActiveTurn: boolean;
  isThinking?: boolean;
  thinkingLabel?: string;
  capturedPieces: PieceSymbol[];
  materialAdvantage: number;
}

export function PlayerBar({
  name,
  subtitle,
  color,
  isActiveTurn,
  isThinking = false,
  thinkingLabel,
  capturedPieces,
  materialAdvantage,
}: PlayerBarProps) {
  const capturedColor: PlayerColor = color === 'w' ? 'b' : 'w';

  return (
    <div
      className={`flex h-11 items-center justify-between gap-3 rounded-[8px] border border-[#e8d5b5]/11 border-l-[3px] px-3.5 transition-colors ${
        isActiveTurn
          ? 'border-l-[#d4a959] bg-gradient-to-r from-[#d4a959]/12 via-[#191613] to-[#191613]'
          : 'border-l-transparent bg-[#191613]'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${
            color === 'w'
              ? 'border-[#b8aa96] bg-[#f4ede2]'
              : 'border-[#5a4e41] bg-[#221d18]'
          }`}
        />
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-serif-salon truncate text-[18px] leading-none font-semibold text-[#f4ede2]">
            {name}
          </span>
          {subtitle && (
            <span className="shrink-0 text-[10.5px] font-medium tracking-wider text-[#8e8170] uppercase">
              {subtitle}
            </span>
          )}
        </div>
      </div>

      {/* Right side: Turn / Thinking badge + Captured material */}
      <div className="flex shrink-0 items-center gap-2">
        {capturedPieces.length > 0 && (
          <div className="flex items-center -space-x-1.5">
            {capturedPieces.map((piece, idx) => (
              <span key={`${piece}-${idx}`} className="inline-block h-[17px] w-[17px]">
                <ChessPieceSvg type={piece} color={capturedColor} />
              </span>
            ))}
          </div>
        )}
        {materialAdvantage > 0 && (
          <span className="font-mono-chess rounded bg-[#26201a] px-1.5 py-0.5 text-[10.5px] font-semibold text-[#d4a959] ring-1 ring-[#d4a959]/25">
            +{materialAdvantage}
          </span>
        )}
        {isThinking ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4a959]/40 bg-[#d4a959]/14 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#f6dfb1]">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#d4a959]" />
            {thinkingLabel || 'Thinking'}
          </span>
        ) : (
          isActiveTurn && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d4a959]/35 bg-[#d4a959]/12 px-2.5 py-0.5 text-[10.5px] font-semibold text-[#e9c57e]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d4a959]" />
              To Move
            </span>
          )
        )}
      </div>
    </div>
  );
}
