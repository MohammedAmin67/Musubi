import type { Settings, SettingsPatch } from '@musubi/contracts';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useMockVersion } from '@/hooks/useMockVersion';
import { toError } from '@/lib/errors';
import { desktopApi } from '@/services/desktopApi';
import { useToast } from './ToastProvider';

type Status = 'loading' | 'ready' | 'error';

interface SettingsValue {
  status: Status;
  settings: Settings | null;
  error: Error | null;
  reload: () => Promise<void>;
  /** Optimistic update; rolls back and reports on failure. Resolves true on success. */
  update: (patch: SettingsPatch) => Promise<boolean>;
}
const SettingsContext = createContext<SettingsValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const current = useRef<Settings | null>(null);
  const mockVersion = useMockVersion();
  const { notify } = useToast();

  const reload = useCallback(async () => {
    setStatus('loading');
    try {
      const s = await desktopApi.getSettings();
      current.current = s;
      setSettings(s);
      setError(null);
      setStatus('ready');
    } catch (e) {
      setError(toError(e));
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, mockVersion]);

  const update = useCallback(
    async (patch: SettingsPatch): Promise<boolean> => {
      const before = current.current;
      if (before) {
        const optimistic = { ...before, ...patch };
        current.current = optimistic;
        setSettings(optimistic);
      }
      try {
        const saved = await desktopApi.updateSettings(patch);
        current.current = saved;
        setSettings(saved);
        return true;
      } catch (e) {
        if (before) {
          current.current = before;
          setSettings(before);
        }
        notify(`Couldn't save the setting. ${toError(e).message}`, 'danger');
        return false;
      }
    },
    [notify],
  );

  const value = useMemo(() => ({ status, settings, error, reload, update }), [status, settings, error, reload, update]);
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}
