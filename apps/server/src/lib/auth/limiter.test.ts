import { afterEach, describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/http';

import {
  attemptAdminPassword,
  createAdminSession,
  isAdminRequest,
  readCookie,
  requireAdmin,
  resetPasswordLimiters,
} from './admin';
import { createAttemptLimiter } from './limiter';
import { safeNextPath } from './redirect';

const req = (headers: Record<string, string> = {}) =>
  new Request('http://kiosk.local/x', { headers });
const status = (fn: () => void) => {
  try {
    fn();
  } catch (err) {
    if (err instanceof ApiError) return err.status;
    throw err;
  }
  return 200;
};

describe('createAttemptLimiter', () => {
  it('locks after max failures inside the window, then recovers', () => {
    const limiter = createAttemptLimiter(3, 1000, 5000);
    limiter.fail(0);
    limiter.fail(100);
    expect(limiter.lockedFor(100)).toBe(0);
    limiter.fail(200);
    expect(limiter.lockedFor(200)).toBe(5000);
    expect(limiter.lockedFor(5199)).toBe(1);
    expect(limiter.lockedFor(5200)).toBe(0);
  });

  it('forgets failures older than the window', () => {
    const limiter = createAttemptLimiter(3, 1000, 5000);
    limiter.fail(0);
    limiter.fail(100);
    limiter.fail(1500);
    expect(limiter.lockedFor(1500)).toBe(0);
  });
});

describe('admin password limiting', () => {
  afterEach(() => resetPasswordLimiters());
  const good = { authorization: 'Bearer test-admin-password' };
  const bad = { authorization: 'Bearer wrong' };

  it('refuses even the right password during a lockout, at login and on the Bearer path', () => {
    for (let i = 0; i < 9; i++) expect(status(() => requireAdmin(req(bad)))).toBe(401);
    expect(attemptAdminPassword('test-admin-password')).toEqual({ ok: true });
    expect(status(() => requireAdmin(req(bad)))).toBe(401);

    expect(status(() => requireAdmin(req(good)))).toBe(429);
    expect(status(() => requireAdmin(req(bad)))).toBe(429);
    const attempt = attemptAdminPassword('test-admin-password');
    expect(attempt.ok).toBe(false);
    if (attempt.ok) throw new Error('expected the password attempt to be refused');
    expect(attempt.retryAfterMs).toBeGreaterThan(0);

    // Lockout over.
    expect(attemptAdminPassword('test-admin-password', 'admin', Date.now() + 31_000)).toEqual({
      ok: true,
    });
  });

  it('keeps an existing session working during a lockout', () => {
    for (let i = 0; i < 10; i++) requireAdminStatus(bad);
    const { value } = createAdminSession();
    const cookie = { cookie: `showrunner_admin=${encodeURIComponent(value)}` };
    expect(status(() => requireAdmin(req(cookie)))).toBe(200);
    expect(status(() => requireAdmin(req()))).toBe(401);
  });

  it('counts per-device endpoints separately, so display noise cannot lock out login', () => {
    for (let i = 0; i < 10; i++) expect(isAdminRequest(req(bad), 'device')).toBe(false);
    expect(isAdminRequest(req(good), 'device')).toBe(false);
    expect(status(() => requireAdmin(req(good)))).toBe(200);
  });

  function requireAdminStatus(headers: Record<string, string>) {
    return status(() => requireAdmin(req(headers)));
  }
});

describe('readCookie', () => {
  it('treats malformed percent-encoding as no cookie instead of throwing', () => {
    expect(readCookie(req({ cookie: 'showrunner_admin=%E0%A4%A' }), 'showrunner_admin')).toBe(
      undefined,
    );
    expect(status(() => requireAdmin(req({ cookie: 'showrunner_admin=%' })))).toBe(401);
  });
});

describe('safeNextPath', () => {
  it('keeps paths on this site', () => {
    expect(safeNextPath('/devices')).toBe('/devices');
    expect(safeNextPath('/screens/abc?tab=ai#top')).toBe('/screens/abc?tab=ai#top');
  });

  it('falls back to / for anything that could leave the site', () => {
    for (const next of [
      '//evil.example',
      '/\\evil.example',
      '/.//evil.example',
      '/..//evil.example',
      '/a/..//evil.example',
      '/%2e//evil.example',
      '/\t/evil.example',
      '/\n/evil.example',
      'https://evil.example',
      'javascript:alert(1)',
      'devices',
      '',
      undefined,
      ['/devices'],
    ]) {
      expect(safeNextPath(next)).toBe('/');
    }
  });
});
