import type { Exclusion, NewExclusion } from '@musubi/contracts';
import { NewExclusionSchema } from '@musubi/contracts';
import { Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { relativeTime } from '@/lib/format';

type Kind = Exclusion['kind'];

const KIND_COPY: Record<Kind, { label: string; singular: string; placeholder: string; hint: string; empty: string }> = {
  extension: { label: 'Extensions', singular: 'extension', placeholder: '.tmp', hint: 'A dot followed by letters or numbers, for example .tmp or .part.', empty: 'No extensions are excluded.' },
  folder: { label: 'Folders', singular: 'folder', placeholder: 'C:\\Users\\you\\Musubi Downloads\\Games', hint: 'Type the full path of the folder. A folder picker isn’t available in this build yet.', empty: 'No folders are excluded.' },
  file: { label: 'Files', singular: 'file', placeholder: 'C:\\Users\\you\\Musubi Downloads\\notes.txt', hint: 'Type the full path of the file. A file picker isn’t available in this build yet.', empty: 'No individual files are excluded.' },
};

const label = (e: Exclusion): string => (e.kind === 'extension' ? e.extension : e.path);

function buildInput(kind: Kind, raw: string): NewExclusion {
  const value = raw.trim();
  if (kind === 'extension') return { kind, extension: value.startsWith('.') ? value : `.${value}` };
  return { kind, path: value };
}

interface Props {
  items: readonly Exclusion[];
  now: number;
  onAdd: (input: NewExclusion) => Promise<void>;
  onRemove: (e: Exclusion) => Promise<void>;
  onToggle: (e: Exclusion, enabled: boolean) => Promise<void>;
}

export function ExclusionList({ items, now, onAdd, onRemove, onToggle }: Props) {
  const [kind, setKind] = useState<Kind>('extension');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const shown = items.filter((i) => i.kind === kind);
  const copy = KIND_COPY[kind];
  const count = (k: Kind): number => items.filter((i) => i.kind === k).length;

  const submit = async (ev: FormEvent): Promise<void> => {
    ev.preventDefault();
    if (!value.trim()) return setError(`Enter ${kind === 'extension' ? 'an extension' : 'a path'} to exclude.`);
    const input = buildInput(kind, value);
    // Same schema the backend enforces, so the rules can never drift apart.
    if (!NewExclusionSchema.safeParse(input).success) {
      return setError(kind === 'extension' ? 'Use a dot followed by letters or numbers, for example .tmp.' : 'Enter a valid path.');
    }
    const text = input.kind === 'extension' ? input.extension : input.path;
    if (items.some((i) => i.kind === kind && label(i).toLowerCase() === text.toLowerCase())) return setError('That is already in the list.');
    setBusy(true);
    try {
      await onAdd(input);
      setValue('');
      setError(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <SegmentedControl
        ariaLabel="Exclusion type"
        value={kind}
        onChange={(k) => {
          setKind(k);
          setError(null);
          setValue('');
        }}
        options={(['extension', 'folder', 'file'] as const).map((k) => ({ value: k, label: KIND_COPY[k].label, count: count(k) }))}
      />

      {shown.length === 0 ? (
        <p className="mt-4 rounded-lg border border-dashed border-line px-4 py-6 text-center text-sm text-muted">{copy.empty}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line">
          {shown.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className={`selectable truncate text-sm ${e.enabled ? '' : 'text-muted line-through'}`} title={label(e)}>{label(e)}</p>
                <p className="text-xs text-muted">{e.enabled ? 'Excluded' : 'Paused, so this is backed up'} · added {relativeTime(e.createdAt, now)}</p>
              </div>
              <Switch checked={e.enabled} onChange={(v) => void onToggle(e, v)} aria-label={`Exclude ${label(e)}`} />
              <button type="button" onClick={() => void onRemove(e)} aria-label={`Remove ${label(e)}`} className="grid h-8 w-8 place-items-center rounded-md text-muted hover:bg-danger/10 hover:text-danger">
                <Trash2 size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={(e) => void submit(e)} className="mt-4 flex items-start gap-2" noValidate>
        <div className="flex-1">
          <Field label={`Add ${copy.singular} exclusion`} hideLabel value={value} onChange={(e) => setValue(e.target.value)} placeholder={copy.placeholder} hint={copy.hint} error={error} autoComplete="off" spellCheck={false} />
        </div>
        <Button type="submit" loading={busy} icon={<Plus size={16} />}>Add</Button>
      </form>
    </div>
  );
}
