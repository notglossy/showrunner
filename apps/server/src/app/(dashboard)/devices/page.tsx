import Link from 'next/link';

import { AssignmentSelect } from '@/components/assignment-select';
import { AutoRefresh } from '@/components/auto-refresh';
import { ClaimDevice } from '@/components/claim-device';
import { DeleteDevice } from '@/components/device-actions';
import { DeviceRowActions } from '@/components/device-row-actions';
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
            <table className="block w-full min-w-0 text-sm lg:table">
              <thead className="hidden border-b border-divider text-left ui-caption text-subtle lg:table-header-group">
                <tr>
                  <th className="pr-3 pb-2">Name</th>
                  <th className="pr-3 pb-2">Status</th>
                  <th className="pr-3 pb-2">Last seen</th>
                  <th className="pr-3 pb-2">Requested / confirmed</th>
                  <th className="w-64 pr-3 pb-2">Assigned</th>
                  <th className="pb-2">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="block divide-y divide-divider lg:table-row-group">
                {claimed.map((d) => (
                  <tr
                    key={d.id}
                    className="flex min-w-0 flex-col gap-1.5 py-3 lg:table-row lg:py-0"
                  >
                    <td className="order-1 flex min-w-0 items-center justify-between gap-2 break-words lg:table-cell lg:py-2.5 lg:pr-3">
                      <div className="min-w-0">
                        <Link
                          href={`/devices/${d.id}`}
                          className="font-medium [overflow-wrap:anywhere] text-ink underline-offset-2 hover:underline"
                        >
                          {d.name ?? d.id}
                        </Link>
                        <div className="hidden min-w-0 text-xs [overflow-wrap:anywhere] text-subtle lg:block">
                          {d.model}
                        </div>
                      </div>
                      <div className="shrink-0 lg:hidden">
                        <DeviceRowActions
                          deviceId={d.id}
                          name={d.name ?? d.id}
                          href={`/devices/${d.id}`}
                        />
                      </div>
                    </td>
                    <td className="order-2 lg:py-2.5 lg:pr-3">
                      <DeviceStatus device={d} />
                    </td>
                    <td className="order-4 min-w-0 text-xs [overflow-wrap:anywhere] text-subtle lg:py-2.5 lg:pr-3 lg:text-sm">
                      <TimeAgo iso={d.lastSeenAt} />
                      <span className="lg:hidden"> · {d.model}</span>
                    </td>
                    <td className="order-3 min-w-0 text-xs [overflow-wrap:anywhere] break-words lg:py-2.5 lg:pr-3">
                      <div>
                        <span className="text-subtle">Requested:</span>{' '}
                        <span className="text-ink">
                          {d.currentScreenId
                            ? (screenName.get(d.currentScreenId) ?? d.currentScreenId)
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-subtle">Last confirmed:</span>{' '}
                        <span className="text-ink">{lastReportedScreenText(d, screenName)}</span>
                      </div>
                    </td>
                    <td className="order-5 min-w-0 lg:w-64 lg:py-2.5 lg:pr-3">
                      <span className="mb-1 block text-xs text-subtle lg:hidden">Assigned</span>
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
                    <td className="hidden text-right lg:table-cell lg:py-2.5">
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
        <details className="group mb-4 rounded border border-divider bg-ground disclosure-feedback">
          <summary className="flex min-w-0 cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5 [&::-webkit-details-marker]:hidden">
            <span className="flex flex-wrap items-center gap-2 text-base font-medium text-ink">
              <span
                aria-hidden="true"
                data-disclosure-indicator
                className="inline-block size-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-current text-subtle group-open:rotate-90"
              />
              Waiting to be claimed <Badge tone="amber">{unclaimed.length}</Badge>
            </span>
            <span className="ui-caption text-subtle">Pairing codes and claim</span>
          </summary>
          <div className="border-t border-divider p-4 sm:p-5">
            <p className="mb-3 text-sm text-subtle">
              These displays have registered. Check the pairing code shown on the screen matches
              before claiming.
            </p>
            <ul className="divide-y divide-divider">
              {unclaimed.map((d) => (
                <li
                  key={d.id}
                  className="flex min-w-0 flex-col gap-3 py-3 first:pt-0 last:pb-0 lg:flex-row lg:flex-wrap lg:items-center lg:gap-4"
                >
                  <div className="flex min-w-0 items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/devices/${d.id}`}
                        className="font-mono text-xl font-semibold tracking-widest break-all text-ink underline-offset-4 hover:underline sm:text-2xl"
                      >
                        {d.pairingCode}
                      </Link>
                      <div className="min-w-0 text-xs [overflow-wrap:anywhere] break-words text-subtle">
                        {d.model} · registered <TimeAgo iso={d.registeredAt} />
                      </div>
                    </div>
                    <div className="shrink-0 lg:hidden">
                      <DeviceRowActions
                        deviceId={d.id}
                        name={`unclaimed display ${d.pairingCode ?? d.id}`}
                        href={`/devices/${d.id}`}
                      />
                    </div>
                  </div>
                  <div className="w-full min-w-0 lg:min-w-60 lg:flex-1">
                    <ClaimDevice pairingCode={d.pairingCode ?? ''} />
                  </div>
                  <div className="hidden self-end lg:block">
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

      <details className="group rounded border border-divider bg-ground disclosure-feedback">
        <summary className="flex min-w-0 cursor-pointer list-none items-center justify-between gap-2 px-4 py-3 text-base font-medium text-ink sm:px-5 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <span
              aria-hidden="true"
              data-disclosure-indicator
              className="inline-block size-0 shrink-0 border-y-[5px] border-l-[8px] border-y-transparent border-l-current text-subtle group-open:rotate-90"
            />
            Claim by code
          </span>
          <span className="ui-caption text-subtle">Enter a 6-character code</span>
        </summary>
        <div className="border-t border-divider p-4 sm:p-5">
          <p className="mb-3 text-sm text-subtle">
            Type the 6-character code shown on a display. This works without opening registration.
          </p>
          <ClaimDevice />
        </div>
      </details>
    </RegistrationProvider>
  );
}
