'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import type { DeviceAssignment } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';

import { Button, inputClass } from './ui';

export interface Option {
  id: string;
  name: string;
}

const encode = (a: DeviceAssignment) =>
  a.type === 'none'
    ? 'none'
    : a.type === 'screen'
      ? `screen:${a.screenId}`
      : `playlist:${a.playlistId}`;

function decode(value: string): DeviceAssignment {
  const [type, id] = value.split(/:(.*)/s);
  if (type === 'screen' && id) return { type: 'screen', screenId: id };
  if (type === 'playlist' && id) return { type: 'playlist', playlistId: id };
  return { type: 'none' };
}

/** Screen/playlist picker that stages changes until Apply assignment is clicked. */
export function AssignmentSelect({
  deviceId,
  displayName,
  assignment,
  screens,
  playlists,
  disabled,
}: {
  deviceId: string;
  displayName: string;
  assignment: DeviceAssignment;
  screens: Option[];
  playlists: Option[];
  disabled?: boolean;
}) {
  const router = useRouter();
  const serverValue = encode(assignment);
  const [baseline, setBaseline] = useState(serverValue);
  const [lastServerValue, setLastServerValue] = useState(serverValue);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);
  const savingRef = useRef(false);

  // Track clean server refreshes immediately, but never overwrite an unsaved choice.
  if (serverValue !== lastServerValue) {
    setLastServerValue(serverValue);
    setBaseline(serverValue);
    if (draft === serverValue) setDraft(null);
  }

  const dirty = draft !== null && draft !== baseline;
  const value = draft ?? baseline;

  async function save() {
    if (savingRef.current || !dirty) return;
    const next = value;
    savingRef.current = true;
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await api(`/api/devices/${deviceId}`, {
        method: 'PATCH',
        body: { assignment: decode(next) },
      });
      setBaseline(next);
      setDraft(null);
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      savingRef.current = false;
      setPending(false);
    }
  }

  return (
    <div className="flex w-full max-w-none min-w-0 flex-col gap-1.5 lg:max-w-[230px]">
      <select
        aria-label={`Assignment for ${displayName}`}
        className={`${inputClass} max-w-full min-w-0`}
        value={value}
        disabled={disabled || pending}
        onChange={(e) => {
          const next = e.target.value;
          setDraft(next === baseline ? null : next);
          setError(null);
          setSaved(false);
        }}
      >
        <option value="none">— Nothing assigned —</option>
        <optgroup label="Screens">
          {screens.map((s) => (
            <option key={s.id} value={`screen:${s.id}`}>
              {s.name}
            </option>
          ))}
        </optgroup>
        {playlists.length > 0 && (
          <optgroup label="Playlists">
            {playlists.map((p) => (
              <option key={p.id} value={`playlist:${p.id}`}>
                ▶ {p.name}
              </option>
            ))}
          </optgroup>
        )}
      </select>
      {dirty && (
        <div>
          <Button
            size="sm"
            variant="primary"
            onClick={() => void save()}
            disabled={disabled || pending}
          >
            {pending ? 'Saving…' : 'Apply assignment'}
          </Button>
        </div>
      )}
      {pending && <output className="block text-xs text-subtle">Saving assignment…</output>}
      {!pending && saved && !dirty && (
        <output className="block text-xs text-ink">Assignment saved.</output>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
