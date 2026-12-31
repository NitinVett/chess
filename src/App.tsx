import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bot,
  KeyRound,
  Microscope,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnalysisPanel } from './components/AnalysisPanel';
import { ChessBoard } from './components/ChessBoard';
import { EvalBar } from './components/EvalBar';
import { GameControlsPanel } from './components/GameControlsPanel';
import { HarnessAuthModal } from './components/HarnessAuthModal';
import { MoveHistoryPanel } from './components/MoveHistoryPanel';
import { PlayerBar } from './components/PlayerBar';
import { useChessGame } from './hooks/useChessGame';
import { useHarnesses } from './hooks/useHarnesses';
import { getDifficultyConfig, parseUciMove } from './lib/chessHelpers';
import { formatHarnessModelLabel, getHarnessLabel } from './lib/harnessClient';
import type { GameMode, PlayerColor } from './types/chess';

const MODE_TABS: Array<{ id: GameMode; label: string; icon: typeof Bot }> = [
  { id: 'ai', label: 'Play vs AI', icon: Bot },
  { id: 'local', label: 'Pass & Play', icon: Users },
  { id: 'analysis', label: 'Analysis', icon: Microscope },
];

export default function App() {
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const harnessState = useHarnesses();
  const game = useChessGame(harnessState.harnesses);
  const { state, viewedChess, liveOutcome, material } = game;

  const topColor: PlayerColor = state.orientation === 'w' ? 'b' : 'w';
  const bottomColor: PlayerColor = state.orientation;

  const diffConfig = getDifficultyConfig(state.difficulty);

  const playerMeta = (color: PlayerColor) => {
    if (state.mode === 'ai') {
      const isHuman = color === state.playerColor;
      if (isHuman) {
        return {
          name: 'You',
          subtitle: color === 'w' ? 'White' : 'Black',
          isThinking: false,
          thinkingLabel: undefined,
        };
      }
      if (state.opponentKind === 'harness') {
        const modelLabel = formatHarnessModelLabel(
          harnessState.harnesses,
          state.harnessId,
          state.harnessModel
        );
        return {
          name: modelLabel,
          subtitle: getHarnessLabel(state.harnessId),
          isThinking: game.aiThinking,
          thinkingLabel:
            game.aiThinkingElapsedSec > 0
              ? `thinking ${game.aiThinkingElapsedSec}s`
              : 'thinking',
        };
      }
      return {
        name: `Stockfish ${diffConfig.label}`,
        subtitle: diffConfig.eloLabel,
        isThinking: game.aiThinking,
        thinkingLabel: undefined,
      };
    }
    if (state.mode === 'local') {
      return {
        name: color === 'w' ? 'White' : 'Black',
        subtitle: 'Local',
        isThinking: false,
        thinkingLabel: undefined,
      };
    }
    return {
      name: color === 'w' ? 'White' : 'Black',
      subtitle: 'Analysis',
      isThinking: false,
      thinkingLabel: undefined,
    };
  };

  const topMeta = playerMeta(topColor);
  const bottomMeta = playerMeta(bottomColor);

  const viewedTurn = viewedChess.turn();
  const isLivePlaying =
    state.mode === 'analysis' ? !viewedChess.isGameOver() : liveOutcome.status === 'playing';

  // Best-move arrow from Stockfish #1 PV in Analysis mode
  const bestMoveArrow = useMemo(() => {
    if (state.mode !== 'analysis' || !state.analysisEngineEnabled) return null;
    const uci = game.analysis?.lines[0]?.bestMoveUci;
    if (!uci) return null;
    const parsed = parseUciMove(uci);
    if (!parsed) return null;
    return { from: parsed.from, to: parsed.to };
  }, [state.mode, state.analysisEngineEnabled, game.analysis]);

  const showEvalBar = state.mode === 'analysis' && state.analysisEngineEnabled;

  return (
    <div className="flex min-h-screen flex-col bg-[#161512] text-[#c8c5be]">
      {/* Minimal Lichess-inspired top navigation bar */}
      <header className="sticky top-0 z-30 border-b border-white/6 bg-[#1b1a17]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-12 max-w-[1160px] items-center justify-between gap-3 px-3 sm:px-5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#2a2824] ring-1 ring-white/10">
              <svg viewBox="0 0 24 24" className="h-4 w-4 text-[#d8d4ca]" fill="currentColor">
                <path d="M19 22H5v-2h14v2M17.16 8.26A8.94 8.94 0 0 1 18 12v6H6v-2.67c0-1.65 1.07-3.11 2.64-3.6L11 11l-1.5-2L8 10l-1.5-1.5 2-3.5L10 4V2l2.5 1.5L14 2l1 2.5c1.14.95 1.78 2.34 2.16 3.76Z" />
              </svg>
            </div>
            <span className="hidden text-[14px] font-semibold tracking-tight text-[#ece9e1] sm:inline">
              Nocturne Chess
            </span>
          </div>

          {/* Mode switcher */}
          <nav
            aria-label="Game modes"
            className="flex items-center rounded-[5px] bg-[#141310] p-0.5 ring-1 ring-white/6"
          >
            {MODE_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = state.mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => game.setMode(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[12px] font-medium transition-colors sm:px-3 ${
                    active
                      ? 'bg-[#2c2a26] text-white shadow-sm'
                      : 'text-[#8e8a82] hover:text-[#d8d5cd]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Utility controls */}
          <div className="flex items-center gap-1.5">
            {game.engineStatus === 'loading' && (
              <span
                className="mr-1 hidden items-center gap-1.5 rounded bg-[#262421] px-2 py-1 text-[11px] text-[#a5a198] md:inline-flex"
                title="Loading Stockfish 18 WebAssembly engine"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#d4b86a]" />
                Engine loading
              </span>
            )}

            {/* Harness Sign-In Trigger */}
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              title="Sign in with Antigravity, Codex, or Claude Code"
              className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11.5px] font-medium transition-colors ring-1 ${
                harnessState.connectedCount > 0
                  ? 'bg-[#23261e] text-[#d6e8c2] ring-[#629924]/40 hover:bg-[#2a2f23]'
                  : 'bg-[#262421] text-[#d8d5cd] ring-white/8 hover:bg-[#312f2b] hover:text-white'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  harnessState.connectedCount > 0 ? 'bg-[#8cc449]' : 'bg-[#d4a64a]'
                }`}
              />
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {harnessState.connectedCount > 0
                  ? `${harnessState.connectedCount}/3 Harnesses`
                  : 'Sign In'}
              </span>
            </button>

            <button
              type="button"
              onClick={game.flipBoard}
              title="Flip board"
              aria-label="Flip board"
              className="rounded-[4px] p-1.5 text-[#a5a198] transition-colors hover:bg-white/8 hover:text-white"
            >
              <ArrowUpDown className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={game.toggleMute}
              title={state.muted ? 'Unmute sounds' : 'Mute sounds'}
              aria-label={state.muted ? 'Unmute sounds' : 'Mute sounds'}
              className="rounded-[4px] p-1.5 text-[#a5a198] transition-colors hover:bg-white/8 hover:text-white"
            >
              {state.muted ? (
                <VolumeX className="h-4 w-4 text-[#8a867e]" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main workspace */}
      <main className="mx-auto flex w-full max-w-[1160px] flex-1 flex-col items-center justify-center gap-5 px-3 py-4 sm:px-5 lg:flex-row lg:items-start lg:py-6">
        {/* Left/Center: Eval Bar + Board Stage */}
        <section className="flex w-full max-w-[660px] items-stretch justify-center gap-2.5 lg:w-auto lg:max-w-none">
          {showEvalBar && (
            <div className="py-[48px]">
              <EvalBar
                analysis={game.analysis}
                orientation={state.orientation}
                isCheckmate={viewedChess.isCheckmate()}
                turn={viewedTurn}
              />
            </div>
          )}

          <div className="flex w-full max-w-[min(92vw,calc(100vh-175px),620px)] flex-col gap-2 sm:w-[min(86vw,calc(100vh-175px),620px)]">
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
        </section>

        {/* Right Sidebar: Engine / Move History / Game Controls */}
        <aside className="flex w-full max-w-[620px] flex-col gap-3 lg:w-[350px] lg:max-w-[350px] xl:w-[376px] xl:max-w-[376px]">
          {state.mode === 'analysis' ? (
            <>
              <AnalysisPanel
                currentFen={viewedChess.fen()}
                analysis={game.analysis}
                engineEnabled={state.analysisEngineEnabled}
                engineStatus={game.engineStatus}
                engineError={game.engineError}
                canTakeback={game.canTakeback}
                onToggleEngine={game.toggleAnalysisEngine}
                onPlayUciMove={game.playUciMove}
                onLoadFen={game.loadFen}
                onLoadPgn={game.loadPgn}
                onResetBoard={game.resetAnalysisBoard}
                onTakeback={game.takeback}
              />
              <MoveHistoryPanel
                mode={state.mode}
                initialFen={state.initialFen}
                currentFen={viewedChess.fen()}
                currentPgn={game.currentPgn}
                records={game.records}
                viewPly={game.viewPly}
                isViewingHistory={game.isViewingHistory}
                onGoToPly={game.goToPly}
                onStepBack={game.stepBack}
                onStepForward={game.stepForward}
                onJumpToStart={game.jumpToStart}
                onJumpToLatest={game.jumpToLatest}
              />
            </>
          ) : (
            <>
              <MoveHistoryPanel
                mode={state.mode}
                initialFen={state.initialFen}
                currentFen={viewedChess.fen()}
                currentPgn={game.currentPgn}
                records={game.records}
                viewPly={game.viewPly}
                isViewingHistory={game.isViewingHistory}
                onGoToPly={game.goToPly}
                onStepBack={game.stepBack}
                onStepForward={game.stepForward}
                onJumpToStart={game.jumpToStart}
                onJumpToLatest={game.jumpToLatest}
              />
              <GameControlsPanel
                mode={state.mode}
                outcome={liveOutcome}
                difficulty={state.difficulty}
                sideChoice={state.sideChoice}
                playerColor={state.playerColor}
                opponentKind={state.opponentKind}
                harnessId={state.harnessId}
                harnessModel={state.harnessModel}
                harnessEffort={state.harnessEffort}
                harnesses={harnessState.harnesses}
                aiError={game.aiError}
                aiLastThought={game.aiLastThought}
                canTakeback={game.canTakeback}
                onTakeback={game.takeback}
                onResign={game.resign}
                onAgreeDraw={game.agreeDraw}
                onFlipBoard={game.flipBoard}
                onSendToAnalysis={game.sendToAnalysis}
                onSelectDifficulty={game.setDifficulty}
                onSelectSideChoice={game.setSideChoice}
                onSelectOpponentKind={game.setOpponentKind}
                onSelectHarness={game.setHarnessConfig}
                onSelectHarnessModel={game.setHarnessModel}
                onSelectHarnessEffort={game.setHarnessEffort}
                onOpenHarnessModal={() => setAuthModalOpen(true)}
                onStartQuickLogin={(id) => void harnessState.startLogin(id)}
                onRetryAiMove={game.retryAiMove}
                onStartNewAiGame={game.startNewAiGame}
                onStartNewLocalGame={game.startNewLocalGame}
              />
            </>
          )}
        </aside>
      </main>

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
          if (state.mode !== 'ai') {
            game.setMode('ai');
          }
        }}
      />
    </div>
  );
}
