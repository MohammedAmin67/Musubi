import { useEffect } from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { ErrorState } from '@/components/ui/States';
import { navigate, useRoute } from '@/hooks/useRoute';
import { AppShell } from '@/layouts/AppShell';
import { ActivityPage } from '@/pages/ActivityPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { SettingsPage } from '@/pages/SettingsPage';
import { OnboardingPage } from '@/pages/onboarding/OnboardingPage';
import { useSettings } from '@/state/SettingsProvider';
import { useUiState } from '@/state/UiStateProvider';

function Splash() {
  return (
    <div role="status" aria-label="Loading Musubi" className="grid h-full place-items-center text-muted">
      <LogoMark size={44} className="animate-pulse" />
    </div>
  );
}

export default function App() {
  const route = useRoute();
  const { status, settings, error, reload } = useSettings();
  const { onboardingSession } = useUiState();

  const inOnboarding = route.path.startsWith('/onboarding');
  // First run: no watch folder saved yet. A running onboarding session may finish even after the folder is saved.
  const needsOnboarding = settings !== null && settings.watchFolderPath === null;

  useEffect(() => {
    if (!settings) return;
    if (needsOnboarding && !inOnboarding) navigate('/onboarding/welcome', { replace: true });
    else if (!needsOnboarding && inOnboarding && !onboardingSession) navigate('/overview', { replace: true });
    else if (!needsOnboarding && !inOnboarding && !['/overview', '/activity', '/settings'].includes(route.path)) navigate('/overview', { replace: true });
  }, [settings, needsOnboarding, inOnboarding, onboardingSession, route.path]);

  if (status === 'loading' && !settings) return <Splash />;
  if (status === 'error' || !settings) {
    return (
      <div className="grid h-full place-items-center">
        <ErrorState error={error} title="Musubi couldn’t start" onRetry={() => void reload()} />
      </div>
    );
  }

  if (inOnboarding) return <OnboardingPage step={route.path.split('/')[2] ?? 'welcome'} />;
  if (needsOnboarding) return <Splash />;

  return (
    <AppShell>
      {route.path === '/activity' ? <ActivityPage /> : route.path === '/settings' ? <SettingsPage /> : <OverviewPage />}
    </AppShell>
  );
}
