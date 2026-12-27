import { describe, expect, it } from 'vitest';

import { ApiClientError } from '@/lib/client/api';

import {
  commandErrorMessage,
  formatCommandOutcome,
  pageCommandAvailability,
} from './device-command-feedback';

describe('pageCommandAvailability', () => {
  it('allows live page commands without a warning when online and page-connected', () => {
    expect(pageCommandAvailability({ online: true, connected: true })).toEqual({
      available: true,
      reason: null,
    });
  });

  it('keeps commands available when a refresh sees an online display between page connections', () => {
    const availability = pageCommandAvailability({ online: true, connected: false });
    expect(availability.available).toBe(true);
    expect(availability.reason).toMatch(/may not be delivered/i);
  });

  it('disables live page commands offline even if the page still appears connected', () => {
    const offline = pageCommandAvailability({ online: false, connected: false });
    expect(offline.available).toBe(false);
    expect(offline.reason).toMatch(/offline/i);
    expect(pageCommandAvailability({ online: false, connected: true })).toEqual(offline);
  });
});

describe('formatCommandOutcome', () => {
  it('labels queued commands for the next heartbeat with a 5-minute expiry and no 30s promise', () => {
    const message = formatCommandOutcome({ type: 'openExitMenu' }, { delivered: 0, queued: true });
    expect(message).toEqual({
      tone: 'info',
      text: "Open exit menu queued for the display's next heartbeat. Queued commands expire after 5 minutes.",
    });
    expect(message.text).not.toContain('30');
  });

  it('uses success feedback with human-readable labels and singular/plural connection counts', () => {
    expect(formatCommandOutcome({ type: 'refreshData' }, { delivered: 1 })).toEqual({
      tone: 'success',
      text: 'Refresh data sent to 1 connection.',
    });
    expect(formatCommandOutcome({ type: 'reload' }, { delivered: 2 })).toEqual({
      tone: 'success',
      text: 'Reload page sent to 2 connections.',
    });
  });

  it('uses error feedback and preserves the extra navigate semantics when undelivered', () => {
    expect(formatCommandOutcome({ type: 'navigate', screenId: 'clock' }, { delivered: 0 })).toEqual(
      {
        tone: 'error',
        text: "Show once not delivered: the display isn't connected right now. The navigate request may still be saved as the desired screen.",
      },
    );
    expect(formatCommandOutcome({ type: 'openSettings' }, { delivered: 0 })).toEqual({
      tone: 'error',
      text: "Open Android settings not delivered: the display isn't connected right now.",
    });
  });
});

describe('commandErrorMessage', () => {
  it('surfaces server-provided ApiClientError details and falls back cleanly with error tone', () => {
    expect(commandErrorMessage(new ApiClientError(409, 'conflict', 'Device is offline'))).toEqual({
      tone: 'error',
      text: 'Device is offline',
    });
    expect(commandErrorMessage(new ApiClientError(400, 'invalid', ''))).toEqual({
      tone: 'error',
      text: 'The server rejected the command.',
    });
    expect(commandErrorMessage(new TypeError('Failed to fetch'))).toEqual({
      tone: 'error',
      text: 'Failed to fetch',
    });
    expect(commandErrorMessage('boom')).toEqual({
      tone: 'error',
      text: 'Could not send the command. Please try again.',
    });
  });
});
