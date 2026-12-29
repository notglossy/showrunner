import { notFound } from 'next/navigation';

import { PlaylistEditor } from '@/components/playlist-editor';
import { PageHeader } from '@/components/ui';
import { ApiError } from '@/lib/api/http';
import { requireAdminPage } from '@/lib/auth/session';
import { listDevices } from '@/lib/devices/service';
import { requestedScreen } from '@/lib/playlists/requested-screen';
import { getPlaylistOr404 } from '@/lib/playlists/service';
import { listScreens } from '@/lib/screens/service';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function PlaylistPage({ params, searchParams }: PageProps<'/playlists/[id]'>) {
  const { id } = await params;
  const { addScreen } = await searchParams;
  await requireAdminPage(`/playlists/${id}`);
  let playlist;
  try {
    playlist = getPlaylistOr404(id);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  }
  const allScreens = listScreens().map(({ id, name, source }) => ({ id, name, source }));
  const requestedAddScreen = requestedScreen(addScreen, allScreens);
  const screens = visibleScreens(allScreens, getHideBuiltinScreens(), [
    ...playlist.items.map((i) => i.screenId),
    ...(requestedAddScreen ? [requestedAddScreen.id] : []),
  ]);
  const devices = listDevices()
    .filter((d) => d.playlistId === id)
    .map((d) => ({ id: d.id, name: d.name }));
  return (
    <>
      <PageHeader title={playlist.name} />
      <PlaylistEditor
        key={playlist.id}
        playlist={playlist}
        screens={screens}
        devices={devices}
        addScreenId={requestedAddScreen?.id ?? null}
      />
    </>
  );
}
