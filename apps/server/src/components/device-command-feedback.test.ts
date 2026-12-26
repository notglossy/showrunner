import { describe, expect, it } from 'vitest';

import { ApiClientError } from '@/lib/client/api';

import { commandErrorMessage, formatCommandOutcome } from './device-command-feedback';

describe('formatCommandOutcome', () => {
  it('labels queued commands without claiming delivery', () => {
    expect(formatCommandOutcome({ type: 'openExitMenu' }, { delivered: 0, queued: true })).toBe(
      'Open exit menu queued. The display picks it up with its next heartbeat (within about 30 seconds).',
    );
  });

  it('uses human-readable labels and singular/plural connection counts', () => {
    expect(formatCommandOutcome({ type: 'refreshData' }, { delivered: 1 })).toBe(
      'Refresh data sent to 1 connection.',
    );
    expect(formatCommandOutcome({ type: 'reload' }, { delivered: 2 })).toBe(
      'Reload page sent to 2 connections.',
    );
  });

  it('preserves the extra navigate semantics when undelivered', () => {
    expect(formatCommandOutcome({ type: 'navigate', screenId: 'clock' }, { delivered: 0 })).toBe(
      "Show once not delivered: the display isn't connected right now. The navigate request may still be saved as the desired screen.",
    );
    expect(formatCommandOutcome({ type: 'openSettings' }, { delivered: 0 })).toBe(
      "Open Android settings not delivered: the display isn't connected right now.",
    );
  });
});

describe('commandErrorMessage', () => {
  it('surfaces server-provided ApiClientError details and falls back cleanly', () => {
    expect(commandErrorMessage(new ApiClientError(409, 'conflict', 'Device is offline'))).toBe(
      'Device is offline',
    );
    expect(commandErrorMessage(new ApiClientError(400, 'invalid', ''))).toBe(
      'The server rejected the command.',
    );
    expect(commandErrorMessage(new TypeError('Failed to fetch'))).toBe('Failed to fetch');
    expect(commandErrorMessage('boom')).toBe('Could not send the command. Please try again.');
  });
});
