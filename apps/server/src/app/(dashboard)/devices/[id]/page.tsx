import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AssignmentSelect } from '@/components/assignment-select';
import { AutoRefresh } from '@/components/auto-refresh';
import { ClaimDevice } from '@/components/claim-device';
import { DeleteDevice, DeviceCommands, RenameDevice } from '@/components/device-actions';
import { DeviceLogs } from '@/components/device-logs';
import { DeviceStatus, lastReportedScreenText } from '@/components/device-status';
import { TimeAgo } from '@/components/time-ago';
import { Card } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { duration } from '@/lib/client/format';
import { findDevice, toDeviceView } from '@/lib/devices/service';
import { getPlaylistOr404, listPlaylists } from '@/lib/playlists/service';
import { wifiBars } from '@/lib/providers/device';
import { listScreens } from '@/lib/screens/service';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 justify-between gap-4 py-1.5 text-sm">
      <dt className="shrink-0 ui-caption text-subtle">{label}</dt>
      <dd className="min-w-0 text-right [overflow-wrap:anywhere] break-words text-ink">
        {children}
      </dd>
    </div>
  );
}

export default async function DevicePage({ params }: PageProps<'/devices/[id]'>) {
  const { id } = await params;
  await requireAdminPage(`/devices/${id}`);
  const row = findDevice(id);
  if (!row) notFound();
  const device = toDeviceView(row);
  const allScreens = listScreens().map(({ id, name, source }) => ({ id, name, source }));
  const hide = getHideBuiltinScreens();
  const playlists = listPlaylists().map(({ id, name }) => ({ id, name }));
  const screenNames = Object.fromEntries(allScreens.map((s) => [s.id, s.name]));
  const screenNameMap = new Map(allScreens.map((s) => [s.id, s.name]));
  const playlist =
    device.assignment.type === 'playlist' ? getPlaylistOr404(device.assignment.playlistId) : null;
  const { battery, wifi, uptimeSeconds, kioskMode, isDefaultHome } = device.status;

  return (
    <>
      <AutoRefresh seconds={10} />
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <h1 className="min-w-0 text-4xl leading-none font-medium tracking-tight [overflow-wrap:anywhere] text-ink sm:text-5xl">
          {device.name ?? `Unclaimed display ${device.pairingCode ?? ''}`}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <DeviceStatus device={device} />
          <Link
            href={`/devices/${device.id}/live`}
            className="ml-3 text-sm text-subtle underline underline-offset-2"
          >
            Preview display
          </Link>
        </div>
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-6 xl:col-span-1">
          <Card title="Status">
            <dl className="divide-y divide-divider">
              <Row label="State">
                <DeviceStatus device={device} />
              </Row>
              <Row label="Last heartbeat">
                <TimeAgo iso={device.lastSeenAt} />
              </Row>
              <Row label="Assigned">
                <span className="block [overflow-wrap:anywhere]">
                  {playlist
                    ? `${playlist.name} (${
                        playlist.items.length
                          ? `${device.playlistPosition + 1}/${playlist.items.length}`
                          : 'empty'
                      })`
                    : device.assignment.type === 'screen'
                      ? (screenNames[device.assignment.screenId] ?? device.assignment.screenId)
                      : '—'}
                </span>
                <span className="block text-xs text-subtle">
                  Screen or playlist saved for this display.
                </span>
              </Row>
              <Row label="Requested">
                <span className="block [overflow-wrap:anywhere]">
                  {device.currentScreenId
                    ? (screenNames[device.currentScreenId] ?? device.currentScreenId)
                    : '—'}
                </span>
                <span className="block text-xs text-subtle">
                  Screen the server last asked the display to show.
                </span>
              </Row>
              <Row label="Last confirmed">
                <span className="block [overflow-wrap:anywhere]">
                  {lastReportedScreenText(device, screenNameMap)}
                </span>
                <span className="block text-xs text-subtle">
                  Reported in the last device heartbeat, not a live view.
                </span>
              </Row>
            </dl>
          </Card>
          <details className="group rounded border border-divider bg-ground disclosure-feedback">
            <summary className="flex cursor-pointer items-center justify-between gap-3 px-5 py-4 text-xl leading-none font-medium text-ink select-none">
              Diagnostics
              <span
                aria-hidden="true"
                data-disclosure-indicator
                className="text-subtle group-open:rotate-90"
              >
                ▸
              </span>
            </summary>
            <div className="px-5 pb-5">
              <dl className="divide-y divide-divider">
                <Row label="Wi-Fi">
                  {wifi ? (
                    <span className="font-mono text-xs">{`${wifi.ssid ?? 'connected'} · ${wifi.rssi} dBm · ${'▮'.repeat(wifiBars(wifi.rssi))}${'▯'.repeat(4 - wifiBars(wifi.rssi))}`}</span>
                  ) : (
                    '—'
                  )}
                </Row>
                <Row label="Battery">
                  {battery ? (
                    <span className="font-mono text-xs">{`${battery.level}%${battery.charging ? ' (charging)' : ''}`}</span>
                  ) : (
                    '—'
                  )}
                </Row>
                <Row label="Kiosk mode">
                  {kioskMode
                    ? {
                        launcher: 'Launcher (default Home app)',
                        strict: 'Strict (device owner lock)',
                        immersive: 'Full-screen only',
                      }[kioskMode]
                    : '—'}
                </Row>
                <Row label="Default Home app">
                  {isDefaultHome === null || isDefaultHome === undefined
                    ? '—'
                    : isDefaultHome
                      ? 'ShowRunner'
                      : 'Another app'}
                </Row>
                <Row label="App uptime">
                  {typeof uptimeSeconds === 'number' ? (
                    <span className="font-mono text-xs">{duration(uptimeSeconds)}</span>
                  ) : (
                    '—'
                  )}
                </Row>
                <Row label="IP">
                  <span className="font-mono text-xs break-all">{device.lastIp ?? '—'}</span>
                </Row>
                <Row label="Model">{device.model}</Row>
                <Row label="Android / app">
                  <span className="font-mono text-xs">{`${device.androidVersion} / ${device.appVersion}`}</span>
                </Row>
                <Row label="Resolution">
                  <span className="font-mono text-xs">{`${device.screenWidth}×${device.screenHeight}`}</span>
                </Row>
                <Row label="Registered">
                  <TimeAgo iso={device.registeredAt} />
                </Row>
                <Row label="Device ID">
                  <span className="font-mono text-xs break-all">{device.id}</span>
                </Row>
              </dl>
            </div>
          </details>
        </div>

        <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
          {device.claimed ? (
            <>
              <Card title="Change assignment">
                <AssignmentSelect
                  deviceId={device.id}
                  displayName={device.name ?? device.id}
                  assignment={device.assignment}
                  screens={visibleScreens(
                    allScreens,
                    hide,
                    device.assignment.type === 'screen' ? [device.assignment.screenId] : [],
                  )}
                  playlists={playlists}
                />
              </Card>
              <Card title="Commands">
                <DeviceCommands
                  deviceId={device.id}
                  screens={visibleScreens(allScreens, hide)}
                  claimed={device.claimed}
                  online={device.online}
                  connected={device.connected}
                  strict={kioskMode === 'strict'}
                />
              </Card>
              <Card title="Name">
                <RenameDevice deviceId={device.id} name={device.name} />
              </Card>
            </>
          ) : (
            <Card title="Claim this display">
              <p className="mb-3 text-sm text-subtle">
                Pairing code <span className="font-mono font-semibold">{device.pairingCode}</span>
              </p>
              <ClaimDevice pairingCode={device.pairingCode ?? ''} />
            </Card>
          )}
          <Card title="Log">
            <DeviceLogs deviceId={device.id} screenNames={screenNames} />
          </Card>
          <div className="flex justify-end">
            <DeleteDevice
              deviceId={device.id}
              name={device.name ?? device.id}
              redirectTo="/devices"
            />
          </div>
        </div>
      </div>
    </>
  );
}
