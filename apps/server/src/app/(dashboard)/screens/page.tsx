import Link from 'next/link';

import { RecordLink } from '@/components/record-link';
import { parseScreenLibraryView, screenLibraryViewHref } from '@/components/screen-library';
import { ScreenThumbnail } from '@/components/screen-thumbnail';
import { TimeAgo } from '@/components/time-ago';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { SegmentedControl, viewChoiceClass } from '@/components/view-selection';
import { requireAdminPage } from '@/lib/auth/session';
import { designCss } from '@/lib/design/css';
import { samplePayload } from '@/lib/providers/sample';
import { formatScreenUsage, listScreenLibrary } from '@/lib/screens/library';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

const columns = 'lg:grid lg:grid-cols-[minmax(0,1fr)_6.5rem_11rem_7rem] lg:gap-x-3';

const sourceMeta = {
  builtin: { label: 'Built-in', tone: 'gray' },
  ai: { label: 'AI', tone: 'blue' },
  user: { label: 'User', tone: 'green' },
} as const;

export default async function ScreensPage({ searchParams }: PageProps<'/screens'>) {
  await requireAdminPage('/screens');
  const view = parseScreenLibraryView((await searchParams).view);
  const all = listScreenLibrary();
  const screens = visibleScreens(all, getHideBuiltinScreens());
  const hidden = all.length - screens.length;
  const sample = samplePayload();
  const css = designCss();
  const metaItems = (s: (typeof screens)[number]) => {
    const meta = sourceMeta[s.source];
    return (
      <>
        <div className="flex min-w-0 items-center">
          <dt className="sr-only">Source</dt>
          <dd className="flex flex-wrap items-center">
            <Badge tone={meta.tone}>{meta.label}</Badge>
          </dd>
        </div>
        <div className="flex min-w-0 items-center">
          <dt className="sr-only">Used by</dt>
          <dd className="break-words text-subtle">
            {formatScreenUsage(s.displayCount, s.playlistCount)}
          </dd>
        </div>
        <div className="flex min-w-0 items-center">
          <dt className="sr-only">Updated</dt>
          <dd className="break-words text-subtle">
            <TimeAgo iso={s.updatedAt.toISOString()} />
          </dd>
        </div>
      </>
    );
  };
  return (
    <>
      <PageHeader title="Screens">
        {screens.length > 0 && (
          <SegmentedControl label="Screen layout">
            {(['list', 'grid'] as const).map((option) => {
              const selected = view === option;
              return (
                <Link
                  key={option}
                  href={screenLibraryViewHref(option)}
                  scroll={false}
                  aria-current={selected ? 'page' : undefined}
                  className={`inline-flex min-h-9 items-center justify-center rounded px-3 ui-label ${viewChoiceClass(selected)}`}
                >
                  {option === 'list' ? 'List' : 'Grid'}
                </Link>
              );
            })}
          </SegmentedControl>
        )}
        <Link
          href="/screens/new"
          className="inline-flex h-10 items-center rounded bg-signal px-5 ui-label text-white hover:bg-ink hover:text-signal-tint"
        >
          Add screen
        </Link>
      </PageHeader>
      {hidden > 0 && (
        <p className="mb-3 text-sm text-subtle">
          {hidden} built-in {hidden === 1 ? 'screen' : 'screens'} hidden. Show them in{' '}
          <Link href="/settings" className="text-ink underline underline-offset-2">
            Settings
          </Link>
          .
        </p>
      )}
      {screens.length === 0 ? (
        <Empty>No screens yet.</Empty>
      ) : view === 'grid' ? (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
          {screens.map((s) => (
            <li
              key={s.id}
              className="flex min-w-0 flex-col rounded border border-divider bg-ground p-3"
            >
              <div className="relative">
                <div
                  className="aspect-[16/10] w-full overflow-hidden rounded border border-divider bg-well"
                  aria-hidden="true"
                >
                  <ScreenThumbnail html={s.html} sample={sample} designCss={css} />
                </div>
                <div className="mt-3 min-w-0">
                  <RecordLink href={`/screens/${s.id}`} stretched>
                    {s.name}
                  </RecordLink>
                  {s.description && (
                    <p className="mt-1 text-xs break-words text-subtle">{s.description}</p>
                  )}
                </div>
              </div>
              <dl className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-3 text-xs">
                {metaItems(s)}
              </dl>
            </li>
          ))}
        </ul>
      ) : (
        <div>
          <div
            aria-hidden="true"
            className={`hidden border-b border-divider pb-2 ui-caption text-subtle ${columns}`}
          >
            <span>Name</span>
            <span>Source</span>
            <span>Used by</span>
            <span>Updated</span>
          </div>
          <ul className="divide-y divide-divider">
            {screens.map((s) => {
              return (
                <li
                  key={s.id}
                  className={`min-w-0 py-3.5 max-lg:first:pt-0 lg:items-center lg:py-2.5 lg:text-sm ${columns}`}
                >
                  <div className="relative flex min-w-0 items-center gap-3">
                    <div
                      className="h-[45px] w-[72px] shrink-0 overflow-hidden sm:h-[55px] sm:w-[88px]"
                      aria-hidden="true"
                    >
                      <ScreenThumbnail html={s.html} sample={sample} designCss={css} />
                    </div>
                    <div className="min-w-0">
                      <RecordLink href={`/screens/${s.id}`} stretched>
                        {s.name}
                      </RecordLink>
                      {s.description && (
                        <p className="mt-0.5 text-xs break-words text-subtle">{s.description}</p>
                      )}
                    </div>
                  </div>
                  <dl className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs lg:contents">
                    {metaItems(s)}
                  </dl>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
