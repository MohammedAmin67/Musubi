import type { DashboardSnapshot } from '@musubi/contracts';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMockVersion } from '@/hooks/useMockVersion';
import { toError } from '@/lib/errors';
import { desktopApi } from '@/services/desktopApi';

type Status = 'loading' | 'ready' | 'error';

interface DashboardValue {
  status: Status;
  data: DashboardSnapshot | null;
  /** Set when the latest refresh failed. `data` may still hold the previous snapshot. */
  error: Error | null;
  refreshing: boolean;
  updatedAt: number | null;
  refresh: () => Promise<void>;
}
const DashboardContext = createContext<DashboardValue | null>(null);

const ACTIVE_POLL_MS = 2_000;
const IDLE_POLL_MS = 10_000;

/**
 * The contract has no push events, so the snapshot is polled: every 2 s while uploads are active,
 * every 10 s otherwise, and not at all while the window is hidden.
 */
export function DashboardProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<DashboardValue, 'refresh'>>({ status: 'loading', data: null, error: null, refreshing: false, updatedAt: null });
  const inFlight = useRef(false);
  const latest = useRef<DashboardSnapshot | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const mockVersion = useMockVersion();

  const load = useCallback(async (): Promise<void> => {
    if (inFlight.current) return;
    inFlight.current = true;
    setState((s) => ({ ...s, refreshing: true }));
    try {
      const data = await desktopApi.getDashboardSnapshot();
      latest.current = data;
      setState({ status: 'ready', data, error: null, refreshing: false, updatedAt: Date.now() });
    } catch (e) {
      const err = toError(e);
      setState((s) => ({ ...s, status: s.data ? 'ready' : 'error', error: err, refreshing: false }));
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    latest.current = null;
    setState({ status: 'loading', data: null, error: null, refreshing: false, updatedAt: null });

    const schedule = (): void => {
      window.clearTimeout(timer.current);
      if (cancelled || document.hidden) return;
      const u = latest.current?.summary.uploads;
      const active = u ? u.queued + u.uploading + u.retrying > 0 : false;
      timer.current = window.setTimeout(() => void load().then(schedule), active ? ACTIVE_POLL_MS : IDLE_POLL_MS);
    };
    const onVisibility = (): void => {
      window.clearTimeout(timer.current);
      if (!document.hidden) void load().then(schedule);
    };

    void load().then(schedule);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer.current);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [load, mockVersion]);

  const value = useMemo(() => ({ ...state, refresh: load }), [state, load]);
  return <DashboardContext.Provider value={value}>{children}</DashboardContext.Provider>;
}

export function useDashboard(): DashboardValue {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboard must be used inside <DashboardProvider>');
  return ctx;
}
