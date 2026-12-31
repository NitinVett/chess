import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  cancelHarnessLoginApi,
  fetchHarnessesStatus,
  logoutHarnessApi,
  pollHarnessLoginApi,
  startHarnessLoginApi,
} from '../lib/harnessClient';
import type { HarnessId, HarnessInfo, HarnessLoginSession } from '../types/chess';

export function useHarnesses() {
  const [harnesses, setHarnesses] = useState<HarnessInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [loginSessions, setLoginSessions] = useState<
    Partial<Record<HarnessId, HarnessLoginSession>>
  >({});
  const [busyHarness, setBusyHarness] = useState<Partial<Record<HarnessId, boolean>>>({});

  const pollTimersRef = useRef<Partial<Record<HarnessId, number>>>({});

  const stopPolling = useCallback((harnessId: HarnessId) => {
    const timer = pollTimersRef.current[harnessId];
    if (timer !== undefined) {
      window.clearInterval(timer);
      delete pollTimersRef.current[harnessId];
    }
  }, []);

  const refresh = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    try {
      const data = await fetchHarnessesStatus(force);
      setHarnesses(data.harnesses);
      setBridgeError(null);
    } catch (err) {
      setBridgeError(
        err instanceof Error
          ? err.message
          : 'Local harness bridge unavailable. Run the app via npm run dev or npm start.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refresh(false);
    return () => {
      for (const id of Object.keys(pollTimersRef.current) as HarnessId[]) {
        stopPolling(id);
      }
    };
  }, [refresh, stopPolling]);

  const startLogin = useCallback(
    async (harnessId: HarnessId, method?: string) => {
      setBusyHarness((prev) => ({ ...prev, [harnessId]: true }));
      try {
        const session = await startHarnessLoginApi(harnessId, method);
        setLoginSessions((prev) => ({ ...prev, [harnessId]: session }));
        setBridgeError(null);

        stopPolling(harnessId);

        if (session.state !== 'running') {
          void refresh(true);
          return;
        }

        pollTimersRef.current[harnessId] = window.setInterval(() => {
          void pollHarnessLoginApi(harnessId)
            .then(({ session: nextSession, status }) => {
              if (nextSession) {
                setLoginSessions((prev) => ({ ...prev, [harnessId]: nextSession }));
              }
              setHarnesses((prev) =>
                prev.map((h) => (h.id === harnessId ? status : h))
              );
              if (!nextSession || nextSession.state !== 'running' || status.authenticated) {
                stopPolling(harnessId);
              }
            })
            .catch(() => {
              // ignore transient poll errors
            });
        }, 1500);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to start login.';
        setLoginSessions((prev) => ({
          ...prev,
          [harnessId]: {
            id: `err-${Date.now()}`,
            harnessId,
            state: 'failed',
            startedAt: Date.now(),
            finishedAt: Date.now(),
            verificationUrl: null,
            deviceCode: null,
            output: '',
            error: msg,
          },
        }));
      } finally {
        setBusyHarness((prev) => ({ ...prev, [harnessId]: false }));
      }
    },
    [refresh, stopPolling]
  );

  const cancelLogin = useCallback(
    async (harnessId: HarnessId) => {
      stopPolling(harnessId);
      try {
        await cancelHarnessLoginApi(harnessId);
      } finally {
        setLoginSessions((prev) => {
          const next = { ...prev };
          delete next[harnessId];
          return next;
        });
      }
    },
    [stopPolling]
  );

  const logout = useCallback(
    async (harnessId: HarnessId) => {
      stopPolling(harnessId);
      setBusyHarness((prev) => ({ ...prev, [harnessId]: true }));
      try {
        const res = await logoutHarnessApi(harnessId);
        setHarnesses((prev) => prev.map((h) => (h.id === harnessId ? res.status : h)));
        setLoginSessions((prev) => {
          const next = { ...prev };
          delete next[harnessId];
          return next;
        });
      } finally {
        setBusyHarness((prev) => ({ ...prev, [harnessId]: false }));
      }
    },
    [stopPolling]
  );

  const getHarness = useCallback(
    (id: HarnessId): HarnessInfo | undefined => harnesses.find((h) => h.id === id),
    [harnesses]
  );

  const connectedCount = useMemo(
    () => harnesses.filter((h) => h.installed && h.authenticated).length,
    [harnesses]
  );

  return {
    harnesses,
    loading,
    refreshing,
    bridgeError,
    loginSessions,
    busyHarness,
    connectedCount,
    refresh,
    startLogin,
    cancelLogin,
    logout,
    getHarness,
  };
}
