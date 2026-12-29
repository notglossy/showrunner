import { PlaylistEditor } from '@/components/playlist-editor';
import { PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { requestedScreen } from '@/lib/playlists/requested-screen';
import { listScreens } from '@/lib/screens/service';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function NewPlaylistPage({ searchParams }: PageProps<'/playlists/new'>) {
  const { addScreen } = await searchParams;
  await requireAdminPage('/playlists/new');
  const allScreens = listScreens().map(({ id, name, source }) => ({ id, name, source }));
  const requestedAddScreen = requestedScreen(addScreen, allScreens);
  const screens = visibleScreens(
    allScreens,
    getHideBuiltinScreens(),
    requestedAddScreen ? [requestedAddScreen.id] : [],
  );
  return (
    <>
      <PageHeader title="Add playlist" />
      <PlaylistEditor
        playlist={null}
        screens={screens}
        devices={[]}
        addScreenId={requestedAddScreen?.id ?? null}
      />
    </>
  );
}
