import type { DriveConnection } from '@musubi/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toError } from '@/lib/errors';
import { desktopApi } from '@/services/desktopApi';

export type GoogleDriveAction = 'connect' | 'cancel' | 'disconnect' | null;

interface GoogleDriveConnectionOptions {
  initialConnection?: DriveConnection;
  refreshDashboard: () => Promise<void>;
}

export function useGoogleDriveConnection({
  initialConnection,
  refreshDashboard,
}: GoogleDriveConnectionOptions) {
  const [connection, setConnection] = useState<DriveConnection | null>(initialConnection ?? null);
  const [action, setAction] = useState<GoogleDriveAction>(null);
  const [error, setError] = useState<Error | null>(null);
  const connectionRef = useRef<DriveConnection | null>(initialConnection ?? null);
  const actionRef = useRef<GoogleDriveAction>(null);
  const connectInFlight = useRef(false);
  const operation = useRef(0);

  const updateConnection = useCallback((next: DriveConnection): void => {
    connectionRef.current = next;
    setConnection(next);
  }, []);

  useEffect(() => {
    if (initialConnection) {
      if (actionRef.current === null) updateConnection(initialConnection);
      return;
    }

    let active = true;
    void desktopApi.getGoogleDriveConnection().then(
      (next) => {
        if (active && actionRef.current === null) updateConnection(next);
      },
      (cause: unknown) => {
        if (active) {
          setError(toError(cause));
          updateConnection({ state: 'error', lastCheckedAt: null });
        }
      },
    );
    return () => {
      active = false;
    };
  }, [initialConnection?.state, initialConnection?.lastCheckedAt, initialConnection, updateConnection]);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      await refreshDashboard();
    } catch (cause) {
      setError((current) => current ?? toError(cause));
    }
  }, [refreshDashboard]);

  const connect = useCallback(async (): Promise<void> => {
    if (connectInFlight.current || actionRef.current !== null || connectionRef.current?.state === 'connecting') return;
    connectInFlight.current = true;
    const currentOperation = ++operation.current;
    actionRef.current = 'connect';
    setAction('connect');
    setError(null);
    updateConnection({ state: 'connecting', lastCheckedAt: null });
    try {
      const next = await desktopApi.connectGoogleDrive();
      if (operation.current === currentOperation) updateConnection(next);
    } catch (cause) {
      if (operation.current === currentOperation) {
        setError(toError(cause));
        updateConnection({ state: 'error', lastCheckedAt: connectionRef.current?.lastCheckedAt ?? null });
      }
    } finally {
      connectInFlight.current = false;
      if (operation.current === currentOperation) {
        actionRef.current = null;
        setAction(null);
      }
      await refresh();
    }
  }, [refresh, updateConnection]);

  const cancel = useCallback(async (): Promise<void> => {
    if (connectionRef.current?.state !== 'connecting' || actionRef.current === 'cancel') return;
    const currentOperation = ++operation.current;
    actionRef.current = 'cancel';
    setAction('cancel');
    setError(null);
    try {
      updateConnection(await desktopApi.cancelGoogleDriveAuthorization());
    } catch (cause) {
      setError(toError(cause));
    } finally {
      if (operation.current === currentOperation) {
        actionRef.current = null;
        setAction(null);
      }
      await refresh();
    }
  }, [refresh, updateConnection]);

  const disconnect = useCallback(async (): Promise<void> => {
    if (actionRef.current !== null) return;
    const currentOperation = ++operation.current;
    actionRef.current = 'disconnect';
    setAction('disconnect');
    setError(null);
    try {
      updateConnection(await desktopApi.disconnectGoogleDrive());
    } catch (cause) {
      setError(toError(cause));
    } finally {
      if (operation.current === currentOperation) {
        actionRef.current = null;
        setAction(null);
      }
      await refresh();
    }
  }, [refresh, updateConnection]);

  return { connection, action, error, connect, cancel, disconnect };
}
