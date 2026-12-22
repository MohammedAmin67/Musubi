import { FlaskConical } from 'lucide-react';
import { useState, useSyncExternalStore } from 'react';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { mockController } from '@/services/mock/mockDesktopApi';
import { SCENARIOS } from '@/services/mock/scenarios';

/** Persistent honesty banner: shown whenever the renderer is running on the in-memory mock. */
export function PreviewBanner() {
  return (
    <Banner tone="preview" className="rounded-none border-x-0 border-t-0 py-2">
      <span className="font-medium text-fg">Preview mode.</span>{' '}
      <span className="text-muted">You’re looking at sample data. This window isn’t connected to Musubi’s background service, Google Drive or your files yet.</span>
    </Banner>
  );
}

export function PreviewControls() {
  const [open, setOpen] = useState(false);
  const scenario = useSyncExternalStore(mockController.subscribe, mockController.getScenario);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-xs text-accent hover:bg-accent/15"
      >
        <FlaskConical size={12} aria-hidden="true" />
        Preview data
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Preview data" description="Choose a sample situation to see how the interface behaves. Nothing here is real, and nothing leaves this window." footer={<Button variant="primary" onClick={() => setOpen(false)}>Done</Button>}>
        <fieldset>
          <legend className="sr-only">Sample situation</legend>
          <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
            {SCENARIOS.map((s) => (
              <label key={s.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2 ${scenario === s.id ? 'border-accent/50 bg-accent/10' : 'border-transparent hover:bg-fg/5'}`}>
                <input type="radio" name="scenario" className="mt-1 accent-[rgb(var(--accent))]" checked={scenario === s.id} onChange={() => mockController.setScenario(s.id)} />
                <span>
                  <span className="block font-medium">{s.label}</span>
                  <span className="block text-xs text-muted">{s.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </Dialog>
    </>
  );
}
