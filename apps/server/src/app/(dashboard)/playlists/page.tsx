import Link from 'next/link';

import { Empty, PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { duration } from '@/lib/client/format';
import { listDevices } from '@/lib/devices/service';
import { listPlaylists } from '@/lib/playlists/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function PlaylistsPage() {
  await requireAdminPage('/playlists');
  const devices = listDevices();
  const playlists = listPlaylists().map((p) => ({
    ...p,
    deviceCount: devices.filter((d) => d.playlistId === p.id).length,
  }));
  return (
    <>
      <PageHeader title="Playlists">
        <Link
          href="/playlists/new"
          className="inline-flex h-10 shrink-0 items-center rounded bg-signal px-5 ui-label text-white hover:bg-ink hover:text-signal-tint"
        >
          Add playlist
        </Link>
      </PageHeader>
      {playlists.length === 0 ? (
        <Empty>No playlists yet. A playlist rotates a device through several screens.</Empty>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-divider text-left ui-caption text-subtle">
              <th className="pr-3 pb-2 font-normal">Name</th>
              <th className="pr-3 pb-2 font-normal">Screens</th>
              <th className="pr-3 pb-2 font-normal">Loop</th>
              <th className="pr-3 pb-2 font-normal">Devices</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider">
            {playlists.map((p) => (
              <tr key={p.id}>
                <td className="py-2.5 pr-3">
                  <Link
                    href={`/playlists/${p.id}`}
                    className="font-medium text-ink underline-offset-2 hover:underline"
                  >
                    {p.name}
                  </Link>
                </td>
                <td className="py-2.5 pr-3 text-subtle">{p.itemCount}</td>
                <td className="py-2.5 pr-3 text-subtle">
                  {p.totalSeconds ? duration(p.totalSeconds) : '—'}
                </td>
                <td className="py-2.5 text-subtle">{p.deviceCount || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
