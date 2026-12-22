import { Activity, LayoutDashboard, Moon, Settings, Sun } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { PreviewBanner, PreviewControls } from '@/components/domain/PreviewControls';
import { DRIVE_STATE_LABEL } from '@/components/domain/statusMeta';
import { navigate, useRoute } from '@/hooks/useRoute';
import { useTheme } from '@/hooks/useTheme';
import { isPreview } from '@/services/desktopApi';
import { DashboardProvider, useDashboard } from '@/state/DashboardProvider';

const NAV = [
  { path: '/overview', label: 'Overview', Icon: LayoutDashboard, key: '1' },
  { path: '/activity', label: 'Activity', Icon: Activity, key: '2' },
  { path: '/settings', label: 'Settings', Icon: Settings, key: '3' },
] as const;

function Sidebar() {
  const { path } = useRoute();
  const { theme, toggle } = useTheme();
  const links = useRef<(HTMLAnchorElement | null)[]>([]);

  const onKey = (e: KeyboardEvent, i: number): void => {
    const dir = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    links.current[(i + dir + NAV.length) % NAV.length]?.focus();
  };

  return (
    <nav aria-label="Main" className="flex w-56 shrink-0 flex-col border-r border-line bg-surface/40 px-3 py-4 max-[999px]:w-16 max-[999px]:items-center max-[999px]:px-2">
      <div className="mb-6 flex items-center gap-3 px-2">
        <LogoMark size={26} />
        <span className="font-display text-xl max-[999px]:hidden">Musubi</span>
      </div>
      <ul className="flex flex-col gap-1">
        {NAV.map(({ path: to, label, Icon, key }, i) => {
          const current = path === to;
          return (
            <li key={to}>
              <a
                ref={(el) => {
                  links.current[i] = el;
                }}
                href={`#${to}`}
                aria-current={current ? 'page' : undefined}
                aria-label={label}
                title={`${label} (Ctrl+${key})`}
                onKeyDown={(e) => onKey(e, i)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors max-[999px]:justify-center ${current ? 'bg-accent/15 text-fg' : 'text-muted hover:bg-fg/5 hover:text-fg'}`}
              >
                <Icon size={17} strokeWidth={1.5} aria-hidden="true" />
                <span className="max-[999px]:hidden">{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={toggle}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="mt-auto flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted hover:bg-fg/5 hover:text-fg max-[999px]:justify-center"
      >
        {theme === 'dark' ? <Sun size={17} strokeWidth={1.5} /> : <Moon size={17} strokeWidth={1.5} />}
        <span className="max-[999px]:hidden">{theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
      </button>
    </nav>
  );
}

function StatusBar() {
  const { data } = useDashboard();
  const state = data?.driveConnection.state;
  const dot = state === 'connected' ? 'bg-accent' : state === 'connecting' ? 'bg-accent/60' : state === 'reauth-required' ? 'bg-warn' : state ? 'bg-danger' : 'bg-muted';
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between border-t border-line bg-surface/40 px-4 text-xs text-muted">
      <span className="flex items-center gap-2">
        <span aria-hidden="true" className={`h-2 w-2 rounded-full ${dot}`} />
        Google Drive: {state ? DRIVE_STATE_LABEL[state] : 'Checking…'}
      </span>
      {isPreview && <PreviewControls />}
    </footer>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { path } = useRoute();
  const first = useRef(true);

  // Document title, and move focus to the page heading after navigation (not on first load).
  useEffect(() => {
    document.title = 'Musubi';
    if (first.current) {
      first.current = false;
      return;
    }
    document.querySelector<HTMLElement>('[data-page-heading]')?.focus({ preventScroll: true });
  }, [path]);

  // Ctrl/Cmd + 1..3 jump between screens.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      const target = NAV.find((n) => n.key === e.key);
      if (target) {
        e.preventDefault();
        navigate(target.path);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="flex h-full flex-col">
      <a href="#main" onClick={(e) => { e.preventDefault(); document.querySelector<HTMLElement>('[data-page-heading]')?.focus(); }} className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-fg focus:px-3 focus:py-2 focus:text-bg">
        Skip to content
      </a>
      {isPreview && <PreviewBanner />}
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main id="main" className="min-w-0 flex-1 overflow-y-auto">
          <div className="mx-auto max-w-5xl px-8 py-8">{children}</div>
        </main>
      </div>
      <StatusBar />
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <DashboardProvider>
      <Frame>{children}</Frame>
    </DashboardProvider>
  );
}
