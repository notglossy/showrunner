import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { proxy } from '@/proxy';

import { hostnameOf, isAllowedHost, parseAllowedHosts } from './hosts';

describe('hostnameOf', () => {
  it('drops the port, case and trailing dot', () => {
    expect(hostnameOf('Kiosk.LOCAL:3000')).toBe('kiosk.local');
    expect(hostnameOf('server.lan.')).toBe('server.lan');
    expect(hostnameOf('[fe80::1]:3000')).toBe('[fe80::1]');
    expect(hostnameOf('192.168.1.5')).toBe('192.168.1.5');
  });

  it('returns null for a missing or malformed header', () => {
    for (const bad of [null, '', ' ', 'a b', 'user@host', 'host/path', '[::1', 'host:port'])
      expect(hostnameOf(bad)).toBeNull();
  });
});

describe('isAllowedHost', () => {
  it('allows names that cannot be rebound: IPs, localhost, single labels and home-network suffixes', () => {
    for (const host of [
      '192.168.1.5:3000',
      '10.0.0.2',
      '127.0.0.1:3000',
      '[::1]:3000',
      '[fd00::10]',
      'localhost:3000',
      'app.localhost',
      'showrunner:3000',
      'nas',
      'kiosk.local',
      'server.lan:3000',
      'server.home.arpa',
    ])
      expect(isAllowedHost(host), host).toBe(true);
  });

  it('refuses public-style names, which is what a rebinding page arrives with', () => {
    for (const host of [
      'evil.example',
      'evil.example:3000',
      'rebind.attacker.net',
      // Not IP literals to this check, whatever a resolver makes of them.
      '192.168.1.5.evil.example',
      '0x7f.0.0.1.evil.example',
      '999.1.1.1',
      '1.2.3',
      'kiosk.localx',
      'kiosk.notlan',
      'local.evil.example',
      null,
      '',
    ])
      expect(isAllowedHost(host), String(host)).toBe(false);
  });

  it('allows extra hosts from ALLOWED_HOSTS, exact or by suffix', () => {
    const extra = parseAllowedHosts(' Dash.Example.com , .home.example.net,*.corp.example ,,');
    expect(extra).toEqual(['dash.example.com', '.home.example.net', '.corp.example']);
    expect(isAllowedHost('dash.example.com:3000', extra)).toBe(true);
    expect(isAllowedHost('kiosk.home.example.net', extra)).toBe(true);
    expect(isAllowedHost('a.b.corp.example', extra)).toBe(true);
    expect(isAllowedHost('other.example.com', extra)).toBe(false);
    expect(isAllowedHost('evildash.example.com', extra)).toBe(false);
    expect(isAllowedHost('home.example.net.evil.example', extra)).toBe(false);
  });
});

describe('proxy', () => {
  afterEach(() => vi.unstubAllEnvs());
  const call = (host: string, path = '/api/health') =>
    proxy(new NextRequest(`http://placeholder${path}`, { headers: { host } }));

  it('lets expected hosts through', () => {
    expect(call('192.168.1.5:3000').headers.get('x-middleware-next')).toBe('1');
  });

  it('answers 421 to an unexpected host on every path, without echoing it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    for (const path of ['/api/health', '/device/abc', '/kiosk/runtime.js', '/login']) {
      const res = call('<script>.evil.example', path);
      expect(res.status, path).toBe(421);
      const body = await res.text();
      expect(body).toContain('ALLOWED_HOSTS');
      expect(body).not.toContain('<script>');
    }
  });

  it('honours ALLOWED_HOSTS', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(call('dash.example.com').status).toBe(421);
    vi.stubEnv('ALLOWED_HOSTS', 'dash.example.com');
    expect(call('dash.example.com').headers.get('x-middleware-next')).toBe('1');
  });

  describe('behind a reverse proxy that rewrites Host', () => {
    const via = (forwarded: string) =>
      proxy(
        new NextRequest('http://placeholder/api/auth/login', {
          method: 'POST',
          headers: { host: 'showrunner:3000', 'x-forwarded-host': forwarded },
        }),
      );

    it('refuses a forwarded name that is not ours, wherever it is in the list', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      warn.mockClear();
      for (const forwarded of [
        'fwd.evil.example',
        'nas, fwd.evil.example',
        'fwd.evil.example, nas',
      ])
        expect(via(forwarded).status, forwarded).toBe(421);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls[0]![0]).toContain('"fwd.evil.example"');
    });

    it('lets expected forwarded names through', () => {
      vi.stubEnv('ALLOWED_HOSTS', 'dash.example.com');
      for (const forwarded of ['dash.example.com', 'dash.example.com, showrunner:3000', 'nas', ''])
        expect(via(forwarded).headers.get('x-middleware-next'), forwarded).toBe('1');
    });

    it('does not let an allowed forwarded name excuse an unexpected Host', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      const headers = { host: 'evil.example', 'x-forwarded-host': 'nas' };
      expect(proxy(new NextRequest('http://placeholder/', { headers })).status).toBe(421);
    });
  });
});
