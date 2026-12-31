import { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Sparkles,
  Terminal,
  AlertCircle,
  X,
  Cpu,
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
    accent: 'text-[#8db7ff]',
    badgeBg: 'bg-[#1c2638] ring-[#5e96ff]/30',
    icon: Sparkles,
  },
  codex: {
    accent: 'text-[#7be0b5]',
    badgeBg: 'bg-[#182a23] ring-[#42c28d]/30',
    icon: Terminal,
  },
  claude: {
    accent: 'text-[#f0b07a]',
    badgeBg: 'bg-[#2c2219] ring-[#df9458]/30',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sign in with AI Harnesses"
    >
      <div
        className="flex max-h-[90vh] w-full max-w-[680px] flex-col overflow-hidden rounded-[6px] border border-white/10 bg-[#1b1a17] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-white/8 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[4px] bg-[#2a2824] ring-1 ring-white/10">
              <KeyRound className="h-3.5 w-3.5 text-[#9cd358]" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-[#f0ede6]">
                AI Harness Sign-In
              </h2>
              <p className="text-[11px] text-[#8e8a82]">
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
              className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#282622] px-2.5 py-1.5 text-[11px] font-medium text-[#d5d1c8] transition-colors hover:bg-[#34322d] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="rounded-[4px] p-1.5 text-[#8e8a82] transition-colors hover:bg-white/8 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="chess-scroll flex-1 space-y-3 overflow-y-auto p-4">
          {bridgeError && (
            <div className="flex items-start gap-2.5 rounded-[4px] border border-[#b5524b]/40 bg-[#2d1e1d] p-3 text-[12px] text-[#f0b9b5]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#e0746c]" />
              <div>
                <p className="font-semibold text-[#ffd4d1]">Local harness bridge not reachable</p>
                <p className="mt-0.5 text-[11px] text-[#dfb1ad]">{bridgeError}</p>
              </div>
            </div>
          )}

          {loading && harnesses.length === 0 ? (
            <div className="flex items-center justify-center gap-2 py-12 text-[12px] text-[#9b978e]">
              <Loader2 className="h-4 w-4 animate-spin text-[#8cc449]" />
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
                  className={`rounded-[5px] border bg-[#211f1c] p-3.5 transition-colors ${
                    harness.authenticated
                      ? 'border-[#629924]/35'
                      : 'border-white/8'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    {/* Left: identity & status */}
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[5px] ring-1 ${visual.badgeBg}`}
                      >
                        <Icon className={`h-4 w-4 ${visual.accent}`} />
                      </div>

                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[13.5px] font-semibold text-[#f0ede6]">
                            {harness.name}
                          </span>
                          <span className="font-mono-chess rounded bg-[#2c2a26] px-1.5 py-0.5 text-[10px] text-[#a5a198]">
                            {harness.cliName}
                          </span>

                          {!harness.installed ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#2c2a26] px-1.5 py-0.5 text-[10.5px] font-medium text-[#9b978e]">
                              Not installed
                            </span>
                          ) : harness.authenticated ? (
                            <span className="inline-flex items-center gap-1 rounded bg-[#629924]/20 px-1.5 py-0.5 text-[10.5px] font-semibold text-[#a5de62]">
                              <CheckCircle2 className="h-3 w-3" />
                              Signed in
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded bg-[#5c4820]/40 px-1.5 py-0.5 text-[10.5px] font-medium text-[#e5c070]">
                              Signed out
                            </span>
                          )}
                        </div>

                        <p className="mt-1 text-[11.5px] text-[#9b978e]">
                          {harness.description}
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#8a867e]">
                          {harness.accountLabel && (
                            <span className="text-[#d2cfc7]">
                              Account: <strong className="font-medium">{harness.accountLabel}</strong>
                            </span>
                          )}
                          {harness.version && (
                            <span className="font-mono-chess text-[10.5px] text-[#7a7770]">
                              {harness.version}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Right: auth actions */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      {harness.installed && harness.authenticated && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              onSelectForPlay(harness.id, harness.defaultModel);
                              onClose();
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-[4px] px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors ${
                              isSelected
                                ? 'bg-[#629924] text-white hover:bg-[#71ad2c]'
                                : 'bg-[#2e2c28] text-[#e6e3dc] hover:bg-[#3a3732]'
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
                                className="rounded-[4px] bg-[#2c2a26] px-2.5 py-1.5 text-[11.5px] font-medium text-[#c8c5be] transition-colors hover:bg-[#383530] hover:text-white disabled:opacity-50"
                              >
                                Console API
                              </button>
                            )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onLogout(harness.id)}
                            title={`Sign out of ${harness.name}`}
                            className="inline-flex items-center gap-1 rounded-[4px] bg-[#2a2824] px-2.5 py-1.5 text-[11.5px] font-medium text-[#c8c5be] transition-colors hover:bg-[#3c2a29] hover:text-[#f2b3ae] disabled:opacity-50"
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
                                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#629924] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#71ad2c] disabled:opacity-50"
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
                                className="rounded-[4px] bg-[#2c2a26] px-2.5 py-1.5 text-[11px] font-medium text-[#c8c5be] transition-colors hover:bg-[#383530] hover:text-white disabled:opacity-50"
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
                                className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#629924] px-3 py-1.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-[#71ad2c] disabled:opacity-50"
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
                                  className="rounded-[4px] bg-[#2c2a26] px-2.5 py-1.5 text-[11px] font-medium text-[#c8c5be] transition-colors hover:bg-[#383530] hover:text-white disabled:opacity-50"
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
                          className="inline-flex items-center gap-1.5 rounded-[4px] bg-[#3a2a28] px-2.5 py-1.5 text-[11.5px] font-medium text-[#f2b3ae] transition-colors hover:bg-[#4a3230]"
                        >
                          Cancel Login
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Active OAuth login banner */}
                  {isLoggingIn && (
                    <div className="mt-3 rounded-[4px] border border-[#629924]/30 bg-[#181b15] p-2.5 text-[11.5px]">
                      <div className="flex items-center gap-2 text-[#a5de62]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span className="font-medium">
                          Waiting for browser sign-in to finish...
                        </span>
                      </div>
                      {session.verificationUrl && (
                        <a
                          href={session.verificationUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-2 inline-flex items-center gap-1 text-[11.5px] font-medium text-[#8db7ff] underline decoration-[#8db7ff]/40 hover:text-[#b2ceff]"
                        >
                          Open sign-in page
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {session.deviceCode && (
                        <div className="mt-1.5 flex items-center gap-2 text-[11.5px] text-[#e6e3dc]">
                          <span>Device code:</span>
                          <code className="font-mono-chess rounded bg-[#2a2824] px-2 py-0.5 font-bold tracking-wider text-white">
                            {session.deviceCode}
                          </code>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Failed login feedback */}
                  {session?.state === 'failed' && session.error && !harness.authenticated && (
                    <div className="mt-2.5 rounded-[4px] border border-[#b5524b]/35 bg-[#2a1d1c] px-2.5 py-2 text-[11px] text-[#e7a7a2]">
                      {session.error}
                    </div>
                  )}

                  {/* Install helper when CLI is missing */}
                  {!harness.installed && (
                    <div className="mt-3 rounded-[4px] bg-[#181614] p-2.5 ring-1 ring-white/6">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-medium text-[#9b978e]">
                          Install {harness.name} CLI, then click Refresh:
                        </span>
                        <a
                          href={harness.docsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[10.5px] text-[#8db7ff] hover:underline"
                        >
                          Docs
                          <ExternalLink className="h-2.5 w-2.5" />
                        </a>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <code className="font-mono-chess flex-1 overflow-x-auto rounded bg-[#24221f] px-2 py-1 text-[11px] text-[#e0ddd5]">
                          {harness.installCommand}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyCommand(harness.id, harness.installCommand)}
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-[#2e2c28] px-2 py-1 text-[11px] font-medium text-[#d8d5cd] hover:bg-[#3b3833] hover:text-white"
                        >
                          {copiedId === harness.id ? (
                            <>
                              <Check className="h-3 w-3 text-[#8cc449]" />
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

                  {/* Model pills preview */}
                  <div className="mt-2.5 flex flex-wrap items-center gap-1">
                    {harness.models.slice(0, 5).map((m) => (
                      <span
                        key={m.id}
                        className="rounded bg-[#282622] px-1.5 py-0.5 text-[10px] text-[#9b978e]"
                      >
                        {m.label}
                      </span>
                    ))}
                    {harness.models.length > 5 && (
                      <span className="text-[10px] text-[#7a7770]">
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
        <div className="flex items-center justify-between border-t border-white/8 bg-[#181714] px-4 py-2.5 text-[11px] text-[#7e7a72]">
          <span>
            Local single-user play only. Credentials stay inside each CLI&apos;s local keyring and are never uploaded.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[4px] bg-[#2c2a26] px-3 py-1 text-[11.5px] font-medium text-[#e6e3dc] hover:bg-[#393631]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
