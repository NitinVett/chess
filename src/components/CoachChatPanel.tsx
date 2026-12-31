import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  KeyRound,
  RefreshCw,
  Send,
  Sparkles,
  Zap,
  Compass,
  Lightbulb,
} from 'lucide-react';
import type { ChatMessage, OpponentKind } from '../types/chess';

interface CoachChatPanelProps {
  opponentName: string;
  opponentSubtitle: string;
  opponentKind: OpponentKind;
  messages: ChatMessage[];
  aiThinking: boolean;
  aiThinkingElapsedSec: number;
  aiError: string | null;
  canPlaySuggestedMove: boolean;
  engineEnabled: boolean;
  onSendPrompt: (prompt: string) => void;
  onGoToPly: (ply: number) => void;
  onPlayUciMove: (uci: string) => boolean;
  onRetryAiMove: () => void;
  onOpenHarnessModal: () => void;
}

const QUICK_PROMPTS = [
  { label: 'Hint', icon: Lightbulb, prompt: 'Give me a subtle hint for this position' },
  { label: 'Threats', icon: Zap, prompt: 'What threats should I watch out for right now?' },
  { label: 'Best plan', icon: Compass, prompt: 'What is the best plan and candidate line here?' },
];

export function CoachChatPanel({
  opponentName,
  opponentSubtitle,
  opponentKind,
  messages,
  aiThinking,
  aiThinkingElapsedSec,
  aiError,
  canPlaySuggestedMove,
  engineEnabled,
  onSendPrompt,
  onGoToPly,
  onPlayUciMove,
  onRetryAiMove,
  onOpenHarnessModal,
}: CoachChatPanelProps) {
  const [filter, setFilter] = useState<'all' | 'moves'>('all');
  const [draft, setDraft] = useState('');
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = useMemo(() => {
    if (filter === 'moves') {
      return messages.filter((m) => m.role === 'opponent' || m.role === 'system');
    }
    return messages;
  }, [messages, filter]);

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [visibleMessages.length, aiThinking]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setFilter('all');
    onSendPrompt(draft);
    setDraft('');
  };

  return (
    <section
      aria-label="AI Coach and Match Chat"
      className="flex h-[540px] flex-col overflow-hidden rounded-[12px] border border-[#d4a959]/35 bg-[#191613] shadow-[0_22px_55px_rgba(0,0,0,0.48)] lg:h-full lg:min-h-[620px]"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2.5 border-b border-[#e8d5b5]/10 bg-gradient-to-b from-[#d4a959]/12 to-[#191613]/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[#d4a959]/40 bg-gradient-to-br from-[#d4a959]/25 to-[#8a694c]/20 text-[#e7c27a]">
            <Sparkles className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="font-serif-salon truncate text-[20px] leading-none font-semibold text-[#f4ede2]">
              AI Coach &amp; Chat
            </h2>
            <p className="mt-1 truncate text-[11px] text-[#a99e8e]">
              {opponentName} · {opponentSubtitle}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center rounded-[7px] border border-[#e8d5b5]/10 bg-[#120f0d] p-0.5">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`rounded-[5px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-[#d4a959]/18 text-[#f6dfb1]'
                : 'text-[#847868] hover:text-[#dfd5c7]'
            }`}
          >
            Coach + Moves
          </button>
          <button
            type="button"
            onClick={() => setFilter('moves')}
            className={`rounded-[5px] px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              filter === 'moves'
                ? 'bg-[#d4a959]/18 text-[#f6dfb1]'
                : 'text-[#847868] hover:text-[#dfd5c7]'
            }`}
          >
            Moves
          </button>
        </div>
      </div>

      {/* Harness Error Banner if present */}
      {opponentKind === 'harness' && aiError && (
        <div className="mx-3 mt-3 rounded-[8px] border border-[#c96a62]/40 bg-[#2a1917] p-3 text-[11.5px] text-[#f4c0bb]">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#e4867e]" />
            <p className="leading-snug">{aiError}</p>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={onRetryAiMove}
              className="inline-flex items-center gap-1 rounded-[6px] bg-[#3f2624] px-2.5 py-1 text-[11px] font-semibold text-[#ffe0dd] transition-colors hover:bg-[#4e2f2c]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry Move
            </button>
            <button
              type="button"
              onClick={onOpenHarnessModal}
              className="inline-flex items-center gap-1 rounded-[6px] border border-[#e8d5b5]/12 bg-[#231d18] px-2.5 py-1 text-[11px] font-medium text-[#e8ded0] transition-colors hover:border-[#d4a959]/40"
            >
              <KeyRound className="h-3 w-3" />
              Manage Harnesses
            </button>
          </div>
        </div>
      )}

      {/* Scrollable Chat Feed */}
      <div className="chess-scroll flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {visibleMessages.length === 0 ? (
          <div className="my-auto flex flex-col items-center rounded-[10px] border border-[#e8d5b5]/10 bg-[#15120f] px-5 py-6 text-center">
            <div className="mb-2.5 flex h-9 w-9 items-center justify-center rounded-full border border-[#d4a959]/30 bg-[#d4a959]/12 text-[#e7c27a]">
              <Sparkles className="h-4 w-4" />
            </div>
            <p className="font-serif-salon text-[19px] font-semibold text-[#f4ede2]">
              Your Match &amp; Coaching Folio
            </p>
            <p className="mt-1.5 max-w-[280px] text-[12px] leading-relaxed text-[#9b8f7f]">
              {opponentKind === 'harness'
                ? 'AI move commentary will appear here after each turn. Ask a question anytime for live position guidance.'
                : 'Ask about threats, hints, or candidate lines below—or switch to a Local AI Harness in New Match for move-by-move commentary.'}
            </p>
            {!engineEnabled && (
              <p className="mt-2.5 text-[11px] text-[#c7a565]">
                Tip: Toggle Stockfish ON in the header for live engine hints.
              </p>
            )}
          </div>
        ) : (
          visibleMessages.map((msg) => {
            if (msg.role === 'system') {
              return (
                <div
                  key={msg.id}
                  className="mx-auto rounded-full border border-[#d4a959]/25 bg-[#211c17] px-3 py-1 text-center text-[11px] font-medium text-[#e5cfa1]"
                >
                  {msg.text}
                </div>
              );
            }

            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="flex max-w-[90%] flex-col items-end gap-1 self-end">
                  <span className="text-[10px] font-medium text-[#847868]">You</span>
                  <div className="rounded-[12px] rounded-tr-[3px] border border-[#d4a959]/30 bg-gradient-to-br from-[#3a2f24] to-[#2c241c] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#f6efe4]">
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.role === 'opponent') {
              return (
                <div key={msg.id} className="flex max-w-[94%] flex-col items-start gap-1 self-start">
                  <div className="flex items-center gap-1.5 text-[10.5px] text-[#8d8170]">
                    {msg.moveLabel && (
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.ply !== undefined) onGoToPly(msg.ply);
                        }}
                        title="Jump board to this move"
                        className="font-mono-chess rounded-[4px] bg-[#d4a959] px-1.5 py-0.5 text-[10px] font-bold text-[#18140f] transition-transform hover:brightness-110"
                      >
                        {msg.moveLabel}
                      </button>
                    )}
                    <span className="font-medium text-[#b5a998]">{msg.model || opponentName}</span>
                    {msg.latencyMs !== undefined && (
                      <span className="font-mono-chess text-[10px] text-[#7a6f60]">
                        · {(msg.latencyMs / 1000).toFixed(1)}s
                      </span>
                    )}
                  </div>
                  <div className="font-serif-salon rounded-[12px] rounded-tl-[3px] border border-[#d4a959]/32 bg-gradient-to-br from-[#d4a959]/12 via-[#221d18] to-[#221d18] px-3.5 py-2.5 text-[17px] leading-snug italic text-[#f4ede2]">
                    “{msg.text}”
                  </div>
                </div>
              );
            }

            // Coach message
            return (
              <div key={msg.id} className="flex max-w-[94%] flex-col items-start gap-1 self-start">
                <span className="text-[10px] font-medium text-[#c5a15e]">
                  AI Coach · Position Guide
                </span>
                <div className="rounded-[12px] rounded-tl-[3px] border border-[#e8d5b5]/12 bg-[#221d18] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#ece3d5]">
                  <p>{msg.text}</p>
                  {msg.suggestedSan && msg.suggestedUci && (
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canPlaySuggestedMove}
                        onClick={() => {
                          if (msg.suggestedUci) onPlayUciMove(msg.suggestedUci);
                        }}
                        title={
                          canPlaySuggestedMove
                            ? `Play ${msg.suggestedSan} on the board`
                            : `Suggested move: ${msg.suggestedSan}`
                        }
                        className="font-mono-chess inline-flex items-center gap-1 rounded-[5px] border border-[#d4a959]/35 bg-[#d4a959]/16 px-2 py-0.5 text-[11px] font-semibold text-[#f6dfb1] transition-colors hover:bg-[#d4a959]/28 disabled:cursor-default disabled:opacity-75"
                      >
                        Play {msg.suggestedSan}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Live AI Thinking Bubble */}
        {aiThinking && opponentKind === 'harness' && (
          <div className="flex max-w-[85%] flex-col items-start gap-1 self-start">
            <span className="text-[10px] font-medium text-[#8d8170]">{opponentName}</span>
            <div className="inline-flex items-center gap-2 rounded-[12px] rounded-tl-[3px] border border-[#d4a959]/25 bg-[#221d18] px-3.5 py-2 text-[12px] text-[#d6c8b2]">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#d4a959]" />
              <span>
                Calculating move
                {aiThinkingElapsedSec > 0 ? ` (${aiThinkingElapsedSec}s)` : '...'}
              </span>
            </div>
          </div>
        )}

        <div ref={feedEndRef} />
      </div>

      {/* Pinned Bottom Coach Prompt Dock */}
      <div className="mt-auto border-t border-[#e8d5b5]/10 bg-[#14110e] px-3.5 py-3">
        <div className="mb-2.5 flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setFilter('all');
                  onSendPrompt(item.prompt);
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#e8d5b5]/12 bg-[#221d18] px-2.5 py-1 text-[11px] font-medium text-[#b5a998] transition-colors hover:border-[#d4a959]/45 hover:bg-[#d4a959]/14 hover:text-[#f6dfb1]"
              >
                <Icon className="h-3 w-3 text-[#d4a959]" />
                {item.label}
              </button>
            );
          })}
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex items-center gap-2 rounded-[10px] border border-[#d4a959]/40 bg-[#191613] py-1.5 pr-1.5 pl-3 shadow-[inset_0_1px_4px_rgba(0,0,0,0.35)] focus-within:border-[#e7c27a]"
        >
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask your AI coach about this position..."
            aria-label="Ask AI coach about this position"
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-[#f4ede2] placeholder-[#7c7162] outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-[7px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-3 py-1.5 text-[12px] font-bold text-[#16110b] transition-all hover:brightness-108 disabled:opacity-45"
          >
            <Send className="h-3 w-3" />
            Ask
          </button>
        </form>
      </div>
    </section>
  );
}
