import { randomUUID } from 'node:crypto';

import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it } from 'vitest';

import { GET as devicePage } from '@/app/device/[deviceId]/route';
import { ADMIN_COOKIE, createAdminSession, resetPasswordLimiters } from '@/lib/auth/admin';
import { createScreen } from '@/lib/screens/service';

import { applyAssignment, claimDevice, registerDevice } from './service';

const MARKER = '<script>window.screenCodeRan = true</script>';

function claimedDeviceShowing(html: string) {
  const { device, token } = registerDevice(
    {
      deviceId: randomUUID(),
      model: 'm',
      androidVersion: '11',
      appVersion: '1',
      screenWidth: 1280,
      screenHeight: 800,
    },
    null,
  );
  claimDevice({ pairingCode: device.pairingCode!, name: 'Porch' });
  const screen = createScreen({ name: 'Live Page Screen', html, source: 'user' });
  applyAssignment(device.id, { type: 'screen', screenId: screen.id });
  return { id: device.id, token };
}

const get = (id: string, headers: Record<string, string>) =>
  devicePage(new NextRequest(`http://kiosk.local/device/${id}`, { headers }), {
    params: Promise.resolve({ deviceId: id }),
  });

beforeEach(() => resetPasswordLimiters());

describe('GET /device/:id', () => {
  it('serves the screen and runtime to the display itself', async () => {
    const { id, token } = claimedDeviceShowing(MARKER);
    const res = await get(id, { authorization: `Bearer ${token}` });
    const body = await res.text();
    expect(res.status).toBe(200);
    expect(body).toContain(MARKER);
    expect(body).toContain('data-viewer="device"');
  });

  // Screen code is arbitrary script: on this origin it would run with the admin's session.
  it('never serves screen code to an admin, and sends them to the sandboxed live view', async () => {
    const { id } = claimedDeviceShowing(MARKER);
    const session = createAdminSession().value;
    const admins: Record<string, string>[] = [
      { authorization: 'Bearer test-admin-password' },
      { cookie: `${ADMIN_COOKIE}=${encodeURIComponent(session)}` },
    ];
    for (const headers of admins) {
      const res = await get(id, headers);
      expect(res.status).toBe(303);
      expect(res.headers.get('location')).toBe(`/devices/${id}/live`);
      expect(await res.text()).not.toContain(MARKER);
    }
  });

  it('answers 404 to an admin for an unknown device and 401 to anyone else', async () => {
    const id = randomUUID();
    expect((await get(id, { authorization: 'Bearer test-admin-password' })).status).toBe(404);
    expect((await get(id, {})).status).toBe(401);
  });
});
