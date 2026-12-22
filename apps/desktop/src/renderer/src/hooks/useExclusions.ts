import type { Exclusion, NewExclusion } from '@musubi/contracts';
import { useCallback, useEffect, useState } from 'react';
import { toError } from '@/lib/errors';
import { desktopApi } from '@/services/desktopApi';
import { useMockVersion } from './useMockVersion';

type Status = 'loading' | 'ready' | 'error';

export function useExclusions() {
  const [status, setStatus] = useState<Status>('loading');
  const [items, setItems] = useState<Exclusion[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const mockVersion = useMockVersion();

  const reload = useCallback(async () => {
    setStatus('loading');
    try {
      setItems(await desktopApi.getExclusions());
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

  const add = useCallback(async (input: NewExclusion): Promise<Exclusion> => {
    const created = await desktopApi.addExclusion(input);
    setItems((prev) => [...prev, created]);
    return created;
  }, []);

  const remove = useCallback(async (id: string): Promise<void> => {
    await desktopApi.removeExclusion({ id });
    setItems((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const setEnabled = useCallback(async (id: string, enabled: boolean): Promise<void> => {
    const updated = await desktopApi.setExclusionEnabled({ id, enabled });
    setItems((prev) => prev.map((e) => (e.id === id ? updated : e)));
  }, []);

  return { status, items, error, reload, add, remove, setEnabled };
}
