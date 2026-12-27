import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AutoRefresh } from '@/components/auto-refresh';
import { DeviceStatus } from '@/components/device-status';
import { ScreenPreview } from '@/components/screen-preview';
import { PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { designCss } from '@/lib/design/css';
import { currentScreenOf, findDevice, toDeviceView } from '@/lib/devices/service';
import { buildDataPayload } from '@/lib/providers/payload';
import { deviceUrls } from '@/lib/render/document';
import { deviceContent } from '@/lib/render/system-screens';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

/**
 * Preview of the server's requested screen (or pairing/unassigned screen) for the owner. The screen
 * runs in the same sandboxed iframe as the editor preview, so its script cannot use the admin
 * session the way it could on /device/:id.
 */
export default async function DeviceLivePage({ params }: PageProps<'/devices/[id]/live'>) {
  const { id } = await params;
  await requireAdminPage(`/devices/${id}/live`);
  const device = findDevice(id);
  if (!device) notFound();
  const screen = device.claimedAt ? currentScreenOf(device) : null;
  const { title, body } = deviceContent(device, screen);
  const data = await buildDataPayload(device, screen);
  const previewLabel = !device.claimedAt
    ? 'Pairing preview'
    : screen
      ? `Requested screen: ${screen.name}`
      : 'Unassigned preview';

  return (
    <>
      {/* Picks up a playlist rotation, a new assignment or an edited screen. */}
      <AutoRefresh seconds={10} />
      <PageHeader title={device.name ?? `Unclaimed display ${device.pairingCode ?? ''}`}>
        <DeviceStatus device={toDeviceView(device)} />
        <Link
          href={`/devices/${device.id}`}
          className="ml-3 text-sm text-subtle underline underline-offset-2"
        >
          ← Back to display
        </Link>
      </PageHeader>
      <p className="mb-1 text-sm font-medium text-ink">{previewLabel}</p>
      <p className="mb-4 text-sm text-subtle">
        Sandboxed preview of the screen requested by the server, rendered with this display&apos;s
        data and refreshed within about 10 seconds. It does not confirm what the device is showing
        and is not a live view of its screen.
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
