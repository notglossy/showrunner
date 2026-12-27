import { describe, expect, it } from 'vitest';

import { ApiClientError } from '@/lib/client/api';

import {
  commandErrorMessage,
  formatCommandOutcome,
  pageCommandAvailability,
} from './device-command-feedback';

describe('pageCommandAvailability', () => {
  it('allows live page commands only when both online and page-connected', () => {
    expect(pageCommandAvailability({ online: true, connected: true })).toEqual({
      available: true,
      reason: null,
    });
  });

  it('distinguishes offline from a missing page connection', () => {
    const offline = pageCommandAvailability({ online: false, connected: false });
    const pageDisconnected = pageCommandAvailability({ online: true, connected: false });
    const offlineWhilePageFlagged = pageCommandAvailability({ online: false, connected: true });

    expect(offline.available).toBe(false);
    expect(offline.reason).toMatch(/offline/i);
    expect(offlineWhilePageFlagged).toEqual(offline);
    expect(pageDisconnected.available).toBe(false);
    expect(pageDisconnected.reason).toMatch(/page isn't connected/i);
    expect(pageDisconnected.reason).not.toMatch(/device is offline/i);
  });
});

describe('formatCommandOutcome', () => {
  it('labels queued commands for the next heartbeat with a 5-minute expiry and no 30s promise', () => {
    const message = formatCommandOutcome({ type: 'openExitMenu' }, { delivered: 0, queued: true });
    expect(message).toBe(
      "Open exit menu queued for the display's next heartbeat. Queued commands expire after 5 minutes.",
    );
    expect(message).not.toContain('30');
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
