import type { EngineAnalysis, PlayerColor } from '../types/chess';
import { evalToWhitePercent, formatEvalScore } from '../lib/chessHelpers';

interface EvalBarProps {
  analysis: EngineAnalysis | null;
  orientation: PlayerColor;
  isCheckmate?: boolean;
  turn?: PlayerColor;
}

export function EvalBar({ analysis, orientation, isCheckmate, turn }: EvalBarProps) {
  const topLine = analysis?.lines[0] ?? null;

  let whitePercent = 50;
  let scoreText = '0.0';
  let whiteWinning = true;

  if (isCheckmate && turn) {
    // Side to move is checkmated
    const whiteWon = turn === 'b';
    whitePercent = whiteWon ? 100 : 0;
    scoreText = whiteWon ? '1-0' : '0-1';
    whiteWinning = whiteWon;
  } else if (topLine) {
    whitePercent = evalToWhitePercent(topLine.scoreType, topLine.score);
    scoreText = formatEvalScore(topLine.scoreType, topLine.score);
    whiteWinning = topLine.score >= 0;
  }

  // If orientation is White, White is at the bottom (white fill grows up from bottom).
  // If orientation is Black, White is at the top (white fill grows down from top).
  const bottomWhite = orientation === 'w';
  const showLabelAtBottom = (bottomWhite && whiteWinning) || (!bottomWhite && !whiteWinning);

  return (
    <div
      className="relative flex h-full w-6 shrink-0 flex-col overflow-hidden rounded-[3px] bg-[#2a2825] ring-1 ring-white/10 sm:w-7"
      title={`Engine Evaluation: ${scoreText}`}
      aria-label={`Engine evaluation ${scoreText}`}
    >
      {/* White advantage fill */}
      <div
        className="absolute right-0 left-0 bg-[#e6e3dc] transition-[height] duration-300 ease-out"
        style={{
          height: `${whitePercent}%`,
          bottom: bottomWhite ? 0 : undefined,
          top: bottomWhite ? undefined : 0,
        }}
      />

      {/* Center equilibrium tick */}
      <div className="pointer-events-none absolute top-1/2 right-0 left-0 z-10 h-px bg-[#8c8880]/45" />

      {/* Score label positioned inside the winning side */}
      <span
        className={`font-mono-chess pointer-events-none absolute right-0 left-0 z-20 px-0.5 text-center text-[9px] leading-none font-bold tracking-tight sm:text-[10px] ${
          showLabelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${whiteWinning ? 'text-[#1c1b19]' : 'text-[#e8e5de]'}`}
      >
        {scoreText}
      </span>
    </div>
  );
}
