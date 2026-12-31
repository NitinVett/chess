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
    const whiteWon = turn === 'b';
    whitePercent = whiteWon ? 100 : 0;
    scoreText = whiteWon ? '1-0' : '0-1';
    whiteWinning = whiteWon;
  } else if (topLine) {
    whitePercent = evalToWhitePercent(topLine.scoreType, topLine.score);
    scoreText = formatEvalScore(topLine.scoreType, topLine.score);
    whiteWinning = topLine.score >= 0;
  }

  const bottomWhite = orientation === 'w';
  const showLabelAtBottom = (bottomWhite && whiteWinning) || (!bottomWhite && !whiteWinning);

  return (
    <div
      className="relative flex h-full w-5 shrink-0 flex-col overflow-hidden rounded-[6px] border border-[#d4a959]/35 bg-[#241f1a] sm:w-6"
      title={`Stockfish 18 Evaluation: ${scoreText}`}
      aria-label={`Engine evaluation ${scoreText}`}
    >
      {/* Warm ivory White advantage fill */}
      <div
        className="absolute right-0 left-0 bg-gradient-to-b from-[#f3eadc] to-[#d9cbb5] transition-[height] duration-300 ease-out"
        style={{
          height: `${whitePercent}%`,
          bottom: bottomWhite ? 0 : undefined,
          top: bottomWhite ? undefined : 0,
        }}
      />

      {/* Brass equilibrium tick */}
      <div className="pointer-events-none absolute top-1/2 right-0 left-0 z-10 h-px bg-[#d4a959]/55" />

      {/* Score label positioned inside the winning side */}
      <span
        className={`font-mono-chess pointer-events-none absolute right-0 left-0 z-20 px-0.5 text-center text-[8.5px] leading-none font-bold tracking-tight sm:text-[9.5px] ${
          showLabelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${whiteWinning ? 'text-[#191511]' : 'text-[#f3eadc]'}`}
      >
        {scoreText}
      </span>
    </div>
  );
}
