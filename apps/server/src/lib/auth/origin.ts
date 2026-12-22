const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Whether a cookie-authenticated request may change state: false when a browser sent it from another
 * origin. SameSite=Lax is not enough, because sites ignore the port: a page from any other service
 * on this host (nas:8096) is same-site with the dashboard (nas:3000) and gets the cookie attached.
 */
export function isSameOriginWrite(req: Request): boolean {
  if (SAFE_METHODS.has(req.method)) return true;
  // Pages cannot set this header. Browsers omit it on plain-HTTP LAN addresses, hence the rest.
  const site = req.headers.get('sec-fetch-site');
  if (site) return site === 'same-origin';
  const origin = req.headers.get('origin');
  // Browsers send Origin with every write; without one this is curl or a script, not a web page.
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false; // includes the opaque origin, "null"
  }
  // A page cannot forge X-Forwarded-Host either: adding it forces a CORS preflight, which fails here.
  const forwarded = req.headers.get('x-forwarded-host')?.split(',')[0];
  return [req.headers.get('host'), forwarded].some((h) => h?.trim().toLowerCase() === host);
}
