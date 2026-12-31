import { useMemo, useState } from 'react';
import { ArrowUpDown, KeyRound, Plus, Volume2, VolumeX } from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { CoachChatPanel } from './components/CoachChatPanel';
import { EvalBar } from './components/EvalBar';
import { HarnessAuthModal } from './components/HarnessAuthModal';
import { InlineMatchDeck } from './components/InlineMatchDeck';
import { NewMatchModal } from './components/NewMatchModal';
import { PlayerBar } from './components/PlayerBar';
import { useChessGame } from './hooks/useChessGame';
import { useHarnesses } from './hooks/useHarnesses';
import { formatEvalScore, getDifficultyConfig, parseUciMove } from './lib/chessHelpers';
import { formatHarnessModelLabel, getHarnessLabel } from './lib/harnessClient';
import type { PlayerColor } from './types/chess';

export default function App() {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [newMatchOpen, setNewMatchOpen] = useState(false);
  const harnessState = useHarnesses();
  const game = useChessGame(harnessState.harnesses);
  const { state, viewedChess, liveOutcome, material } = game;

  const topColor: PlayerColor = state.orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = state.orientation;

  const diffConfig = getDifficultyConfig(state.difficulty);

  const opponentSummary = useMemo(() => {
    if (state.opponentKind === 'harness') {
      const modelLabel = formatHarnessModelLabel(
        harnessState.harnesses,
        state.harnessId,
        state.harnessModel
      );
      const effortLabel =
        state.harnessEffort === 'high'
          ? 'Deep'
          : state.harnessEffort === 'medium'
            ? 'Balanced'
            : 'Fast';
      return {
        name: modelLabel,
        subtitle: `${getHarnessLabel(state.harnessId)} · ${effortLabel}`,
      };
    }
    return {
      name: `Stockfish ${diffConfig.label}`,
      subtitle: diffConfig.eloLabel,
    };
  }, [
    state.opponentKind,
    harnessState.harnesses,
    state.harnessId,
    state.harnessModel,
    state.harnessEffort,
    diffConfig,
  ]);

  const playerMeta = (color: PlayerColor) => {
    const isHuman = color === state.playerColor;
    if (isHuman) {
      return {
        name: 'You',
        subtitle: color === 'w' ? 'White' : 'Black',
        isThinking: false,
        thinkingLabel: undefined,
      };
    }
    return {
      name: opponentSummary.name,
      subtitle: opponentSummary.subtitle,
      isThinking: game.aiThinking,
      thinkingLabel:
        state.opponentKind === 'harness' && game.aiThinkingElapsedSec > 0
          ? `Thinking ${game.aiThinkingElapsedSec}s`
          : 'Thinking',
    };
  };

  const topMeta = playerMeta(topColor);
  const bottomMeta = playerMeta(bottomColor);

  const viewedTurn = viewedChess.turn();
  const isLivePlaying = liveOutcome.status === 'playing' && !game.isViewingHistory;

  // Best-move arrow from Stockfish #1 PV whenever inline Stockfish engine is enabled
  const bestMoveArrow = useMemo(() => {
    if (!state.analysisEngineEnabled) return null;
    const uci = game.analysis?.lines[0]?.bestMoveUci;
    if (!uci) return null;
    const parsed = parseUciMove(uci);
    if (!parsed) return null;
    return { from: parsed.from, to: parsed.to };
  }, [state.analysisEngineEnabled, game.analysis]);

  const topEvalBadge = useMemo(() => {
    const topLine = game.analysis?.lines[0];
    if (!topLine) return null;
    return formatEvalScore(topLine.scoreType, topLine.score);
  }, [game.analysis]);

  const moveNumberDisplay = Math.floor(game.viewPly / 2) + 1;

  return (
    <div className="salon-canvas flex min-h-screen flex-col text-[#f4ede2]">
      {/* Clean Tabless Salon Header */}
      <header className="sticky top-0 z-30 border-b border-[#e8d5b5]/10 bg-[#110f0d]/90 backdrop-blur-md">
        <div className="mx-auto flex h-15 max-w-[1320px] items-center justify-between gap-3 px-4 sm:px-6">
          {/* Brand + Live Move Status */}
          <div className="flex min-w-0 items-baseline gap-3">
            <h1 className="font-serif-salon truncate text-[21px] leading-none font-semibold tracking-[0.05em] text-[#f4ede2] sm:text-[23px]">
              CHESS AGENT ARENA
            </h1>
            <span className="hidden rounded-full border border-[#e8d5b5]/12 bg-[#191613] px-2.5 py-0.5 text-[11px] font-medium text-[#b2a695] sm:inline-flex">
              {game.records.length === 0
                ? 'New Match'
                : liveOutcome.status === 'over'
                  ? `Finished · ${liveOutcome.result}`
                  : `Move ${moveNumberDisplay}`}
            </span>
          </div>

          {/* Right Controls: Inline Engine Toggle, New Match, Harnesses, Flip, Mute */}
          <div className="flex items-center gap-2">
            {game.engineStatus === 'loading' && (
              <span
                className="hidden items-center gap-1.5 rounded-full border border-[#e8d5b5]/10 bg-[#191613] px-2.5 py-1 text-[11px] text-[#b2a695] md:inline-flex"
                title="Loading Stockfish 18 WebAssembly engine"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#d4a959]" />
                Loading engine
              </span>
            )}

            {/* Inline Stockfish Analysis Toggle (no separate Analysis tab) */}
            <button
              type="button"
              role="switch"
              aria-checked={state.analysisEngineEnabled}
              onClick={game.toggleAnalysisEngine}
              title="Toggle inline Stockfish 18 evaluation bar, best-move arrow, and top lines"
              className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                state.analysisEngineEnabled
                  ? 'border-[#d4a959]/45 bg-[#d4a959]/14 text-[#f6dfb1]'
                  : 'border-[#e8d5b5]/12 bg-[#191613] text-[#a99e8e] hover:border-[#d4a959]/35 hover:text-[#f4ede2]'
              }`}
            >
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                  state.analysisEngineEnabled ? 'bg-[#d4a959]' : 'bg-[#2f2822]'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                    state.analysisEngineEnabled ? 'translate-x-[14px]' : 'translate-x-[2px]'
                  }`}
                />
              </span>
              <span className="hidden sm:inline">Stockfish</span>
              {state.analysisEngineEnabled && topEvalBadge && (
                <span className="font-mono-chess text-[11.5px] font-bold text-[#e9c57e]">
                  {topEvalBadge}
                </span>
              )}
            </button>

            {/* New Match Trigger */}
            <button
              type="button"
              onClick={() => setNewMatchOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#d4a959]/45 bg-[#d4a959]/15 px-3 py-1.5 text-[12px] font-semibold text-[#f5da9f] transition-colors hover:bg-[#d4a959]/24"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>New Match</span>
            </button>

            {/* Harness Sign-In Trigger */}
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              title="Manage Antigravity, Codex, and Claude Code sign-ins"
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                harnessState.connectedCount > 0
                  ? 'border-[#86b96d]/35 bg-[#1b2218] text-[#cde5be] hover:border-[#86b96d]/55'
                  : 'border-[#e8d5b5]/12 bg-[#191613] text-[#b2a695] hover:border-[#d4a959]/35 hover:text-[#f4ede2]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  harnessState.connectedCount > 0 ? 'bg-[#86b96d]' : 'bg-[#d4a959]'
                }`}
              />
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden md:inline">
                {harnessState.connectedCount > 0
                  ? `${harnessState.connectedCount}/3 Harnesses`
                  : 'Harnesses'}
              </span>
            </button>

            <button
              type="button"
              onClick={game.flipBoard}
              title="Flip board"
              aria-label="Flip board"
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#e8d5b5]/12 bg-[#191613] text-[#b2a695] transition-colors hover:border-[#d4a959]/35 hover:text-[#f4ede2]"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={game.toggleMute}
              title={state.muted ? 'Unmute sounds' : 'Mute sounds'}
              aria-label={state.muted ? 'Unmute sounds' : 'Mute sounds'}
              className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#e8d5b5]/12 bg-[#191613] text-[#b2a695] transition-colors hover:border-[#d4a959]/35 hover:text-[#f4ede2]"
            >
              {state.muted ? (
                <VolumeX className="h-3.5 w-3.5 text-[#7c7162]" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Studio Workspace */}
      <main className="mx-auto grid w-full max-w-[1320px] flex-1 grid-cols-1 items-stretch gap-5 px-4 py-5 sm:px-6 lg:grid-cols-[minmax(0,636px)_minmax(360px,1fr)] lg:gap-7 lg:py-6">
        {/* Left Column: Board Stage + Inline Move Ribbon & Stockfish Lines */}
        <section className="mx-auto flex w-full max-w-[636px] flex-col gap-3">
          <div className="flex items-stretch gap-2.5">
            {state.analysisEngineEnabled && (
              <div className="py-[52px]">
                <EvalBar
                  analysis={game.analysis}
                  orientation={state.orientation}
                  isCheckmate={viewedChess.isCheckmate()}
                  turn={viewedTurn}
                />
              </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <PlayerBar
                name={topMeta.name}
                subtitle={topMeta.subtitle}
                color={topColor}
                isActiveTurn={isLivePlaying && viewedTurn === topColor}
                isThinking={topMeta.isThinking}
                thinkingLabel={topMeta.thinkingLabel}
                capturedPieces={
                  topColor === 'w' ? material.capturedByWhite : material.capturedByBlack
                }
                materialAdvantage={
                  topColor === 'w' ? material.whiteAdvantage : material.blackAdvantage
                }
              />

              <ChessBoard
                chess={viewedChess}
                orientation={state.orientation}
                canInteract={game.canInteract}
                lastMove={game.lastMove}
                checkSquare={game.checkSquare}
                bestMoveArrow={bestMoveArrow}
                onMove={game.makeMove}
              />

              <PlayerBar
                name={bottomMeta.name}
                subtitle={bottomMeta.subtitle}
                color={bottomColor}
                isActiveTurn={isLivePlaying && viewedTurn === bottomColor}
                isThinking={bottomMeta.isThinking}
                thinkingLabel={bottomMeta.thinkingLabel}
                capturedPieces={
                  bottomColor === 'w' ? material.capturedByWhite : material.capturedByBlack
                }
                materialAdvantage={
                  bottomColor === 'w' ? material.whiteAdvantage : material.blackAdvantage
                }
              />
            </div>
          </div>

          <InlineMatchDeck
            initialFen={state.initialFen}
            currentFen={viewedChess.fen()}
            currentPgn={game.currentPgn}
            records={game.records}
            viewPly={game.viewPly}
            isViewingHistory={game.isViewingHistory}
            outcome={liveOutcome}
            difficulty={state.difficulty}
            sideChoice={state.sideChoice}
            playerColor={state.playerColor}
            canTakeback={game.canTakeback}
            canPlayEngineMove={game.canInteract}
            engineEnabled={state.analysisEngineEnabled}
            engineStatus={game.engineStatus}
            engineError={game.engineError}
            analysis={game.analysis}
            onGoToPly={game.goToPly}
            onStepBack={game.stepBack}
            onStepForward={game.stepForward}
            onJumpToStart={game.jumpToStart}
            onJumpToLatest={game.jumpToLatest}
            onTakeback={game.takeback}
            onResign={game.resign}
            onPlayUciMove={game.playUciMove}
            onStartNewGame={game.startNewAiGame}
            onLoadFen={game.loadFen}
            onLoadPgn={game.loadPgn}
          />
        </section>

        {/* Right Column: Prominent Full-Height AI Coach & Match Chat */}
        <div className="mx-auto w-full max-w-[636px] lg:max-w-none">
          <CoachChatPanel
            opponentName={opponentSummary.name}
            opponentSubtitle={opponentSummary.subtitle}
            opponentKind={state.opponentKind}
            messages={game.chatMessages}
            aiThinking={game.aiThinking}
            aiThinkingElapsedSec={game.aiThinkingElapsedSec}
            aiError={game.aiError}
            canPlaySuggestedMove={game.canInteract}
            engineEnabled={state.analysisEngineEnabled}
            onSendPrompt={game.sendCoachPrompt}
            onGoToPly={game.goToPly}
            onPlayUciMove={game.playUciMove}
            onRetryAiMove={game.retryAiMove}
            onOpenHarnessModal={() => setAuthModalOpen(true)}
          />
        </div>
      </main>

      <NewMatchModal
        open={newMatchOpen}
        difficulty={state.difficulty}
        sideChoice={state.sideChoice}
        opponentKind={state.opponentKind}
        harnessId={state.harnessId}
        harnessModel={state.harnessModel}
        harnessEffort={state.harnessEffort}
        harnesses={harnessState.harnesses}
        onClose={() => setNewMatchOpen(false)}
        onSelectDifficulty={game.setDifficulty}
        onSelectSideChoice={game.setSideChoice}
        onSelectOpponentKind={game.setOpponentKind}
        onSelectHarness={game.setHarnessConfig}
        onSelectHarnessModel={game.setHarnessModel}
        onSelectHarnessEffort={game.setHarnessEffort}
        onOpenHarnessModal={() => setAuthModalOpen(true)}
        onStartQuickLogin={(id) => void harnessState.startLogin(id)}
        onStartNewGame={game.startNewAiGame}
      />

      <HarnessAuthModal
        open={authModalOpen}
        harnesses={harnessState.harnesses}
        loading={harnessState.loading}
        refreshing={harnessState.refreshing}
        bridgeError={harnessState.bridgeError}
        loginSessions={harnessState.loginSessions}
        busyHarness={harnessState.busyHarness}
        activeHarnessId={state.harnessId}
        onClose={() => setAuthModalOpen(false)}
        onRefresh={() => void harnessState.refresh(true)}
        onStartLogin={(id, method) => void harnessState.startLogin(id, method)}
        onCancelLogin={(id) => void harnessState.cancelLogin(id)}
        onLogout={(id) => void harnessState.logout(id)}
        onSelectForPlay={(id, modelId) => {
          game.setHarnessConfig(id, modelId);
        }}
      />
    </div>
  );
}
