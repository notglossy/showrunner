import Link from 'next/link';

import { ScreenThumbnail } from '@/components/screen-thumbnail';
import { TimeAgo } from '@/components/time-ago';
import { Badge, Empty, PageHeader } from '@/components/ui';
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

export default async function ScreensPage() {
  await requireAdminPage('/screens');
  const all = listScreenLibrary();
  const screens = visibleScreens(all, getHideBuiltinScreens());
  const hidden = all.length - screens.length;
  const sample = samplePayload();
  const css = designCss();
  return (
    <>
      <PageHeader title="Screens">
        <Link
          href="/screens/new"
          className="ui-label bg-signal hover:bg-ink hover:text-signal-tint inline-flex h-10 items-center rounded px-5 text-white"
        >
          New screen
        </Link>
      </PageHeader>
      {hidden > 0 && (
        <p className="text-subtle mb-3 text-sm">
          {hidden} built-in {hidden === 1 ? 'screen' : 'screens'} hidden. Show them in{' '}
          <Link href="/settings" className="text-ink underline underline-offset-2">
            Settings
          </Link>
          .
        </p>
      )}
      {screens.length === 0 ? (
        <Empty>No screens yet.</Empty>
      ) : (
        <div>
          <div
            aria-hidden="true"
            className={`ui-caption border-divider text-subtle hidden border-b pb-2 ${columns}`}
          >
            <span>Name</span>
            <span>Source</span>
            <span>Used by</span>
            <span>Updated</span>
          </div>
          <ul className="divide-divider divide-y">
            {screens.map((s) => {
              const meta = sourceMeta[s.source];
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
                      <Link
                        href={`/screens/${s.id}`}
                        className="text-ink inline-block max-w-full font-medium break-words underline-offset-2 after:absolute after:inset-0 hover:underline"
                      >
                        {s.name}
                      </Link>
                      {s.description && (
                        <p className="text-subtle mt-0.5 text-xs break-words">{s.description}</p>
                      )}
                    </div>
                  </div>
                  <dl className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs lg:contents">
                    <div className="flex min-w-0 items-center">
                      <dt className="sr-only">Source</dt>
                      <dd className="flex flex-wrap items-center lg:text-sm">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                      </dd>
                    </div>
                    <div className="flex min-w-0 items-center">
                      <dt className="sr-only">Used by</dt>
                      <dd className="text-subtle break-words lg:text-sm">
                        {formatScreenUsage(s.displayCount, s.playlistCount)}
                      </dd>
                    </div>
                    <div className="flex min-w-0 items-center">
                      <dt className="sr-only">Updated</dt>
                      <dd className="text-subtle break-words lg:text-sm">
                        <TimeAgo iso={s.updatedAt.toISOString()} />
                      </dd>
                    </div>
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
