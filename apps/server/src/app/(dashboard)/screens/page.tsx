import Link from 'next/link';

import { TimeAgo } from '@/components/time-ago';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { bytes } from '@/lib/client/format';
import { isReadOnlyScreen } from '@/lib/screens/read-only';
import { listScreens, screenUsage } from '@/lib/screens/service';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

const columns = 'lg:grid lg:grid-cols-[minmax(0,1fr)_10.5rem_4rem_4rem_7rem] lg:gap-x-3';

export default async function ScreensPage() {
  await requireAdminPage('/screens');
  const all = listScreens();
  const shown = visibleScreens(all, getHideBuiltinScreens());
  const hidden = all.length - shown.length;
  const screens = shown.map((s) => {
    const usage = screenUsage(s.id);
    return { ...s, used: usage.devices.length + usage.playlists.length };
  });
  return (
    <>
      <PageHeader title="Screens">
        <Link
          href="/screens/new"
          className="label-mono bg-signal hover:bg-ink hover:text-signal-tint inline-flex h-10 items-center rounded px-5 text-white"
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
            className={`caption-mono border-ink text-subtle hidden border-b pb-2 ${columns}`}
          >
            <span>Name</span>
            <span>Source</span>
            <span>Size</span>
            <span>Used by</span>
            <span>Updated</span>
          </div>
          <ul className="divide-graphite/30 divide-y">
            {screens.map((s) => (
              <li
                key={s.id}
                className={`min-w-0 py-3.5 max-lg:first:pt-0 lg:items-center lg:py-2.5 lg:text-sm ${columns}`}
              >
                <div className="min-w-0">
                  <Link
                    href={`/screens/${s.id}`}
                    className="text-ink inline-block max-w-full font-medium break-words underline-offset-2 hover:underline"
                  >
                    {s.name}
                  </Link>
                  {s.description && (
                    <p className="text-subtle mt-0.5 text-xs break-words">{s.description}</p>
                  )}
                </div>
                <dl className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-2 text-xs lg:contents">
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <dt className="caption-mono text-subtle lg:sr-only">Source</dt>
                    <dd className="mt-1 flex flex-wrap items-center gap-1.5 lg:mt-0 lg:text-sm">
                      <Badge
                        tone={
                          s.source === 'ai' ? 'blue' : s.source === 'builtin' ? 'gray' : 'green'
                        }
                      >
                        {s.source}
                      </Badge>
                      {isReadOnlyScreen(s) && <Badge tone="amber">read-only</Badge>}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="caption-mono text-subtle lg:sr-only">Size</dt>
                    <dd className="text-subtle mt-0.5 break-words lg:mt-0 lg:text-sm">
                      {bytes(s.htmlBytes)}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="caption-mono text-subtle lg:sr-only">Used by</dt>
                    <dd className="text-subtle mt-0.5 break-words lg:mt-0 lg:text-sm">
                      {s.used || '—'}
                    </dd>
                  </div>
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <dt className="caption-mono text-subtle lg:sr-only">Updated</dt>
                    <dd className="text-subtle mt-0.5 break-words lg:mt-0 lg:text-sm">
                      <TimeAgo iso={s.updatedAt.toISOString()} />
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
