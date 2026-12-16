import { Archive, FileText, Film, Image, Package } from 'lucide-react';
import type { FileKind } from '@/data/files';

const icons = { doc: FileText, image: Image, installer: Package, archive: Archive, video: Film } as const;

interface FileChipProps {
  name: string;
  kind: FileKind;
  /** Depth 0.6 to 1.3: nearer files render larger. */
  depth: number;
}

/** A single download, drawn as a quiet outlined tile. Sizing is em-based so depth scales everything. */
export function FileChip({ name, kind, depth }: FileChipProps) {
  const Icon = icons[kind];
  return (
    <div
      className="flex -translate-x-1/2 -translate-y-1/2 items-center gap-[0.7em] whitespace-nowrap rounded-[0.55em] border border-line bg-surface/70 px-[1em] py-[0.7em] text-fg"
      style={{ fontSize: `${10.5 + depth * 3}px` }}
    >
      <Icon size="1.35em" strokeWidth={1.25} className="text-accent" aria-hidden="true" />
      <span>{name}</span>
    </div>
  );
}
