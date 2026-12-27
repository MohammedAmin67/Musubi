import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useMockVersion } from '@/hooks/useMockVersion';

/**
 * UI-only state that is NOT part of the approved API contract:
 * the onboarding session and the folder the user typed. Nothing here is persisted or sent anywhere.
 */
interface UiState {
  onboardingSession: boolean;
  folderDraft: string;
  beginOnboarding: () => void;
  endOnboarding: () => void;
  setFolderDraft: (v: string) => void;
}

const UiContext = createContext<UiState | null>(null);

export function UiStateProvider({ children }: { children: ReactNode }) {
  const [onboardingSession, setSession] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const mockVersion = useMockVersion();

  // Switching the preview scenario starts a clean session.
  useEffect(() => {
    setSession(false);
    setFolderDraft('');
  }, [mockVersion]);

  const beginOnboarding = useCallback(() => setSession(true), []);
  const endOnboarding = useCallback(() => setSession(false), []);

  const value = useMemo(
    () => ({ onboardingSession, folderDraft, beginOnboarding, endOnboarding, setFolderDraft }),
    [onboardingSession, folderDraft, beginOnboarding, endOnboarding],
  );
  return <UiContext.Provider value={value}>{children}</UiContext.Provider>;
}

export function useUiState(): UiState {
  const ctx = useContext(UiContext);
  if (!ctx) throw new Error('useUiState must be used inside <UiStateProvider>');
  return ctx;
}
