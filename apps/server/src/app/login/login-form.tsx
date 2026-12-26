'use client';

import { useState } from 'react';

export function LoginForm({ next }: { next: string }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const password = new FormData(event.currentTarget).get('password');
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (res.ok) {
      window.location.assign(next);
      return;
    }
    const body: unknown = await res.json().catch(() => null);
    const message =
      typeof body === 'object' &&
      body !== null &&
      'error' in body &&
      typeof body.error === 'object' &&
      body.error !== null &&
      'message' in body.error &&
      typeof body.error.message === 'string'
        ? body.error.message
        : null;
    setError(message ?? 'Login failed');
    setPending(false);
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-3">
      <label className="ui-label text-ink" htmlFor="password">
        Admin password
      </label>
      {/* oxlint-disable jsx-a11y/no-autofocus -- Single-field login form; focusing the sole password input on mount is intentional and does not skip other controls. */}
      <input
        id="password"
        name="password"
        type="password"
        autoFocus
        required
        className="h-10 rounded border border-ink bg-white px-3 text-sm"
      />
      {/* oxlint-enable jsx-a11y/no-autofocus */}
      {error && <p className="text-sm text-danger">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="h-10 rounded bg-signal px-5 ui-label text-white hover:bg-ink hover:text-signal-tint disabled:opacity-50"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
