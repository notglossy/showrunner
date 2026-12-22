import { describe, expect, it } from 'vitest';

import { ApiError } from '@/lib/api/http';

import { createAdminSession, requireAdmin } from './admin';

const HOST = '192.168.1.34:3000';
const session = { cookie: `showrunner_admin=${createAdminSession().value}` };

function status(method: string, headers: Record<string, string>): number {
  try {
    requireAdmin(new Request(`http://${HOST}/api/screens`, { method, headers }));
    return 200;
  } catch (err) {
    if (err instanceof ApiError) return err.status;
    throw err;
  }
}

describe('admin cookie on writes', () => {
  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'refuses %s from another port on the same host',
    (method) => {
      const headers = { ...session, host: HOST, origin: 'http://192.168.1.34:8096' };
      expect(status(method, headers)).toBe(403);
    },
  );

  it('refuses an opaque or malformed origin', () => {
    expect(status('POST', { ...session, host: HOST, origin: 'null' })).toBe(403);
    expect(status('POST', { ...session, host: HOST, origin: 'nonsense' })).toBe(403);
  });

  it('accepts the dashboard itself', () => {
    expect(status('POST', { ...session, host: HOST, origin: `http://${HOST}` })).toBe(200);
    expect(status('POST', { ...session, host: 'NAS:3000', origin: 'http://nas:3000' })).toBe(200);
  });

  it('accepts the dashboard behind a proxy that rewrites Host', () => {
    const proxied = { ...session, host: 'showrunner:3000', origin: 'https://dash.example.com' };
    expect(status('POST', proxied)).toBe(403);
    expect(status('POST', { ...proxied, 'x-forwarded-host': 'dash.example.com' })).toBe(200);
    expect(status('POST', { ...proxied, 'sec-fetch-site': 'same-origin' })).toBe(200);
  });

  it('trusts the browser when it says the request is not same-origin', () => {
    const headers = { ...session, host: HOST, origin: `http://${HOST}` };
    expect(status('POST', { ...headers, 'sec-fetch-site': 'same-site' })).toBe(403);
  });

  it('leaves reads, clients without an Origin, and Bearer callers alone', () => {
    const foreign = { host: HOST, origin: 'http://192.168.1.34:8096' };
    expect(status('GET', { ...session, ...foreign })).toBe(200);
    expect(status('POST', { ...session, host: HOST })).toBe(200);
    expect(status('POST', { ...foreign, authorization: 'Bearer test-admin-password' })).toBe(200);
    expect(
      status('POST', { ...session, ...foreign, authorization: 'Bearer test-admin-password' }),
    ).toBe(200);
  });
});
