// DNS rebinding: a page on a public domain re-points its own name at this server's LAN address and
// then talks to it as same-origin. The browser still sends the page's name in Host, so refusing
// names that are not ours stops it. Kept free of imports: proxy.ts runs before the app.

/** Suffixes no public domain can end with, so a name under them cannot be an attacker's. */
const HOME_SUFFIXES = ['.localhost', '.local', '.lan', '.home.arpa'];

const IPV4 = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6 = /^\[[0-9a-f:.]+\]$/;
const NAME = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

/** The host part of a Host header, lower-cased, without port or trailing dot; null when unusable. */
export function hostnameOf(header: string | null | undefined): string | null {
  const value = header?.trim().toLowerCase();
  if (!value) return null;
  const match = /^(\[[^\]]+\]|[^:]+)(:\d+)?$/.exec(value);
  if (!match) return null;
  const host = match[1]!.replace(/\.$/, '');
  return IPV6.test(host) || NAME.test(host) ? host : null;
}

/** Splits the ALLOWED_HOSTS variable: comma-separated names; ".example.com" or "*.example.com" allows subdomains. */
export function parseAllowedHosts(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase().replace(/^\*\./, '.').replace(/:\d+$/, ''))
    .filter(Boolean);
}

/**
 * Whether a request's Host header names this server. Allowed without configuration: IP literals,
 * localhost, single-label names and the home-network suffixes; `extra` adds names from ALLOWED_HOSTS.
 */
export function isAllowedHost(header: string | null | undefined, extra: string[] = []): boolean {
  const host = hostnameOf(header);
  if (!host) return false;
  if (IPV6.test(host) || IPV4.test(host)) return true;
  if (!host.includes('.')) return true;
  if (HOME_SUFFIXES.some((suffix) => host.endsWith(suffix))) return true;
  return extra.some((entry) => (entry.startsWith('.') ? host.endsWith(entry) : host === entry));
}
