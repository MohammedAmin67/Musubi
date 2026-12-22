import { Check } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { LogoMark } from '@/components/brand/LogoMark';
import { PreviewBanner } from '@/components/domain/PreviewControls';
import { isPreview } from '@/services/desktopApi';
import { useUiState } from '@/state/UiStateProvider';

export const STEPS = [
  { id: 'welcome', label: 'Welcome' },
  { id: 'folder', label: 'Folder' },
  { id: 'drive', label: 'Google Drive' },
  { id: 'ready', label: 'Ready' },
] as const;

export function OnboardingLayout({ step, children }: { step: (typeof STEPS)[number]['id']; children: ReactNode }) {
  const { beginOnboarding } = useUiState();
  useEffect(() => beginOnboarding(), [beginOnboarding]);
  const index = STEPS.findIndex((s) => s.id === step);

  return (
    <div className="flex h-full flex-col">
      {isPreview && <PreviewBanner />}
      <main className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-8 py-10">
        <div className="mb-8 flex items-center gap-3">
          <LogoMark size={30} />
          <span className="font-display text-2xl">Musubi</span>
          <span lang="ja" className="font-display text-base text-muted">結び</span>
        </div>

        <ol aria-label="Setup progress" className="mb-10 flex items-center gap-3 text-xs">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={i === index ? 'step' : undefined} className="flex items-center gap-3">
              <span className={`flex items-center gap-2 ${i === index ? 'text-fg' : 'text-muted'}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-full border text-[0.65rem] ${i < index ? 'border-accent bg-accent text-bg' : i === index ? 'border-accent text-accent' : 'border-line'}`}>
                  {i < index ? <Check size={11} strokeWidth={3} aria-label="completed" /> : i + 1}
                </span>
                {s.label}
              </span>
              {i < STEPS.length - 1 && <span aria-hidden="true" className="h-px w-8 bg-line" />}
            </li>
          ))}
        </ol>

        <div className="w-full max-w-xl">{children}</div>
      </main>
    </div>
  );
}
