import Link from 'next/link';

import { RecordLink } from '@/components/record-link';
import { Empty, PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { duration } from '@/lib/client/format';
import { listDevices } from '@/lib/devices/service';
import { listPlaylists } from '@/lib/playlists/service';
import { findScreen } from '@/lib/screens/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function PlaylistsPage({ searchParams }: PageProps<'/playlists'>) {
  await requireAdminPage('/playlists');
  const { addScreen } = await searchParams;
  const requestedAddScreen =
    typeof addScreen === 'string' && addScreen.length > 0 ? findScreen(addScreen) : undefined;
  const query = requestedAddScreen ? `?addScreen=${encodeURIComponent(requestedAddScreen.id)}` : '';
  const devices = listDevices();
  const playlists = listPlaylists().map((p) => ({
    ...p,
    deviceCount: devices.filter((d) => d.playlistId === p.id).length,
  }));
  return (
    <>
      <PageHeader title={requestedAddScreen ? 'Choose a playlist' : 'Playlists'}>
        <Link
          href={`/playlists/new${query}`}
          className="inline-flex h-10 shrink-0 items-center rounded bg-signal px-5 ui-label text-white hover:bg-ink hover:text-signal-tint"
        >
          Add playlist
        </Link>
      </PageHeader>
      {requestedAddScreen && (
        <p className="mb-6 text-sm [overflow-wrap:anywhere] break-words text-subtle">
          Select a playlist below to add {requestedAddScreen.name} to it, or create a new playlist.
        </p>
      )}
      {playlists.length === 0 ? (
        <Empty>No playlists yet. A playlist rotates a device through several screens.</Empty>
      ) : (
        <table className="block w-full min-w-0 text-sm sm:table">
          <thead className="hidden sm:table-header-group">
            <tr className="border-b border-divider text-left ui-caption text-subtle">
              <th className="pr-3 pb-2 font-normal">Name</th>
              <th className="pr-3 pb-2 font-normal">Screens</th>
              <th className="pr-3 pb-2 font-normal">Loop</th>
              <th className="pr-3 pb-2 font-normal">Devices</th>
            </tr>
          </thead>
          <tbody className="block divide-y divide-divider sm:table-row-group">
            {playlists.map((p) => (
              <tr
                key={p.id}
                className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 py-3 sm:table-row sm:py-0"
              >
                <td className="w-full min-w-0 [overflow-wrap:anywhere] break-words sm:table-cell sm:max-w-0 sm:py-2.5 sm:pr-3">
                  <RecordLink href={`/playlists/${p.id}${query}`}>{p.name}</RecordLink>
                </td>
                <td className="text-subtle sm:table-cell sm:py-2.5 sm:pr-3">
                  <span className="sm:hidden">Screens: </span>
                  {p.itemCount}
                </td>
                <td className="text-subtle sm:table-cell sm:py-2.5 sm:pr-3">
                  <span className="sm:hidden">Loop: </span>
                  {p.totalSeconds ? duration(p.totalSeconds) : '—'}
                </td>
                <td className="text-subtle sm:table-cell sm:py-2.5">
                  <span className="sm:hidden">Devices: </span>
                  {p.deviceCount || '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
