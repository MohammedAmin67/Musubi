import { FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';

interface Props {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  disabled?: boolean;
}

/**
 * Typed path entry. The approved API has no folder-picker capability, so Browse is shown as unavailable
 * rather than faked. The renderer also cannot verify that the folder exists.
 */
export function FolderPathField({ label, value, onChange, error, disabled }: Props) {
  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <Field label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder="C:\Users\<you>\Musubi Downloads" error={error} disabled={disabled} autoComplete="off" spellCheck={false} />
        </div>
        <Button className="mt-[1.65rem]" disabled icon={<FolderOpen size={15} />} aria-describedby="browse-note">Browse…</Button>
      </div>
      <p id="browse-note" className="mt-1.5 text-xs text-muted">The folder picker isn’t available in this build yet, so type the folder’s full path. This screen can’t create or check the folder.</p>
    </div>
  );
}
