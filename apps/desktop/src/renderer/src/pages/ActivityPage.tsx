import type { UploadStatus } from '@musubi/contracts';
import { Inbox, SearchX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityTable } from '@/components/domain/ActivityTable';
import { Banner } from '@/components/ui/Banner';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { PageHeader } from '@/components/ui/PageHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { EmptyState, ErrorState, Skeleton } from '@/components/ui/States';
import { useNow } from '@/hooks/useNow';
import { useRoute } from '@/hooks/useRoute';
import { useDashboard } from '@/state/DashboardProvider';

type Filter = 'all' | UploadStatus;
const FILTERS: readonly { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'uploading', label: 'Uploading' },
  { value: 'queued', label: 'Queued' },
  { value: 'retrying', label: 'Retrying' },
  { value: 'failed', label: 'Failed' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];
const isFilter = (v: string | null): v is Filter => FILTERS.some((f) => f.value === v);

export function ActivityPage() {
  const dash = useDashboard();
  const route = useRoute();
  const [filter, setFilter] = useState<Filter>(() => {
    const q = route.params.get('status');
    return isFilter(q) ? q : 'all';
  });
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);

  // Links from the Overview (e.g. #/activity?status=failed) set the filter.
  useEffect(() => {
    const q = route.params.get('status');
    if (isFilter(q)) setFilter(q);
  }, [route.params]);

  // "/" focuses search, like most desktop list views.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const t = e.target as HTMLElement | null;
      if (e.key === '/' && t?.tagName !== 'INPUT' && t?.tagName !== 'TEXTAREA') {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const uploads = dash.data?.recentUploads ?? [];
  const retrying = uploads.some((u) => u.status === 'retrying');
  const now = useNow(retrying ? 1_000 : 15_000);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: uploads.length, queued: 0, uploading: 0, retrying: 0, completed: 0, failed: 0, cancelled: 0 };
    uploads.forEach((u) => (c[u.status] += 1));
    return c;
  }, [uploads]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return uploads.filter((u) => (filter === 'all' || u.status === filter) && (!q || u.fileName.toLowerCase().includes(q)));
  }, [uploads, filter, query]);

  const header = <PageHeader title="Activity" subtitle="Recent uploads reported by Musubi" />;
  if (dash.status === 'loading') return <>{header}<div aria-busy="true" aria-label="Loading activity" className="flex flex-col gap-2"><Skeleton className="h-10" /><Skeleton className="h-64" /></div></>;
  if (dash.status === 'error' || !dash.data) return <>{header}<ErrorState error={dash.error} onRetry={() => void dash.refresh()} title="Couldn’t load activity" /></>;

  const state = dash.data.driveConnection.state;

  return (
    <>
      {header}
      <div className="flex flex-col gap-4">
        {state !== 'connected' && (
          <Banner tone={state === 'error' ? 'danger' : 'warn'} title="Google Drive isn’t connected right now">
            Uploads that are waiting will stay queued until the connection is restored.
          </Banner>
        )}
        {dash.error && <Banner tone="warn" title="Couldn’t refresh just now" action={<Button onClick={() => void dash.refresh()}>Retry</Button>}>Showing the last information Musubi received.</Banner>}

        {uploads.length === 0 ? (
          <div className="rounded-xl border border-line">
            <EmptyState icon={<Inbox size={30} strokeWidth={1.25} />} title="No upload history yet">
              Uploads appear here as soon as Musubi starts backing up files from your Musubi Downloads folder.
            </EmptyState>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <div className="w-64">
                <Field ref={search} label="Search files" hideLabel type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by file name   ( / )" autoComplete="off" />
              </div>
              <SegmentedControl ariaLabel="Filter by status" value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ ...f, count: counts[f.value] }))} />
            </div>
            {visible.length === 0 ? (
              <div className="rounded-xl border border-line">
                <EmptyState icon={<SearchX size={30} strokeWidth={1.25} />} title="No matching uploads" action={<Button onClick={() => { setFilter('all'); setQuery(''); }}>Clear filters</Button>}>
                  Nothing in the recent uploads matches your search or filter.
                </EmptyState>
              </div>
            ) : (
              <ActivityTable uploads={visible} now={now} />
            )}
            <p className="text-xs text-muted" aria-live="polite">
              Showing {visible.length} of {uploads.length} recent uploads. Musubi reports recent uploads only; older history isn’t available here.
            </p>
          </>
        )}
      </div>
    </>
  );
}
