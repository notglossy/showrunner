const FALLBACK = '/';
const BASE = 'http://showrunner.invalid';

/**
 * Where to go after login: `next` when it is a path on this site, otherwise "/".
 * Parsed the way a browser resolves it, because "/\host" and "/<tab>/host" start with a single
 * slash and still navigate to another origin.
 */
export function safeNextPath(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/')) return FALLBACK;
  // Browsers treat "\" as "/" and drop tabs and newlines; nothing legitimate contains them.
  // oxlint-disable-next-line no-control-regex -- Intentionally rejects backslashes and C0 control characters that browsers strip or normalize into path separators.
  if (/[\\\u0000-\u001f]/.test(next)) return FALLBACK;
  let url: URL;
  try {
    url = new URL(next, BASE);
  } catch {
    return FALLBACK;
  }
  if (url.origin !== BASE) return FALLBACK;
  // Dot segments collapse while parsing: "/.//host" comes out as "//host", another origin again.
  if (url.pathname.startsWith('//')) return FALLBACK;
  return `${url.pathname}${url.search}${url.hash}`;
}
