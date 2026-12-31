import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import type { HarnessId, HarnessInfo, HarnessLoginSession } from '../types/chess';

interface HarnessAuthModalProps {
  open: boolean;
  harnesses: HarnessInfo[];
  loading: boolean;
  refreshing: boolean;
  bridgeError: string | null;
  loginSessions: Partial<Record<HarnessId, HarnessLoginSession>>;
  busyHarness: Partial<Record<HarnessId, boolean>>;
  activeHarnessId: HarnessId;
  onClose: () => void;
  onRefresh: () => void;
  onStartLogin: (harnessId: HarnessId, method?: string) => void;
  onCancelLogin: (harnessId: HarnessId) => void;
  onLogout: (harnessId: HarnessId) => void;
  onSelectForPlay: (harnessId: HarnessId, modelId: string) => void;
}

const HARNESS_VISUALS: Record<
  HarnessId,
  { accent: string; badgeBg: string; icon: typeof Sparkles }
> = {
  antigravity: {
    accent: 'text-[#e5c27b]',
    badgeBg: 'bg-[#282118] ring-[#d4a959]/35',
    icon: Sparkles,
  },
  codex: {
    accent: 'text-[#9bd3a8]',
    badgeBg: 'bg-[#1c261f] ring-[#6ab07c]/30',
    icon: Terminal,
  },
  claude: {
    accent: 'text-[#f0b484]',
    badgeBg: 'bg-[#2c2118] ring-[#df9458]/35',
    icon: Cpu,
  },
};

export function HarnessAuthModal({
  open,
  harnesses,
  loading,
  refreshing,
  bridgeError,
  loginSessions,
  busyHarness,
  activeHarnessId,
  onClose,
  onRefresh,
  onStartLogin,
  onCancelLogin,
  onLogout,
  onSelectForPlay,
}: HarnessAuthModalProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyCommand = async (id: string, cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 backdrop-blur-[4px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in with AI Harnesses"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[14px] border border-[#d4a959]/35 bg-[#191613] shadow-[0_30px_80px_rgba(0,0,0,0.75)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#e8d5b5]/10 bg-gradient-to-b from-[#d4a959]/10 to-transparent px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#d4a959]/35 bg-[#251f19]">
              <KeyRound className="h-4 w-4 text-[#e7c27a]" />
            </div>
            <div>
              <h2 className="font-serif-salon text-[21px] leading-none font-semibold text-[#f4ede2]">
                Local AI Harnesses
              </h2>
              <p className="mt-1 text-[11.5px] text-[#9b8f7f]">
                Connect Antigravity, Codex, or Claude Code to play against their models
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              title="Refresh harness status"
              className="inline-flex items-center gap-1.5 rounded-[7px] border border-[#e8d5b5]/12 bg-[#221d18] px-2.5 py-1.5 text-[11.5px] font-medium text-[#dfd5c7] transition-colors hover:border-[#d4a959]/40 hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-[7px] p-1.5 text-[#9b8f7f] transition-colors hover:bg-[#26201a] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="chess-scroll flex-1 space-y-3 overflow-y-auto p-5">
          {bridgeError && (
            <div className="flex items-start gap-2.5 rounded-[8px] border border-[#c96a62]/40 bg-[#2c1b1a] p-3 text-[12px] text-[#f2bbb7]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e4867e]" />
              <div>
                <p className="font-semibold text-[#ffd7d4]">Local harness bridge not reachable</p>
                <p className="mt-0.5 text-[11px] text-[#dfb1ad]">{bridgeError}</p>
              </div>
            </div>
          )}

          {loading && harnesses.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[12.5px] text-[#9b8f7f]">
              <Loader2 className="h-4 w-4 animate-spin text-[#d4a959]" />
              Detecting installed CLI harnesses...
            </div>
          ) : (
            harnesses.map((harness) => {
              const visual = HARNESS_VISUALS[harness.id];
              const Icon = visual.icon;
              const session = loginSessions[harness.id];
              const isLoggingIn = session?.state === 'running';
              const isBusy = Boolean(busyHarness[harness.id]);
              const isSelected = activeHarnessId === harness.id;

              return (
                <div
                  key={harness.id}
                  className={`rounded-[10px] border bg-[#221d18] p-4 transition-colors ${
                    harness.authenticated ? 'border-[#d4a959]/35' : 'border-[#e8d5b5]/10'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] ring-1 ${visual.badgeBg}`}
                      >
                        <Icon className={`h-4 w-4 ${visual.accent}`} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[14px] font-semibold text-[#f4ede2]">
                            {harness.name}
                          </span>
                          <span className="font-mono-chess rounded bg-[#161310] px-1.5 py-0.5 text-[10px] text-[#b2a695]">
                            {harness.cliName}
                          </span>

                          {!harness.installed ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#2b251e] px-1.5 py-0.5 text-[10.5px] font-medium text-[#9b8f7f]">
                              Not installed
                            </span>
                          ) : harness.authenticated ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#86b96d]/18 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#a7d88f]">
                              <CheckCircle2 className="h-3 w-3" />
                              Signed in
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-[#d4a959]/18 px-1.5 py-0.5 text-[10.5px] font-medium text-[#ebd09c]">
                              Signed out
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-[11.5px] text-[#a59988]">{harness.description}</p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8d8170]">
                          {harness.accountLabel && (
                            <span className="text-[#ded3c3]">
                              Account: <strong className="font-medium">{harness.accountLabel}</strong>
                            </span>
                          )}
                          {harness.version && (
                            <span className="font-mono-chess text-[10.5px] text-[#7c7162]">
                              {harness.version}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {harness.installed && harness.authenticated && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectForPlay(harness.id, harness.defaultModel);
                              onClose();
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1.5 text-[11.5px] font-semibold transition-all ${
                              isSelected
                                ? 'bg-gradient-to-br from-[#d8ae60] to-[#b68838] text-[#16110b] hover:brightness-108'
                                : 'border border-[#d4a959]/35 bg-[#d4a959]/15 text-[#f6dfb1] hover:bg-[#d4a959]/25'
                            }`}
                          >
                            Use in Game
                          </button>
                          {harness.id === 'claude' &&
                            !/(console|api)/i.test(harness.accountLabel ?? '') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onStartLogin('claude', 'console')}
                                title="Switch to Anthropic Console API billing (recommended over consumer subscription)"
                                className="rounded-[7px] border border-[#e8d5b5]/12 bg-[#2a241d] px-2.5 py-1.5 text-[11.5px] font-medium text-[#d5c9b8] transition-colors hover:border-[#d4a959]/40 hover:text-white disabled:opacity-50"
                              >
                                Console API
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onLogout(harness.id)}
                            title={`Sign out of ${harness.name}`}
                            className="inline-flex items-center gap-1 rounded-[7px] border border-[#e8d5b5]/10 bg-[#2a241d] px-2.5 py-1.5 text-[11.5px] font-medium text-[#cfc3b2] transition-colors hover:border-[#c96a62]/45 hover:bg-[#382321] hover:text-[#f5bbb6] disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <LogOut className="h-3.5 w-3.5" />
                            )}
                            Sign Out
                          </button>
                        </>
                      )}

                      {harness.installed && !harness.authenticated && !isLoggingIn && (
                        <>
                          {harness.id === 'claude' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onStartLogin('claude', 'console')}
                                title="Sign in with Anthropic Console API billing (recommended)"
                                className="inline-flex items-center gap-1.5 rounded-[7px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-3 py-1.5 text-[11.5px] font-bold text-[#16110b] transition-all hover:brightness-108 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <LogIn className="h-3.5 w-3.5" />
                                )}
                                Console API
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onStartLogin('claude', 'claudeai')}
                                title="Sign in with your personal Claude.ai subscription (local personal use only)"
                                className="rounded-[7px] border border-[#e8d5b5]/12 bg-[#2a241d] px-2.5 py-1.5 text-[11.5px] font-medium text-[#d5c9b8] transition-colors hover:border-[#d4a959]/40 hover:text-white disabled:opacity-50"
                              >
                                Claude.ai
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => onStartLogin(harness.id)}
                                className="inline-flex items-center gap-1.5 rounded-[7px] bg-gradient-to-br from-[#d8ae60] to-[#b68838] px-3 py-1.5 text-[11.5px] font-bold text-[#16110b] transition-all hover:brightness-108 disabled:opacity-50"
                              >
                                {isBusy ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <LogIn className="h-3.5 w-3.5" />
                                )}
                                Sign In
                              </button>
                              {harness.id === 'codex' && (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => onStartLogin('codex', 'device')}
                                  title="Sign in with a one-time device code"
                                  className="rounded-[7px] border border-[#e8d5b5]/12 bg-[#2a241d] px-2.5 py-1.5 text-[11.5px] font-medium text-[#d5c9b8] transition-colors hover:border-[#d4a959]/40 hover:text-white disabled:opacity-50"
                                >
                                  Device Code
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}

                      {isLoggingIn && (
                        <button
                          type="button"
                          onClick={() => onCancelLogin(harness.id)}
                          className="inline-flex items-center gap-1.5 rounded-[7px] bg-[#3a2624] px-2.5 py-1.5 text-[11.5px] font-medium text-[#f4bbb6] transition-colors hover:bg-[#4a302d]"
                        >
                          Cancel Login
                        </button>
                      )}
                    </div>
                  </div>

                  {isLoggingIn && (
                    <div className="mt-3 rounded-[8px] border border-[#d4a959]/30 bg-[#171410] p-2.5 text-[11.5px]">
                      <div className="flex items-center gap-2 text-[#e9c57e]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span className="font-medium">Waiting for browser sign-in to finish...</span>
                      </div>
                      {session.verificationUrl && (
                        <a
                          href={session.verificationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#f4d799] underline decoration-[#d4a959]/40 hover:text-white"
                        >
                          Open sign-in page
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {session.deviceCode && (
                        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#f4ede2]">
                          <span>Device code:</span>
                          <code className="font-mono-chess rounded bg-[#2a241d] px-2 py-0.5 font-bold tracking-wider text-white">
                            {session.deviceCode}
                          </code>
                        </div>
                      )}
                    </div>
                  )}

                  {session?.state === 'failed' && session.error && !harness.authenticated && (
                    <div className="mt-2.5 rounded-[8px] border border-[#c96a62]/35 bg-[#2a1b1a] px-2.5 py-2 text-[11px] text-[#ebb0ab]">
                      {session.error}
                    </div>
                  )}

                  {!harness.installed && (
                    <div className="mt-3 rounded-[8px] border border-[#e8d5b5]/10 bg-[#15120f] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-medium text-[#9b8f7f]">
                          Install {harness.name} CLI, then click Refresh:
                        </span>
                        <a
                          href={harness.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10.5px] text-[#e7c27a] hover:underline"
                        >
                          Docs
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <code className="font-mono-chess flex-1 overflow-x-auto rounded bg-[#221d18] px-2 py-1 text-[11px] text-[#e6dccd]">
                          {harness.installCommand}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCommand(harness.id, harness.installCommand)}
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-[#2d261f] px-2 py-1 text-[11px] font-medium text-[#e0d6c7] hover:bg-[#3a3128] hover:text-white"
                        >
                          {copiedId === harness.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#d4a959]" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {harness.models.slice(0, 5).map((m) => (
                      <span
                        key={m.id}
                        className="rounded bg-[#171410] px-1.5 py-0.5 text-[10px] text-[#a39786]"
                      >
                        {m.label}
                      </span>
                    ))}
                    {harness.models.length > 5 && (
                      <span className="text-[10px] text-[#7c7162]">
                        +{harness.models.length - 5} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-[#e8d5b5]/10 bg-[#14110e] px-5 py-3 text-[11px] text-[#847868]">
          <span>
            Local single-user play only. Credentials stay inside each CLI&apos;s local keyring and are never uploaded.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[7px] border border-[#e8d5b5]/14 bg-[#221d18] px-3.5 py-1 text-[11.5px] font-medium text-[#f4ede2] hover:border-[#d4a959]/40"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
