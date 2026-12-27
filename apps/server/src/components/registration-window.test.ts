import { describe, expect, it } from 'vitest';

import { ApiClientError } from '@/lib/client/api';

import {
  formatCountdown,
  registrationErrorMessage,
  shouldRefreshExpiredWindow,
} from './registration-window';

describe('formatCountdown', () => {
  const closesAt = '2026-12-26T12:10:00.000Z';
  const closesMs = Date.parse(closesAt);

  it('formats full minutes and zero-padded seconds', () => {
    const startMs = closesMs - 600_000;
    expect(formatCountdown(closesAt, startMs)).toBe('10:00');
    expect(formatCountdown(closesAt, startMs + 90_000)).toBe('8:30');
    expect(formatCountdown(closesAt, startMs + 65_000)).toBe('8:55');
  });

  it('rounds partial seconds up so an open window never displays 0:00', () => {
    expect(formatCountdown(closesAt, closesMs - 59_400)).toBe('1:00');
    expect(formatCountdown(closesAt, closesMs - 1)).toBe('0:01');
  });

  it('clamps expired windows to 0:00 instead of negative time', () => {
    expect(formatCountdown(closesAt, closesMs)).toBe('0:00');
    expect(formatCountdown(closesAt, closesMs + 30_000)).toBe('0:00');
  });
});

describe('shouldRefreshExpiredWindow', () => {
  const closesAt = '2026-12-26T12:10:00.000Z';
  const closesMs = Date.parse(closesAt);

  it('refreshes once the deadline passes and never again for the same closesAt', () => {
    expect(shouldRefreshExpiredWindow(closesAt, closesMs - 1000, null)).toBe(false);
    expect(shouldRefreshExpiredWindow(closesAt, closesMs, null)).toBe(true);
    expect(shouldRefreshExpiredWindow(closesAt, closesMs + 60_000, closesAt)).toBe(false);
  });

  it('allows a fresh expiry refresh after the window is extended or reopened', () => {
    const extended = '2026-12-26T12:20:00.000Z';
    expect(shouldRefreshExpiredWindow(extended, closesMs + 1000, closesAt)).toBe(false);
    expect(shouldRefreshExpiredWindow(extended, Date.parse(extended), closesAt)).toBe(true);
    expect(shouldRefreshExpiredWindow(null, closesMs + 1000, closesAt)).toBe(false);
  });
});

describe('registrationErrorMessage', () => {
  it('surfaces API detail and falls back cleanly for empty or non-Error failures', () => {
    expect(
      registrationErrorMessage(new ApiClientError(409, 'conflict', 'Window already closed')),
    ).toBe('Window already closed');
    expect(registrationErrorMessage(new ApiClientError(500, 'error', ''))).toBe(
      'Could not update registration.',
    );
    expect(registrationErrorMessage(new Error('Network offline'))).toBe('Network offline');
    expect(registrationErrorMessage('boom')).toBe(
      'Could not update registration. Please try again.',
    );
  });
});
