import type { DeviceView } from '@/lib/devices/service';

import { StatusDot } from './ui';

export function DeviceStatus({ device }: { device: DeviceView }) {
  if (!device.online) return <StatusDot tone="gray" label="Offline" />;
  if (!device.connected) return <StatusDot tone="amber" label="Online, page not connected" />;
  return <StatusDot tone="green" label="Online" />;
}

/**
 * Label for the last screen the device itself reported in a heartbeat. Only claims a current
 * screen when the device is online and reported a screen id; null means it reported no screen.
 */
export function lastReportedScreenText(
  device: Pick<DeviceView, 'online' | 'status'>,
  screenNames: Map<string, string>,
): string {
  const reported = device.status.reportedScreenId;
  if (!device.online || reported === undefined) {
    const last = typeof reported === 'string' ? (screenNames.get(reported) ?? reported) : null;
    return last ? `No recent report (last: ${last})` : 'No recent report';
  }
  if (reported === null) return 'No screen reported';
  return screenNames.get(reported) ?? reported;
}
