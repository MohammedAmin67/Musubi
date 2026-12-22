import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMockVersion } from '@/hooks/useMockVersion';

/**
 * UI-only state that is NOT part of the approved API contract:
 * the onboarding session, the folder the user typed, and the *preview-only* fake Drive connection.
 * Nothing here is persisted or sent anywhere.
 */
export type PreviewDriveState = 'idle' | 'connecting' | 'connected';

interface UiState {
  onboardingSession: boolean;
  folderDraft: string;
  previewDrive: PreviewDriveState;
  beginOnboarding: () => void;
  endOnboarding: () => void;
  setFolderDraft: (v: string) => void;
  simulateDriveConnect: () => void;
}

const UiContext = createContext<UiState | null>(null);

export function UiStateProvider({ children }: { children: ReactNode }) {
  const [onboardingSession, setSession] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [previewDrive, setPreviewDrive] = useState<PreviewDriveState>('idle');
  const mockVersion = useMockVersion();

  // Switching the preview scenario starts a clean session.
  useEffect(() => {
    setSession(false);
    setFolderDraft('');
    setPreviewDrive('idle');
  }, [mockVersion]);

  const beginOnboarding = useCallback(() => setSession(true), []);
  const endOnboarding = useCallback(() => setSession(false), []);
  const simulateDriveConnect = useCallback(() => {
    setPreviewDrive('connecting');
    window.setTimeout(() => setPreviewDrive('connected'), 1_600);
  }, []);

  const value = useMemo(
    () => ({ onboardingSession, folderDraft, previewDrive, beginOnboarding, endOnboarding, setFolderDraft, simulateDriveConnect }),
    [onboardingSession, folderDraft, previewDrive, beginOnboarding, endOnboarding, simulateDriveConnect],
  );
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUiState(): UiState {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUiState must be used inside <UiStateProvider>');
  return ctx;
}
