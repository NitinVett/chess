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
  // Pieces captured by this player are of the opponent's color
  const capturedColor: PlayerColor = color === 'w' ? 'b' : 'w';

  return (
    <div className="flex h-10 items-center justify-between gap-3 rounded-[4px] bg-[#211f1c] px-3 ring-1 ring-white/6">
      <div className="flex min-w-0 items-center gap-2.5">
        {/* Piece color badge with subtle active turn ring */}
        <span
          className={`relative flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] border ${
            color === 'w'
              ? 'border-[#8e8b84] bg-[#ece9e1]'
              : 'border-[#504d47] bg-[#22201d]'
          } ${isActiveTurn ? 'ring-2 ring-[#7ab335]/80 ring-offset-1 ring-offset-[#211f1c]' : ''}`}
        />
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[13px] font-semibold text-[#e6e3dc]">
            {name}
          </span>
          {subtitle && (
            <span className="shrink-0 text-[11px] font-medium text-[#8a867e]">
              {subtitle}
            </span>
          )}
          {isThinking && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#8cc449]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#8cc449]" />
              {thinkingLabel || 'thinking'}
            </span>
          )}
        </div>
      </div>

      {/* Captured material strip */}
      <div className="flex shrink-0 items-center gap-1.5">
        {capturedPieces.length > 0 && (
          <div className="flex items-center -space-x-1.5">
            {capturedPieces.map((piece, idx) => (
              <span key={`${piece}-${idx}`} className="inline-block h-[18px] w-[18px]">
                <ChessPieceSvg type={piece} color={capturedColor} />
              </span>
            ))}
          </div>
        )}
        {materialAdvantage > 0 && (
          <span className="font-mono-chess rounded bg-[#2d2b27] px-1.5 py-0.5 text-[11px] font-semibold text-[#b8b4ab]">
            +{materialAdvantage}
          </span>
        )}
      </div>
    </div>
  );
}
