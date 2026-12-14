import { type NextRequest, NextResponse } from 'next/server';

import { hostnameOf, isAllowedHost, parseAllowedHosts } from '@/lib/api/hosts';

// One line per unexpected name, so a misconfigured display retrying every few seconds stays readable.
const warned = new Set<string>();

/**
 * Runs before every request (pages, API, /device, /kiosk and static files): refuses a Host header
 * that does not name this server, which is what a DNS-rebinding page arrives with.
 */
export function proxy(request: NextRequest) {
  const header = request.headers.get('host');
  if (isAllowedHost(header, parseAllowedHosts(process.env.ALLOWED_HOSTS)))
    return NextResponse.next();

  const name = hostnameOf(header) ?? '(missing or malformed)';
  if (warned.size < 50 && !warned.has(name)) {
    warned.add(name);
    console.warn(
      `[showrunner] refused a request for host "${name}". If that is how you reach this server, add it to ALLOWED_HOSTS.`,
    );
  }
  // The name is not echoed: it is attacker-controlled text.
  return new NextResponse(
    'ShowRunner does not answer to this host name.\n\n' +
      'If this is the address you use for your server, add the name to ALLOWED_HOSTS in its .env ' +
      '(for example ALLOWED_HOSTS=dashboard.example.com) and restart it. ' +
      'IP addresses, localhost, single-word names and names ending in .local, .lan or .home.arpa ' +
      'work without it.\n',
    {
      status: 421,
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    },
  );
}
