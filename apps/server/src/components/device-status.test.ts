import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { DeviceView } from '@/lib/devices/service';

import { DeviceStatus, lastReportedScreenText } from './device-status';

const screenNames = new Map(
  Object.entries({
    'screen-clock': 'Clock',
    'screen-weather': 'Weather',
  }),
);

function view(overrides: Partial<DeviceView> = {}): DeviceView {
  return {
    id: 'dev-1',
    name: 'Kitchen',
    claimed: true,
    claimedAt: '2026-12-24T10:00:00.000Z',
    pairingCode: null,
    model: 'Echo Show 8',
    androidVersion: '11',
    appVersion: '0.7.0',
    screenWidth: 1280,
    screenHeight: 800,
    assignment: { type: 'screen', screenId: 'screen-clock' },
    currentScreenId: 'screen-clock',
    playlistPosition: 0,
    online: true,
    connected: true,
    lastSeenAt: '2026-12-24T10:00:00.000Z',
    lastIp: null,
    status: {},
    registeredAt: '2026-12-20T10:00:00.000Z',
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:00:00.000Z',
    ...overrides,
  };
}

describe('DeviceStatus', () => {
  it('keeps online freshness and SSE connection distinct from screen reporting', () => {
    const offline = renderToStaticMarkup(
      createElement(DeviceStatus, {
        device: view({
          online: false,
          connected: false,
          status: { reportedScreenId: 'screen-clock' },
        }),
      }),
    );
    const pageDisconnected = renderToStaticMarkup(
      createElement(DeviceStatus, {
        device: view({ online: true, connected: false, status: { reportedScreenId: null } }),
      }),
    );
    const online = renderToStaticMarkup(createElement(DeviceStatus, { device: view() }));

    expect(offline).toContain('Offline');
    expect(pageDisconnected).toContain('Online, page not connected');
    expect(online).toContain('Online');
    expect(offline).not.toContain('Clock');
  });
});

describe('lastReportedScreenText', () => {
  it('names the reported screen for a fresh report, falling back to its id', () => {
    const fresh = view({ online: true, status: { reportedScreenId: 'screen-weather' } });
    expect(lastReportedScreenText(fresh, screenNames)).toBe('Weather');

    const deleted = view({ online: true, status: { reportedScreenId: 'screen-gone' } });
    expect(lastReportedScreenText(deleted, screenNames)).toBe('screen-gone');
  });

  it('distinguishes an explicit null report (no screen) from the requested screen', () => {
    const explicitNull = view({
      online: true,
      currentScreenId: 'screen-clock',
      status: { reportedScreenId: null },
    });
    expect(lastReportedScreenText(explicitNull, screenNames)).toBe('No screen reported');
  });

  it('never claims a current screen from an omitted report', () => {
    const omitted = view({
      online: true,
      currentScreenId: 'screen-clock',
      status: {},
    });
    const text = lastReportedScreenText(omitted, screenNames);
    expect(text).toBe('No recent report');
    expect(text).not.toContain('Clock');
  });

  it('labels an offline device as no recent report, keeping any last reported screen historical', () => {
    const offlineReported = view({
      online: false,
      status: { reportedScreenId: 'screen-weather' },
    });
    expect(lastReportedScreenText(offlineReported, screenNames)).toBe(
      'No recent report (last: Weather)',
    );

    const offlineNull = view({ online: false, status: { reportedScreenId: null } });
    expect(lastReportedScreenText(offlineNull, screenNames)).toBe('No recent report');
  });
});
