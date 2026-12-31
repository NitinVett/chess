import { useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Cpu,
  Flag,
  Handshake,
  KeyRound,
  LogIn,
  MessageSquareText,
  Microscope,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Undo2,
} from 'lucide-react';
import { DIFFICULTY_TIERS, outcomeReasonLabel } from '../lib/chessHelpers';
import { getHarnessLabel } from '../lib/harnessClient';
import type { AiThoughtInfo } from '../hooks/useChessGame';
import type {
  DifficultyId,
  GameMode,
  GameOutcome,
  HarnessEffort,
  HarnessId,
  HarnessInfo,
  OpponentKind,
  PlayerColor,
  SideChoice,
} from '../types/chess';

const HARNESS_ORDER: HarnessId[] = ['antigravity', 'codex', 'claude'];
const EFFORT_OPTIONS: Array<{ id: HarnessEffort; label: string }> = [
  { id: 'low', label: 'Fast' },
  { id: 'medium', label: 'Balanced' },
  { id: 'high', label: 'Deep' },
];

interface GameControlsPanelProps {
  mode: Extract<GameMode, 'ai' | 'local'>;
  outcome: GameOutcome;
  difficulty: DifficultyId;
  sideChoice: SideChoice;
  playerColor: PlayerColor;
  opponentKind: OpponentKind;
  harnessId: HarnessId;
  harnessModel: string;
  harnessEffort: HarnessEffort;
  harnesses: HarnessInfo[];
  aiError: string | null;
  aiLastThought: AiThoughtInfo | null;
  canTakeback: boolean;
  onTakeback: () => void;
  onResign: () => void;
  onAgreeDraw: () => void;
  onFlipBoard: () => void;
  onSendToAnalysis: () => void;
  onSelectDifficulty: (d: DifficultyId) => void;
  onSelectSideChoice: (s: SideChoice) => void;
  onSelectOpponentKind: (k: OpponentKind) => void;
  onSelectHarness: (id: HarnessId, defaultModel?: string) => void;
  onSelectHarnessModel: (model: string) => void;
  onSelectHarnessEffort: (effort: HarnessEffort) => void;
  onOpenHarnessModal: () => void;
  onStartQuickLogin: (id: HarnessId) => void;
  onRetryAiMove: () => void;
  onStartNewAiGame: (d: DifficultyId, s: SideChoice) => void;
  onStartNewLocalGame: () => void;
}

export function GameControlsPanel({
  mode,
  outcome,
  difficulty,
  sideChoice,
  playerColor,
  opponentKind,
  harnessId,
  harnessModel,
  harnessEffort,
  harnesses,
  aiError,
  aiLastThought,
  canTakeback,
  onTakeback,
  onResign,
  onAgreeDraw,
  onFlipBoard,
  onSendToAnalysis,
  onSelectDifficulty,
  onSelectSideChoice,
  onSelectOpponentKind,
  onSelectHarness,
  onSelectHarnessModel,
  onSelectHarnessEffort,
  onOpenHarnessModal,
  onStartQuickLogin,
  onRetryAiMove,
  onStartNewAiGame,
  onStartNewLocalGame,
}: GameControlsPanelProps) {
  const isOver = outcome.status === 'over';
  const selectedHarness = harnesses.find((h) => h.id === harnessId);
  const availableModels = selectedHarness?.models ?? [];
  const isCustomModel =
    availableModels.length > 0 && !availableModels.some((m) => m.id === harnessModel);
  const [customDraft, setCustomDraft] = useState(isCustomModel ? harnessModel : '');
  const [showCustomInput, setShowCustomInput] = useState(isCustomModel);

  const handleModelDropdownChange = (value: string) => {
    if (value === '__custom__') {
      setShowCustomInput(true);
      setCustomDraft(harnessModel);
      return;
    }
    setShowCustomInput(false);
    onSelectHarnessModel(value);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Game over outcome banner */}
      {isOver && (
        <div className="rounded-[4px] border border-[#629924]/35 bg-[#252820] p-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono-chess text-[11px] font-bold tracking-wider text-[#9cd358] uppercase">
                {outcome.result}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold text-white">
                {outcomeReasonLabel(outcome)}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                if (mode === 'ai') {
                  onStartNewAiGame(difficulty, sideChoice);
                } else {
                  onStartNewLocalGame();
                }
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#629924] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#71ad2c]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rematch
            </button>

            {mode === 'ai' && (
              <button
                type="button"
                onClick={() => {
                  const opposite: SideChoice = playerColor === 'w' ? 'b' : 'w';
                  onStartNewAiGame(difficulty, opposite);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#302e2a] px-3 py-1.5 text-[12px] font-medium text-[#e0ddd5] transition-colors hover:bg-[#3d3a35]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Swap
              </button>
            )}

            <button
              type="button"
              onClick={onSendToAnalysis}
              className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#302e2a] px-3 py-1.5 text-[12px] font-medium text-[#e0ddd5] transition-colors hover:bg-[#3d3a35]"
            >
              <Microscope className="h-3.5 w-3.5" />
              Analyze
            </button>
          </div>
        </div>
      )}

      {/* AI Harness Error Banner */}
      {mode === 'ai' && opponentKind === 'harness' && aiError && (
        <div className="rounded-[4px] border border-[#b5524b]/40 bg-[#2b1d1c] p-3 text-[11.5px] text-[#f0b9b5]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e0746c]" />
            <p className="leading-snug">{aiError}</p>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={onRetryAiMove}
              className="inline-flex items-center gap-1 rounded-[4px] bg-[#3d2927] px-2.5 py-1 text-[11px] font-semibold text-[#ffd7d4] transition-colors hover:bg-[#4c3331]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry Move
            </button>
            <button
              type="button"
              onClick={onOpenHarnessModal}
              className="inline-flex items-center gap-1 rounded-[4px] bg-[#2a2824] px-2.5 py-1 text-[11px] font-medium text-[#e0ddd5] transition-colors hover:bg-[#37342f]"
            >
              <KeyRound className="h-3 w-3" />
              Manage Sign-In
            </button>
          </div>
        </div>
      )}

      {/* AI Model Last Move Note */}
      {mode === 'ai' && opponentKind === 'harness' && aiLastThought && !aiError && (
        <div className="rounded-[4px] bg-[#211f1c] px-3 py-2.5 ring-1 ring-white/6">
          <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#8e8a82]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#c9c5bc]">
              <MessageSquareText className="h-3 w-3 text-[#8cc449]" />
              {aiLastThought.model} played{' '}
              <span className="font-mono-chess text-[#f0ede6]">{aiLastThought.moveSan}</span>
            </span>
            <span className="font-mono-chess text-[10px] text-[#7a7770]">
              {(aiLastThought.latencyMs / 1000).toFixed(1)}s
            </span>
          </div>
          {aiLastThought.comment && (
            <p className="mt-1 text-[11.5px] leading-snug text-[#a9a59c]">
              {aiLastThought.comment}
            </p>
          )}
        </div>
      )}

      {/* Active game action bar */}
      <div className="grid grid-cols-2 gap-2 rounded-[4px] bg-[#211f1c] p-2.5 ring-1 ring-white/6">
        <button
          type="button"
          onClick={onTakeback}
          disabled={!canTakeback}
          className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-2 text-[12px] font-medium text-[#d8d5cd] transition-colors hover:bg-[#383530] hover:text-white disabled:opacity-35 disabled:hover:bg-[#2c2a26]"
        >
          <Undo2 className="h-3.5 w-3.5" />
          Takeback
        </button>

        <button
          type="button"
          onClick={onFlipBoard}
          className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-2 text-[12px] font-medium text-[#d8d5cd] transition-colors hover:bg-[#383530] hover:text-white"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Flip Board
        </button>

        {!isOver && (
          <button
            type="button"
            onClick={onResign}
            className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-2 text-[12px] font-medium text-[#d9938e] transition-colors hover:bg-[#3c2a29] hover:text-[#f2b3ae]"
          >
            <Flag className="h-3.5 w-3.5" />
            Resign
          </button>
        )}

        {mode === 'local' && !isOver ? (
          <button
            type="button"
            onClick={onAgreeDraw}
            className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-2 text-[12px] font-medium text-[#d8d5cd] transition-colors hover:bg-[#383530] hover:text-white"
          >
            <Handshake className="h-3.5 w-3.5" />
            Agree Draw
          </button>
        ) : (
          <button
            type="button"
            onClick={onSendToAnalysis}
            className="inline-flex items-center justify-center gap-1.5 rounded-[4px] bg-[#2c2a26] px-2.5 py-2 text-[12px] font-medium text-[#d8d5cd] transition-colors hover:bg-[#383530] hover:text-white"
          >
            <Microscope className="h-3.5 w-3.5" />
            Analyze
          </button>
        )}
      </div>

      {/* Match settings */}
      {mode === 'ai' ? (
        <div className="rounded-[4px] bg-[#211f1c] p-3 ring-1 ring-white/6">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold tracking-wider text-[#8e8a82] uppercase">
              AI Opponent
            </span>

            {/* Engine vs AI Harness Switcher */}
            <div className="flex items-center rounded-[4px] bg-[#161512] p-0.5 ring-1 ring-white/6">
              <button
                type="button"
                onClick={() => onSelectOpponentKind('stockfish')}
                className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                  opponentKind === 'stockfish'
                    ? 'bg-[#2e2c28] text-white'
                    : 'text-[#87837b] hover:text-[#d0cdc5]'
                }`}
              >
                <Cpu className="h-3 w-3" />
                Stockfish
              </button>
              <button
                type="button"
                onClick={() => onSelectOpponentKind('harness')}
                className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-[10.5px] font-semibold transition-colors ${
                  opponentKind === 'harness'
                    ? 'bg-[#629924]/25 text-[#b8eb7c] ring-1 ring-[#629924]/50'
                    : 'text-[#87837b] hover:text-[#d0cdc5]'
                }`}
              >
                <Sparkles className="h-3 w-3" />
                AI Harness
              </button>
            </div>
          </div>

          {opponentKind === 'stockfish' ? (
            /* 5 Curated Skill Tiers */
            <div className="grid grid-cols-5 gap-1">
              {DIFFICULTY_TIERS.map((tier) => {
                const active = difficulty === tier.id;
                return (
                  <button
                    key={tier.id}
                    type="button"
                    onClick={() => onSelectDifficulty(tier.id)}
                    title={`${tier.label} (${tier.eloLabel}): ${tier.description}`}
                    className={`flex flex-col items-center rounded-[4px] px-1 py-1.5 text-center transition-colors ${
                      active
                        ? 'bg-[#629924]/25 text-white ring-1 ring-[#629924]/70'
                        : 'bg-[#2a2824] text-[#a5a198] hover:bg-[#34322d] hover:text-white'
                    }`}
                  >
                    <span className="text-[10.5px] leading-tight font-semibold">
                      {tier.id === 'max' ? 'Max' : tier.label}
                    </span>
                    <span className="font-mono-chess mt-0.5 text-[9.5px] text-[#8b877f]">
                      {tier.eloLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            /* AI Harness Selector: Antigravity / Codex / Claude Code */
            <div className="space-y-2.5">
              <div className="grid grid-cols-3 gap-1">
                {HARNESS_ORDER.map((id) => {
                  const info = harnesses.find((h) => h.id === id);
                  const active = harnessId === id;
                  const dotClass = !info
                    ? 'bg-[#6a6760]'
                    : !info.installed
                      ? 'bg-[#5c5952]'
                      : info.authenticated
                        ? 'bg-[#7dc435]'
                        : 'bg-[#d9a84e]';

                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setShowCustomInput(false);
                        onSelectHarness(id, info?.defaultModel);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-[4px] px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[#629924]/25 text-white ring-1 ring-[#629924]/70'
                          : 'bg-[#2a2824] text-[#a5a198] hover:bg-[#34322d] hover:text-white'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
                      <span className="truncate">{getHarnessLabel(id)}</span>
                    </button>
                  );
                })}
              </div>

              {/* Inline auth status if selected harness needs sign-in or installation */}
              {selectedHarness && !selectedHarness.installed && (
                <div className="flex items-center justify-between gap-2 rounded-[4px] bg-[#181614] px-2.5 py-2 text-[11px] ring-1 ring-white/6">
                  <span className="text-[#a5a198]">
                    <strong className="text-[#e0ddd5]">{selectedHarness.cliName}</strong> CLI not
                    found
                  </span>
                  <button
                    type="button"
                    onClick={onOpenHarnessModal}
                    className="shrink-0 rounded bg-[#2e2c28] px-2 py-1 text-[10.5px] font-semibold text-[#e6e3dc] hover:bg-[#3b3833]"
                  >
                    Install Guide
                  </button>
                </div>
              )}

              {selectedHarness && selectedHarness.installed && !selectedHarness.authenticated && (
                <div className="flex items-center justify-between gap-2 rounded-[4px] border border-[#b58a3a]/35 bg-[#262016] px-2.5 py-2 text-[11px]">
                  <span className="text-[#e2c68b]">Not signed in</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onStartQuickLogin(selectedHarness.id);
                        onOpenHarnessModal();
                      }}
                      className="inline-flex items-center gap-1 rounded bg-[#629924] px-2 py-1 text-[10.5px] font-semibold text-white hover:bg-[#71ad2c]"
                    >
                      <LogIn className="h-3 w-3" />
                      Sign In
                    </button>
                  </div>
                </div>
              )}

              {/* Model selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px] text-[#8e8a82]">
                  <label htmlFor="harness-model-select" className="font-medium">
                    Model
                  </label>
                  {selectedHarness?.accountLabel && (
                    <span className="max-w-[180px] truncate text-[#7f9c60]">
                      {selectedHarness.accountLabel}
                    </span>
                  )}
                </div>

                <select
                  id="harness-model-select"
                  value={showCustomInput ? '__custom__' : harnessModel}
                  onChange={(e) => handleModelDropdownChange(e.target.value)}
                  className="w-full rounded-[4px] border border-white/10 bg-[#181614] px-2.5 py-1.5 text-[12px] font-medium text-[#ece9e1] outline-none focus:border-[#629924]"
                >
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#1b1a17] text-[#ece9e1]">
                      {m.label}
                      {m.tier ? ` — ${m.tier}` : ''}
                    </option>
                  ))}
                  {availableModels.length === 0 && (
                    <option value={harnessModel} className="bg-[#1b1a17] text-[#ece9e1]">
                      {harnessModel}
                    </option>
                  )}
                  <option value="__custom__" className="bg-[#1b1a17] text-[#a5de62]">
                    Custom model ID...
                  </option>
                </select>

                {showCustomInput && (
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={customDraft}
                      onChange={(e) => setCustomDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && customDraft.trim()) {
                          onSelectHarnessModel(customDraft.trim());
                        }
                      }}
                      placeholder="e.g. gpt-5.4, opus, gemini-3.6-pro"
                      className="font-mono-chess min-w-0 flex-1 rounded-[4px] border border-white/10 bg-[#181614] px-2 py-1 text-[11.5px] text-[#ece9e1] placeholder-[#68645d] outline-none focus:border-[#629924]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customDraft.trim()) {
                          onSelectHarnessModel(customDraft.trim());
                        }
                      }}
                      className="rounded-[4px] bg-[#2e2c28] px-2.5 py-1 text-[11px] font-semibold text-[#e6e3dc] hover:bg-[#3a3732]"
                    >
                      Set
                    </button>
                  </div>
                )}
              </div>

              {/* Reasoning Effort */}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-medium text-[#8e8a82]">Thinking Effort</span>
                <div className="flex items-center rounded-[4px] bg-[#181614] p-0.5 ring-1 ring-white/6">
                  {EFFORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectHarnessEffort(opt.id)}
                      className={`rounded-[3px] px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                        harnessEffort === opt.id
                          ? 'bg-[#302e2a] text-white'
                          : 'text-[#87837b] hover:text-[#d0cdc5]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Side selection + New Match */}
          <div className="mt-3 flex items-center gap-2">
            <div className="flex items-center rounded-[4px] bg-[#181614] p-0.5 ring-1 ring-white/6">
              {(
                [
                  { id: 'w', label: 'White' },
                  { id: 'random', label: 'Random' },
                  { id: 'b', label: 'Black' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectSideChoice(opt.id)}
                  title={`Play as ${opt.label}`}
                  className={`inline-flex items-center gap-1 rounded-[3px] px-2 py-1 text-[11px] font-medium transition-colors ${
                    sideChoice === opt.id
                      ? 'bg-[#302e2a] text-white'
                      : 'text-[#87837b] hover:text-[#d0cdc5]'
                  }`}
                >
                  {opt.id === 'w' && (
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-[#8a867e] bg-[#ece9e1]" />
                  )}
                  {opt.id === 'b' && (
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-[#56534d] bg-[#24221f]" />
                  )}
                  {opt.id === 'random' && <Shuffle className="h-3 w-3" />}
                  <span className="hidden sm:inline">{opt.label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onStartNewAiGame(difficulty, sideChoice)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-[4px] bg-[#629924] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#71ad2c]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              New Game
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-[4px] bg-[#211f1c] p-3 ring-1 ring-white/6">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[12px] font-semibold text-[#e6e3dc]">
                Local Pass &amp; Play
              </p>
              <p className="text-[11px] text-[#8a867e]">
                Two players sharing one board. Flip anytime.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartNewLocalGame}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-[4px] bg-[#629924] px-3 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#71ad2c]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
