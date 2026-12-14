import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/auto-refresh';
import { ScreenPreview } from '@/components/screen-preview';
import { PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { designCss } from '@/lib/design/css';
import { currentScreenOf, findDevice } from '@/lib/devices/service';
import { buildDataPayload } from '@/lib/providers/payload';
import { deviceUrls } from '@/lib/render/document';
import { deviceContent } from '@/lib/render/system-screens';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

/**
 * What a display is showing, for the owner. The screen runs in the same sandboxed iframe as the
 * editor preview, so its script cannot use the admin session the way it could on /device/:id.
 */
export default async function DeviceLivePage({ params }: PageProps<'/devices/[id]/live'>) {
  const { id } = await params;
  await requireAdminPage(`/devices/${id}/live`);
  const device = findDevice(id);
  if (!device) notFound();
  const screen = device.claimedAt ? currentScreenOf(device) : null;
  const { title, body } = deviceContent(device, screen);
  const data = await buildDataPayload(device, screen);

  return (
    <>
      {/* Picks up a playlist rotation, a new assignment or an edited screen. */}
      <AutoRefresh seconds={10} />
      <PageHeader title={device.name ?? `Unclaimed display ${device.pairingCode ?? ''}`}>
        <Link
          href={`/devices/${device.id}`}
          className="text-subtle text-sm underline underline-offset-2"
        >
          ← Back to display
        </Link>
      </PageHeader>
      <p className="text-subtle mb-4 text-sm">
        Showing <span className="text-ink">{title}</span> with this display&apos;s data. This view
        is sandboxed and follows the display within about 10 seconds; it is not a mirror of the
        physical screen.
      </p>
      <ScreenPreview
        html={body}
        title={title}
        sampleData={data}
        designCss={designCss()}
        live={{
          dataUrl: deviceUrls(device.id).data,
          refreshSeconds: screen?.dataRefreshSeconds ?? 60,
        }}
      />
    </>
  );
}
