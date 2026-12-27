import type { DeviceCommandRequest } from '@/lib/api/types';
import { ApiClientError } from '@/lib/client/api';

const COMMAND_LABELS: Record<DeviceCommandRequest['type'], string> = {
  reload: 'Reload page',
  refreshData: 'Refresh data',
  navigate: 'Show once',
  openExitMenu: 'Open exit menu',
  openSettings: 'Open Android settings',
  exitStrictMode: 'Leave strict mode',
};

/** Feedback text for a command response, keeping queued, delivered and undelivered distinct. */
export function formatCommandOutcome(
  command: DeviceCommandRequest,
  result: { delivered: number; queued?: boolean },
): string {
  const label = COMMAND_LABELS[command.type];
  if (result.queued) {
    return `${label} queued for the display's next heartbeat. Queued commands expire after 5 minutes.`;
  }
  if (result.delivered > 0) {
    return `${label} sent to ${result.delivered} connection${result.delivered === 1 ? '' : 's'}.`;
  }
  return command.type === 'navigate'
    ? "Show once not delivered: the display isn't connected right now. The navigate request may still be saved as the desired screen."
    : `${label} not delivered: the display isn't connected right now.`;
}

/** Availability of live page commands (reload, refreshData, navigate), with a short visible reason. */
export function pageCommandAvailability({
  online,
  connected,
}: {
  online: boolean;
  connected: boolean;
}): { available: boolean; reason: string | null } {
  if (!online) {
    return {
      available: false,
      reason:
        'Device is offline. Live page commands (Reload, Refresh data, Show once) are unavailable.',
    };
  }
  // A render can catch a brief disconnect during a reload. The command response reports delivery.
  if (!connected) {
    return {
      available: true,
      reason:
        'The display page was disconnected at the last refresh. Commands may not be delivered.',
    };
  }
  return { available: true, reason: null };
}

/** User-facing error message for a failed command request. */
export function commandErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.detail || 'The server rejected the command.';
  if (err instanceof Error && err.message) return err.message;
  return 'Could not send the command. Please try again.';
}
