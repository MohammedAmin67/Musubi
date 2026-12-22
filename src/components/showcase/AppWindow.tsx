import { Activity, Check, Cloud, FileText, HardDrive, LayoutDashboard, Minus, Settings, Square, X } from 'lucide-react';
import { LogoMark } from '@/components/brand/LogoMark';

/**
 * An illustrative Musubi window with SAMPLE data. Panels are stacked in one cell and
 * crossfaded by the showcase timeline. Only the first panel is visible by default, which is
 * also the complete static state for reduced motion.
 */

const NAV = [
  { label: 'Overview', Icon: LayoutDashboard },
  { label: 'Storage', Icon: HardDrive },
  { label: 'Activity', Icon: Activity },
  { label: 'Settings', Icon: Settings },
] as const;

const hidden = 'invisible opacity-0';
const track = 'block h-1.5 w-full overflow-hidden rounded-full bg-line';
const fill = 'block h-full origin-left rounded-full bg-accent';

function PanelTitle({ children }: { children: string }) {
  return <h3 className="mb-5 font-display text-2xl">{children}</h3>;
}

function Overview() {
  const stats = [
    { label: 'Backed up today', value: '14' },
    { label: 'Waiting', value: '0' },
    { label: 'Last upload', value: '2 min ago' },
  ];
  return (
    <>
      <PanelTitle>Overview</PanelTitle>
      <div className="flex items-center gap-2 text-sm">
        <Cloud size={16} strokeWidth={1.25} className="text-accent" />
        <span>Google Drive</span>
        <span className="rounded-full border border-line px-2 py-0.5 text-xs text-accent">Connected</span>
      </div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} data-ov-stat className="rounded-lg border border-line p-3">
            <p className="text-lg tabular-nums md:text-xl">{s.value}</p>
            <p className="mt-1 text-[0.7rem] text-muted md:text-xs">{s.label}</p>
          </div>
        ))}
      </div>
      <p className="mt-6 text-xs text-muted md:text-sm">Watching C:\Users\You\Musubi Downloads for new downloads.</p>
    </>
  );
}

function Storage() {
  const rows = [
    { label: 'Images', size: '1.4 GB', w: '44%' },
    { label: 'Documents', size: '0.9 GB', w: '28%' },
    { label: 'Everything else', size: '0.9 GB', w: '28%' },
  ];
  return (
    <>
      <PanelTitle>Storage</PanelTitle>
      <p className="text-sm text-muted">Allocation for backups</p>
      <p className="mt-1 text-2xl tabular-nums md:text-3xl">
        3.2 GB <span className="text-base text-muted">of 10 GB</span>
      </p>
      <span className={`${track} mt-4`}>
        <span data-store-fill className={`${fill} w-[32%]`} />
      </span>
      <ul className="mt-6 space-y-3 text-xs md:text-sm">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3">
            <span className="w-28 shrink-0">{r.label}</span>
            <span className={track}>
              <span data-store-row className={`${fill} opacity-70`} style={{ width: r.w }} />
            </span>
            <span className="w-14 shrink-0 text-right text-muted tabular-nums">{r.size}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function ActivityPanel() {
  const rows = [
    { name: 'invoice_2026.pdf', status: 'Uploaded', w: '100%' },
    { name: 'wallpaper_4k.jpg', status: 'Uploaded', w: '100%' },
    { name: 'Setup_x64.exe', status: 'Uploaded', w: '100%' },
    { name: 'lecture-04.mp4', status: 'Uploading', w: '64%' },
  ];
  return (
    <>
      <PanelTitle>Upload activity</PanelTitle>
      <ul className="space-y-4 text-xs md:text-sm">
        {rows.map((r) => (
          <li key={r.name}>
            <div className="flex items-center justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2">
                <FileText size={14} strokeWidth={1.25} className="shrink-0 text-accent" />
                <span className="truncate">{r.name}</span>
              </span>
              <span className={`flex shrink-0 items-center gap-1 ${r.status === 'Uploaded' ? 'text-muted' : 'text-accent'}`}>
                {r.status === 'Uploaded' && <Check size={12} strokeWidth={1.75} />}
                {r.status}
              </span>
            </div>
            <span className={`${track} mt-2`}>
              <span data-act-bar className={fill} style={{ width: r.w }} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function SettingsPanel() {
  const excluded = ['Game downloads', 'Installers', 'Temporary files'];
  return (
    <>
      <PanelTitle>Settings</PanelTitle>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm">Deletion Sync</p>
          <p className="mt-1 max-w-xs text-xs text-muted md:text-sm">When you delete a file on this PC, also remove its copy from Google Drive.</p>
        </div>
        <span className="relative mt-1 block h-5 w-11 shrink-0 rounded-full border border-line bg-surface">
          <span data-toggle-on className="absolute inset-0 rounded-full bg-accent/30 opacity-0" />
          <span data-toggle-thumb className="absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-fg" />
        </span>
      </div>
      <p className="mb-3 mt-7 text-sm">Excluded from backup</p>
      <ul className="space-y-2 text-xs md:text-sm">
        {excluded.map((e) => (
          <li key={e} data-ex-row className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
            <span>{e}</span>
            <X size={14} strokeWidth={1.25} className="text-muted" />
          </li>
        ))}
      </ul>
    </>
  );
}

export function AppWindow() {
  const panels = [<Overview key="o" />, <Storage key="s" />, <ActivityPanel key="a" />, <SettingsPanel key="t" />];
  return (
    <div
      data-window
      role="img"
      aria-label="Illustrative Musubi app window with sample data, showing the overview dashboard"
      className="relative h-[24rem] w-[calc(100vw-2rem)] max-w-[60rem] overflow-hidden rounded-xl border border-line bg-bg shadow-[0_40px_120px_-30px_rgb(0_0_0/0.6)] md:h-[29rem]"
    >
      <div className="flex h-9 items-center justify-between border-b border-line bg-surface px-3 text-xs text-muted">
        <span className="flex items-center gap-2">
          <LogoMark size={14} strokeWidth={3} />
          Musubi
        </span>
        <span className="flex items-center gap-3">
          <Minus size={12} strokeWidth={1.5} />
          <Square size={10} strokeWidth={1.5} />
          <X size={12} strokeWidth={1.5} />
        </span>
      </div>

      <div className="flex h-[calc(100%-2.25rem)]">
        <ul className="flex w-12 shrink-0 flex-col gap-1 border-r border-line bg-surface/60 p-2 md:w-44">
          {NAV.map(({ label, Icon }, i) => (
            <li key={label} className="relative flex items-center gap-3 rounded-md px-2 py-2 text-sm text-muted">
              <span data-nav-hl className={`absolute inset-0 rounded-md bg-accent/15 ${i === 0 ? '' : hidden}`} />
              <Icon size={16} strokeWidth={1.25} className="relative shrink-0" />
              <span className="relative hidden md:inline">{label}</span>
            </li>
          ))}
        </ul>

        <div className="relative min-w-0 flex-1 p-5 md:p-8">
          {panels.map((p, i) => (
            <div key={i} data-panel className={`absolute inset-0 p-5 md:p-8 ${i === 0 ? '' : hidden}`}>
              {p}
            </div>
          ))}
        </div>
      </div>

      <span data-sweep className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-fg/10 to-transparent opacity-0" />
    </div>
  );
}
