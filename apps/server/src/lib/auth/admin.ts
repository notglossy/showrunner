import { ApiError, tooManyAttempts, unauthorized } from '@/lib/api/http';
import { env } from '@/lib/env';

import { hmacSha256, safeEqual, sha256 } from './crypto';
import { createAttemptLimiter } from './limiter';
import { isSameOriginWrite } from './origin';

export const ADMIN_COOKIE = 'showrunner_admin';
export const ADMIN_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

// Derived from the password, so changing ADMIN_PASSWORD invalidates every session.
const sessionKey = () => sha256(`showrunner-admin-session:${env().ADMIN_PASSWORD}`);

/** True when `candidate` matches `ADMIN_PASSWORD` (constant-time compare). */
export function checkAdminPassword(candidate: string): boolean {
  return safeEqual(candidate, env().ADMIN_PASSWORD);
}

/**
 * Where a password was presented. Per-device endpoints get their own bucket: a display retrying
 * with a stale token lands on the Bearer check there, and that must not lock the owner out of login.
 */
export type PasswordScope = 'admin' | 'device';

const limiters = { admin: createAttemptLimiter(), device: createAttemptLimiter() };

export type PasswordAttempt = { ok: true } | { ok: false; retryAfterMs: number };

/**
 * Checks a presented admin password against the failed-attempt limiter. While the scope is locked
 * out nothing is compared, so the right password is refused too; `retryAfterMs` is then above 0.
 */
export function attemptAdminPassword(
  candidate: string,
  scope: PasswordScope = 'admin',
  now = Date.now(),
): PasswordAttempt {
  const limiter = limiters[scope];
  const retryAfterMs = limiter.lockedFor(now);
  if (retryAfterMs > 0) return { ok: false, retryAfterMs };
  if (checkAdminPassword(candidate)) return { ok: true };
  limiter.fail(now);
  return { ok: false, retryAfterMs: 0 };
}

/** Clears failed-attempt counts and lockouts. Tests only. */
export function resetPasswordLimiters(): void {
  limiters.admin.reset();
  limiters.device.reset();
}

/** Cookie value: `v1.<expiresAtMs>.<hmac>`. */
export function createAdminSession(now = Date.now()): { value: string; expiresAt: Date } {
  const expiresAt = now + ADMIN_SESSION_MS;
  const payload = `v1.${expiresAt}`;
  return {
    value: `${payload}.${hmacSha256(sessionKey(), payload)}`,
    expiresAt: new Date(expiresAt),
  };
}

/** True when the admin session cookie value is intact, untampered, and unexpired. */
export function verifyAdminSession(value: string | undefined, now = Date.now()): boolean {
  if (!value) return false;
  const [version, expires, mac] = value.split('.');
  if (version !== 'v1' || !expires || !mac) return false;
  if (!safeEqual(mac, hmacSha256(sessionKey(), `${version}.${expires}`))) return false;
  return Number(expires) > now;
}

/** Reads a named cookie value from the request, or undefined when absent or not decodable. */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.get('cookie');
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k !== name) continue;
    try {
      return decodeURIComponent(rest.join('='));
    } catch {
      // Malformed percent-encoding: an invalid credential, not a server error.
      return undefined;
    }
  }
  return undefined;
}

/** Extracts the bearer token from `Authorization`, or undefined when absent. */
export function bearerToken(req: Request): string | undefined {
  const header = req.headers.get('authorization');
  const match = header?.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim();
}

/**
 * Admin = valid session cookie, or `Authorization: Bearer <ADMIN_PASSWORD>`. Bearer guesses are
 * rate limited per `scope`; during a lockout a Bearer password is refused and the cookie still works.
 */
export function isAdminRequest(req: Request, scope: PasswordScope = 'admin'): boolean {
  if (verifyAdminSession(readCookie(req, ADMIN_COOKIE))) return true;
  const bearer = bearerToken(req);
  return bearer !== undefined && attemptAdminPassword(bearer, scope).ok;
}

/**
 * Throws 401 unless the admin session cookie or bearer password checks out, 403 when only the cookie
 * vouches for a write that another origin sent, or 429 while Bearer passwords are locked out after
 * repeated failures.
 */
export function requireAdmin(req: Request): void {
  const session = verifyAdminSession(readCookie(req, ADMIN_COOKIE));
  if (session && isSameOriginWrite(req)) return;
  const bearer = bearerToken(req);
  if (bearer === undefined) {
    if (session) throw new ApiError(403, 'forbidden', 'Request came from another origin');
    throw unauthorized();
  }
  const attempt = attemptAdminPassword(bearer);
  if (attempt.ok) return;
  if (attempt.retryAfterMs > 0) throw tooManyAttempts(attempt.retryAfterMs);
  throw unauthorized();
}

/** `Set-Cookie` value that stores the admin session until `expiresAt`. */
export function adminCookieHeader(value: string, expiresAt: Date, secure: boolean): string {
  return [
    `${ADMIN_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expiresAt.toUTCString()}`,
    ...(secure ? ['Secure'] : []),
  ].join('; ');
}

/** `Set-Cookie` value that clears the admin session cookie immediately. */
export function clearAdminCookieHeader(): string {
  return `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
