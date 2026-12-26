import Link from 'next/link';

import { AssignmentSelect } from '@/components/assignment-select';
import { AutoRefresh } from '@/components/auto-refresh';
import { ClaimDevice } from '@/components/claim-device';
import { DeleteDevice } from '@/components/device-actions';
import { DeviceStatus, lastReportedScreenText } from '@/components/device-status';
import {
  RegistrationProvider,
  RegistrationTrigger,
  RegistrationWindow,
} from '@/components/registration-window';
import { TimeAgo } from '@/components/time-ago';
import { Badge, Card, Empty, PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { registrationStatus } from '@/lib/devices/registration';
import { listDevices, toDeviceView } from '@/lib/devices/service';
import { listPlaylists } from '@/lib/playlists/service';
import { listScreens } from '@/lib/screens/service';
import { visibleScreens } from '@/lib/screens/visible';
import { getHideBuiltinScreens } from '@/lib/settings/service';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function DevicesPage() {
  await requireAdminPage('/devices');
  const devices = listDevices().map((d) => toDeviceView(d));
  const allScreens = listScreens().map(({ id, name, source }) => ({ id, name, source }));
  const hide = getHideBuiltinScreens();
  const playlists = listPlaylists().map(({ id, name }) => ({ id, name }));
  const screenName = new Map(allScreens.map((s) => [s.id, s.name]));
  const unclaimed = devices.filter((d) => !d.claimed);
  const claimed = devices.filter((d) => d.claimed);

  return (
    <RegistrationProvider status={registrationStatus()}>
      <AutoRefresh seconds={10} />
      <PageHeader title="Devices">
        <RegistrationTrigger />
      </PageHeader>

      <RegistrationWindow />

      <Card title="Displays" className="mb-4">
        {claimed.length === 0 ? (
          <Empty>No claimed displays yet. Install the app on a device and claim it here.</Empty>
        ) : (
          <div className="lg:overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="caption-mono border-ink text-subtle hidden border-b text-left lg:table-header-group">
                <tr>
                  <th className="pr-3 pb-2 font-normal">Name</th>
                  <th className="pr-3 pb-2 font-normal">Status</th>
                  <th className="pr-3 pb-2 font-normal">Last seen</th>
                  <th className="pr-3 pb-2 font-normal">Requested / reported</th>
                  <th className="w-64 pr-3 pb-2 font-normal">Assigned content</th>
                  <th className="pb-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-graphite/30 block divide-y lg:table-row-group">
                {claimed.map((d) => (
                  <tr
                    key={d.id}
                    className="flex min-w-0 flex-col gap-1.5 py-3 lg:table-row lg:py-0"
                  >
                    <td className="order-1 min-w-0 break-words lg:py-2.5 lg:pr-3">
                      <Link
                        href={`/devices/${d.id}`}
                        className="text-ink font-medium underline-offset-2 hover:underline"
                      >
                        {d.name}
                      </Link>
                      <div className="text-subtle hidden text-xs lg:block">{d.model}</div>
                    </td>
                    <td className="order-2 lg:py-2.5 lg:pr-3">
                      <DeviceStatus device={d} />
                    </td>
                    <td className="text-subtle order-4 text-xs lg:py-2.5 lg:pr-3 lg:text-sm">
                      <TimeAgo iso={d.lastSeenAt} />
                      <span className="lg:hidden"> · {d.model}</span>
                    </td>
                    <td className="order-3 text-xs break-words lg:py-2.5 lg:pr-3">
                      <div>
                        <span className="text-subtle">Requested:</span>{' '}
                        <span className="text-ink">
                          {d.currentScreenId
                            ? (screenName.get(d.currentScreenId) ?? d.currentScreenId)
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-subtle">Last reported:</span>{' '}
                        <span className="text-ink">{lastReportedScreenText(d, screenName)}</span>
                      </div>
                    </td>
                    <td className="order-5 min-w-0 lg:w-64 lg:py-2.5 lg:pr-3">
                      <AssignmentSelect
                        deviceId={d.id}
                        displayName={d.name ?? d.id}
                        assignment={d.assignment}
                        screens={visibleScreens(
                          allScreens,
                          hide,
                          d.assignment.type === 'screen' ? [d.assignment.screenId] : [],
                        )}
                        playlists={playlists}
                      />
                    </td>
                    <td className="order-6 text-right lg:py-2.5">
                      <DeleteDevice deviceId={d.id} name={d.name ?? d.id} icon />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {unclaimed.length > 0 && (
        <details className="group border-graphite bg-ground mb-4 rounded border">
          <summary className="flex min-w-0 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="text-ink flex flex-wrap items-center gap-2 text-base font-medium">
              <span
                aria-hidden="true"
                className="text-subtle inline-block size-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-current transition-transform group-open:rotate-90"
              />
              Waiting to be claimed <Badge tone="amber">{unclaimed.length}</Badge>
            </span>
            <span className="text-subtle text-xs">Pairing codes and claim</span>
          </summary>
          <div className="border-graphite/30 border-t p-4 sm:p-5">
            <p className="text-subtle mb-3 text-sm">
              These displays have registered. Check the pairing code shown on the screen matches
              before claiming.
            </p>
            <ul className="divide-graphite/30 divide-y">
              {unclaimed.map((d) => (
                <li
                  key={d.id}
                  className="flex min-w-0 flex-col gap-3 py-3 first:pt-0 last:pb-0 lg:flex-row lg:flex-wrap lg:items-center lg:gap-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/devices/${d.id}`}
                      className="text-ink font-mono text-xl font-semibold tracking-widest break-all underline-offset-4 hover:underline sm:text-2xl"
                    >
                      {d.pairingCode}
                    </Link>
                    <div className="text-subtle text-xs break-words">
                      {d.model} · registered <TimeAgo iso={d.registeredAt} />
                    </div>
                  </div>
                  <div className="w-full min-w-0 lg:min-w-60 lg:flex-1">
                    <ClaimDevice pairingCode={d.pairingCode ?? ''} />
                  </div>
                  <div className="self-end">
                    <DeleteDevice
                      deviceId={d.id}
                      name={`unclaimed display ${d.pairingCode ?? d.id}`}
                      icon
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </details>
      )}

      <details className="group border-graphite bg-ground rounded border">
        <summary className="text-ink flex min-w-0 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-base font-medium sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="text-subtle inline-block size-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-current transition-transform group-open:rotate-90"
            />
            Claim by code
          </span>
          <span className="text-subtle text-xs font-normal">Enter a 6-character code</span>
        </summary>
        <div className="border-graphite/30 border-t p-4 sm:p-5">
          <p className="text-subtle mb-3 text-sm">
            Type the 6-character code shown on a display. This works without opening registration.
          </p>
          <ClaimDevice />
        </div>
      </details>
    </RegistrationProvider>
  );
}
