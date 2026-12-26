'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { api, ApiClientError } from '@/lib/client/api';

import { Button, ErrorText, inputBase } from './ui';

/** Claim by pairing code. Pass `pairingCode` to pre-fill (unclaimed device card) or omit for manual entry. */
export function ClaimDevice({
  pairingCode,
  defaultName,
}: {
  pairingCode?: string;
  defaultName?: string;
}) {
  const router = useRouter();
  const [code, setCode] = useState(pairingCode ?? '');
  const [name, setName] = useState(defaultName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [addedId, setAddedId] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError(null);
    setAddedId(null);
    try {
      const res = await api<{ device: { id: string } }>('/api/devices/claim', {
        method: 'POST',
        body: { pairingCode: code, name },
      });
      if (pairingCode !== undefined) {
        // Prefilled forms unmount once the claimed detail renders; keep the button disabled until then.
        router.push(`/devices/${res.device.id}`);
        router.refresh();
        return;
      }
      setCode(pairingCode ?? '');
      setName(defaultName ?? '');
      setAddedId(res.device.id);
      router.refresh();
      setPending(false);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
      setPending(false);
    }
  }

  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {!pairingCode && (
          <input
            className={`${inputBase} w-28 max-w-full font-mono uppercase`}
            aria-label="Pairing code"
            placeholder="Code"
            value={code}
            maxLength={6}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        )}
        <input
          className={`${inputBase} min-w-32 flex-1`}
          aria-label="Display name"
          placeholder="Name, e.g. Kitchen"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? 'Claiming…' : 'Claim'}
        </Button>
      </div>
      {addedId && (
        <output className="block text-sm">
          Display added —{' '}
          <Link className="underline underline-offset-2" href={`/devices/${addedId}`}>
            View display
          </Link>
        </output>
      )}
      {error && (
        <div role="alert">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
    </form>
  );
}
