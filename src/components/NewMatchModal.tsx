import { useEffect, useState } from 'react';
import { Cpu, LogIn, Play, Shuffle, Sparkles, X } from 'lucide-react';
import { DIFFICULTY_TIERS } from '../lib/chessHelpers';
import { getHarnessLabel } from '../lib/harnessClient';
import type {
  DifficultyId,
  HarnessEffort,
  HarnessId,
  HarnessInfo,
  OpponentKind,
  SideChoice,
} from '../types/chess';

const HARNESS_ORDER: HarnessId[] = ['antigravity', 'codex', 'claude'];
const EFFORT_OPTIONS: Array<{ id: HarnessEffort; label: string }> = [
  { id: 'low', label: 'Fast' },
  { id: 'medium', label: 'Balanced' },
  { id: 'high', label: 'Deep' },
];

interface NewMatchModalProps {
  open: boolean;
  difficulty: DifficultyId;
  sideChoice: SideChoice;
  opponentKind: OpponentKind;
  harnessId: HarnessId;
  harnessModel: string;
  harnessEffort: HarnessEffort;
  harnesses: HarnessInfo[];
  onClose: () => void;
  onSelectDifficulty: (d: DifficultyId) => void;
  onSelectSideChoice: (s: SideChoice) => void;
  onSelectOpponentKind: (k: OpponentKind) => void;
  onSelectHarness: (id: HarnessId, defaultModel?: string) => void;
  onSelectHarnessModel: (model: string) => void;
  onSelectHarnessEffort: (effort: HarnessEffort) => void;
  onOpenHarnessModal: () => void;
  onStartQuickLogin: (id: HarnessId) => void;
  onStartNewGame: (d: DifficultyId, s: SideChoice) => void;
}

export function NewMatchModal({
  open,
  difficulty,
  sideChoice,
  opponentKind,
  harnessId,
  harnessModel,
  harnessEffort,
  harnesses,
  onClose,
  onSelectDifficulty,
  onSelectSideChoice,
  onSelectOpponentKind,
  onSelectHarness,
  onSelectHarnessModel,
  onSelectHarnessEffort,
  onOpenHarnessModal,
  onStartQuickLogin,
  onStartNewGame,
}: NewMatchModalProps) {
  const selectedHarness = harnesses.find((h) => h.id === harnessId);
  const availableModels = selectedHarness?.models ?? [];
  const isCustomModel =
    availableModels.length > 0 && !availableModels.some((m) => m.id === harnessModel);
  const [customDraft, setCustomDraft] = useState(isCustomModel ? harnessModel : '');
  const [showCustomInput, setShowCustomInput] = useState(isCustomModel);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[4px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="New Match Setup"
    >
      <div
        className="w-full max-w-[500px] overflow-hidden rounded-[14px] border border-[#d4a959]/35 bg-[#191613] shadow-[0_30px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#e8d5b5]/10 bg-gradient-to-b from-[#d4a959]/10 to-transparent px-5 py-3.5">
          <div>
            <h2 className="font-serif-salon text-[22px] leading-none font-semibold text-[#f4ede2]">
              New Match Setup
            </h2>
            <p className="mt-1 text-[11.5px] text-[#9c907f]">
              Choose Stockfish 18 or a local AI harness opponent
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-[7px] p-1.5 text-[#9c907f] transition-colors hover:bg-[#26201a] hover:text-[#f4ede2]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {/* Opponent Type */}
          <div>
            <label className="mb-1.5 block text-[10.5px] font-semibold tracking-wider text-[#8f8271] uppercase">
              Opponent
            </label>
            <div className="grid grid-cols-2 gap-1.5 rounded-[9px] border border-[#e8d5b5]/10 bg-[#120f0d] p-1">
              <button
                type="button"
                onClick={() => onSelectOpponentKind('stockfish')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-[6px] py-2 text-[12px] font-semibold transition-colors ${
                  opponentKind === 'stockfish'
                    ? 'bg-[#26201a] text-[#f4ede2] ring-1 ring-[#d4a959]/35'
                    : 'text-[#8e8170] hover:text-[#dfd5c7]'
                }`}
              >
                <Cpu className="h-3.5 w-3.5" />
                Stockfish 18
              </button>
              <button
                type="button"
                onClick={() => onSelectOpponentKind('harness')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-[6px] py-2 text-[12px] font-semibold transition-colors ${
                  opponentKind === 'harness'
                    ? 'bg-[#d4a959]/18 text-[#f6dfb1] ring-1 ring-[#d4a959]/45'
                    : 'text-[#8e8170] hover:text-[#dfd5c7]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Local AI Harness
              </button>
            </div>
          </div>

          {opponentKind === 'stockfish' ? (
            <div>
              <label className="mb-1.5 block text-[10.5px] font-semibold tracking-wider text-[#8f8271] uppercase">
                Stockfish Strength
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {DIFFICULTY_TIERS.map((tier) => {
                  const active = difficulty === tier.id;
                  return (
                    <button
                      key={tier.id}
                      type="button"
                      onClick={() => onSelectDifficulty(tier.id)}
                      title={`${tier.label} (${tier.eloLabel}): ${tier.description}`}
                      className={`flex flex-col items-center rounded-[8px] border px-1.5 py-2 text-center transition-colors ${
                        active
                          ? 'border-[#d4a959]/55 bg-[#d4a959]/18 text-[#f8e3b7]'
                          : 'border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] hover:border-[#d4a959]/30 hover:text-[#f4ede2]'
                      }`}
                    >
                      <span className="text-[11px] font-semibold">
                        {tier.id === 'max' ? 'Max' : tier.label}
                      </span>
                      <span className="font-mono-chess mt-0.5 text-[9.5px] text-[#8e8170]">
                        {tier.eloLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Harness picker */}
              <div>
                <label className="mb-1.5 block text-[10.5px] font-semibold tracking-wider text-[#8f8271] uppercase">
                  CLI Harness
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {HARNESS_ORDER.map((id) => {
                    const info = harnesses.find((h) => h.id === id);
                    const active = harnessId === id;
                    const dotClass = !info
                      ? 'bg-[#7c7162]'
                      : !info.installed
                        ? 'bg-[#63594d]'
                        : info.authenticated
                          ? 'bg-[#86b96d]'
                          : 'bg-[#d4a959]';

                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setShowCustomInput(false);
                          onSelectHarness(id, info?.defaultModel);
                        }}
                        className={`flex items-center justify-center gap-1.5 rounded-[8px] border px-2.5 py-2 text-[11.5px] font-semibold transition-colors ${
                          active
                            ? 'border-[#d4a959]/55 bg-[#d4a959]/18 text-[#f8e3b7]'
                            : 'border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] hover:border-[#d4a959]/30 hover:text-[#f4ede2]'
                        }`}
                      >
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} />
                        <span className="truncate">{getHarnessLabel(id)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Inline install / auth helper */}
              {selectedHarness && !selectedHarness.installed && (
                <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#e8d5b5]/10 bg-[#14110e] px-3 py-2 text-[11.5px]">
                  <span className="text-[#b2a695]">
                    <strong className="text-[#f4ede2]">{selectedHarness.cliName}</strong> CLI not found
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenHarnessModal();
                    }}
                    className="rounded-[5px] bg-[#2a241d] px-2.5 py-1 text-[11px] font-semibold text-[#f4ede2] hover:bg-[#352d24]"
                  >
                    Install Guide
                  </button>
                </div>
              )}

              {selectedHarness && selectedHarness.installed && !selectedHarness.authenticated && (
                <div className="flex items-center justify-between gap-2 rounded-[8px] border border-[#d4a959]/35 bg-[#261f16] px-3 py-2 text-[11.5px]">
                  <span className="text-[#ebd09c]">Not signed in to {selectedHarness.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onStartQuickLogin(selectedHarness.id);
                      onClose();
                      onOpenHarnessModal();
                    }}
                    className="inline-flex items-center gap-1 rounded-[6px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-2.5 py-1 text-[11px] font-bold text-[#16110b]"
                  >
                    <LogIn className="h-3 w-3" />
                    Sign In
                  </button>
                </div>
              )}

              {/* Model selector */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-[10.5px]">
                  <label
                    htmlFor="modal-harness-model"
                    className="font-semibold tracking-wider text-[#8f8271] uppercase"
                  >
                    Model
                  </label>
                  {selectedHarness?.accountLabel && (
                    <span className="max-w-[200px] truncate text-[#a6be8b]">
                      {selectedHarness.accountLabel}
                    </span>
                  )}
                </div>

                <select
                  id="modal-harness-model"
                  value={showCustomInput ? '__custom__' : harnessModel}
                  onChange={(e) => handleModelDropdownChange(e.target.value)}
                  className="w-full rounded-[8px] border border-[#e8d5b5]/15 bg-[#120f0d] px-3 py-2 text-[12.5px] font-medium text-[#f4ede2] outline-none focus:border-[#d4a959]"
                >
                  {availableModels.map((m) => (
                    <option key={m.id} value={m.id} className="bg-[#191613] text-[#f4ede2]">
                      {m.label}
                      {m.tier ? ` — ${m.tier}` : ''}
                    </option>
                  ))}
                  {availableModels.length === 0 && (
                    <option value={harnessModel} className="bg-[#191613] text-[#f4ede2]">
                      {harnessModel}
                    </option>
                  )}
                  <option value="__custom__" className="bg-[#191613] text-[#e7c27a]">
                    Custom model ID...
                  </option>
                </select>

                {showCustomInput && (
                  <div className="mt-2 flex items-center gap-1.5">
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
                      className="font-mono-chess min-w-0 flex-1 rounded-[7px] border border-[#e8d5b5]/15 bg-[#120f0d] px-2.5 py-1.5 text-[11.5px] text-[#f4ede2] placeholder-[#6f6457] outline-none focus:border-[#d4a959]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (customDraft.trim()) onSelectHarnessModel(customDraft.trim());
                      }}
                      className="rounded-[7px] border border-[#d4a959]/40 bg-[#d4a959]/16 px-3 py-1.5 text-[11.5px] font-semibold text-[#f6dfb1]"
                    >
                      Set
                    </button>
                  </div>
                )}
              </div>

              {/* Thinking Effort */}
              <div>
                <label className="mb-1.5 block text-[10.5px] font-semibold tracking-wider text-[#8f8271] uppercase">
                  Thinking Effort
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {EFFORT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSelectHarnessEffort(opt.id)}
                      className={`rounded-[7px] border py-1.5 text-[11.5px] font-semibold transition-colors ${
                        harnessEffort === opt.id
                          ? 'border-[#d4a959]/55 bg-[#d4a959]/18 text-[#f8e3b7]'
                          : 'border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] hover:border-[#d4a959]/30 hover:text-[#f4ede2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Side Choice */}
          <div>
            <label className="mb-1.5 block text-[10.5px] font-semibold tracking-wider text-[#8f8271] uppercase">
              Play As
            </label>
            <div className="grid grid-cols-3 gap-1.5">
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
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[8px] border py-2 text-[12px] font-semibold transition-colors ${
                    sideChoice === opt.id
                      ? 'border-[#d4a959]/55 bg-[#d4a959]/18 text-[#f8e3b7]'
                      : 'border-[#e8d5b5]/10 bg-[#221d18] text-[#b2a695] hover:border-[#d4a959]/30 hover:text-[#f4ede2]'
                  }`}
                >
                  {opt.id === 'w' && (
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-[#b5a793] bg-[#f4ede2]" />
                  )}
                  {opt.id === 'b' && (
                    <span className="h-2.5 w-2.5 rounded-[2px] border border-[#5f5346] bg-[#1e1a15]" />
                  )}
                  {opt.id === 'random' && <Shuffle className="h-3 w-3" />}
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onStartNewGame(difficulty, sideChoice);
              onClose();
            }}
            className="inline-flex w-full items-center justify-center gap-2 rounded-[9px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-4 py-2.5 text-[13px] font-bold text-[#16110b] shadow-[0_8px_24px_rgba(212,169,89,0.22)] transition-all hover:brightness-108"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Start New Match
          </button>
        </div>
      </div>
    </div>
  );
}
