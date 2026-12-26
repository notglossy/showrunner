import { randomUUID } from 'node:crypto';

import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as postHeartbeat } from '@/app/api/devices/[id]/heartbeat/route';
import { POST as postLog } from '@/app/api/devices/[id]/log/route';
import { POST as postRegister } from '@/app/api/devices/register/route';
import { resetEnv } from '@/lib/env';
import { updateSettings } from '@/lib/settings/service';

import { closeRegistrationWindow, openRegistrationWindow } from './registration';
import { claimDevice, getDeviceOr404, registerDevice, sendCommand } from './service';

const META = {
  model: 'm',
  androidVersion: '11',
  appVersion: '1',
  screenWidth: 1280,
  screenHeight: 800,
};

type Headers = Record<string, string>;

const post = (path: string, body: unknown, headers: Headers) =>
  new NextRequest(`http://kiosk.local${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const register = (id: string, headers: Headers = {}) =>
  postRegister(post('/api/devices/register', { deviceId: id, ...META }, headers), {} as never);
const heartbeat = (id: string, headers: Headers) =>
  postHeartbeat(post(`/api/devices/${id}/heartbeat`, {}, headers), ctx(id));

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
/** What a screen's own script can send: the WebView attaches the cookie, never the Bearer header. */
const pageCookie = (id: string, token: string) => ({ cookie: `showrunner_device=${id}.${token}` });

function claimed() {
  const { device, token } = registerDevice({ deviceId: randomUUID(), ...META }, null);
  claimDevice({ pairingCode: device.pairingCode!, name: 'Kitchen' });
  return { id: device.id, token };
}

beforeEach(() => {
  vi.stubEnv('DEVICE_SHARED_SECRET', '');
  resetEnv();
});

afterEach(() => {
  updateSettings({ kioskExitPin: null });
  closeRegistrationWindow();
  vi.unstubAllEnvs();
  resetEnv();
});

describe('page cookie versus app token', () => {
  it('does not issue a new token to a page that only has the cookie', async () => {
    const { id, token } = claimed();
    expect((await register(id, pageCookie(id, token))).status).toBe(401);
    // The app's token was not rotated away.
    expect((await heartbeat(id, bearer(token))).status).toBe(200);
  });

  it('still re-registers the app with its Bearer token', async () => {
    const { id, token } = claimed();
    expect((await register(id, bearer(token))).status).toBe(200);
  });

  it('refuses a heartbeat from the page and leaves queued commands for the app', async () => {
    const { id, token } = claimed();
    sendCommand(getDeviceOr404(id), { type: 'exitStrictMode' });
    expect((await heartbeat(id, pageCookie(id, token))).status).toBe(401);
    const ack = (await (await heartbeat(id, bearer(token))).json()) as {
      kiosk: { commands: string[] };
    };
    expect(ack.kiosk.commands).toEqual(['exitStrictMode']);
  });

  it('still accepts error reports from the page', async () => {
    const { id, token } = claimed();
    const res = await postLog(
      post(`/api/devices/${id}/log`, { message: 'boom' }, pageCookie(id, token)),
      ctx(id),
    );
    expect(res.status).toBe(202);
  });
});

describe('exit PIN hash', () => {
  it('is sent to a claimed display', async () => {
    updateSettings({ kioskExitPin: '4821' });
    const { id, token } = claimed();
    const beat = (await (await heartbeat(id, bearer(token))).json()) as {
      kiosk: { exitPin?: { salt?: unknown; sha256?: unknown } };
    };
    const regBody = (await (await register(id, bearer(token))).json()) as {
      kiosk: { exitPin?: { salt?: unknown; sha256?: unknown } };
    };
    for (const pin of [beat.kiosk.exitPin, regBody.kiosk.exitPin]) {
      expect(Object.keys(pin ?? {}).sort()).toEqual(['salt', 'sha256']);
      expect(pin?.salt).toEqual(expect.any(String));
      expect(pin?.sha256).toEqual(expect.any(String));
    }
  });

  it('is left out for an unclaimed display, so the app keeps whatever PIN it has cached', async () => {
    updateSettings({ kioskExitPin: '4821' });
    openRegistrationWindow();
    const id = randomUUID();
    const registered = (await (await register(id)).json()) as {
      token: string;
      kiosk: { exitPin?: unknown };
    };
    expect(registered.kiosk).not.toHaveProperty('exitPin');
    const ack = (await (await heartbeat(id, bearer(registered.token))).json()) as {
      kiosk: { exitPin?: unknown };
    };
    expect(ack.kiosk).not.toHaveProperty('exitPin');
  });

  it('is null for every display when no PIN is set', async () => {
    openRegistrationWindow();
    const registered = (await (await register(randomUUID())).json()) as {
      kiosk: { exitPin?: unknown };
    };
    expect(registered.kiosk.exitPin).toBeNull();
  });
});
