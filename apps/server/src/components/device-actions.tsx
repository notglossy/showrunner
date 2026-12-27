'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

import type { DeviceCommandRequest } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';

import type { Option } from './assignment-select';
import {
  commandErrorMessage,
  formatCommandOutcome,
  pageCommandAvailability,
} from './device-command-feedback';
import { FeedbackText, type FeedbackMessage } from './inline-feedback';
import { Button, ErrorText, inputBase, inputClass } from './ui';

type CommandGroup = 'page' | 'navigate' | 'kiosk';

type GroupFeedback = { result: FeedbackMessage | null; pending: boolean };

const EMPTY_FEEDBACK: GroupFeedback = { result: null, pending: false };

function GroupFeedbackText({ feedback }: { feedback: GroupFeedback }) {
  const statusRef = useRef<HTMLParagraphElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const isError = feedback.result?.tone === 'error';

  useEffect(() => {
    const el = feedback.result?.tone === 'error' ? errorRef.current : statusRef.current;
    if (!el || !feedback.result) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 0 || rect.bottom > window.innerHeight) {
      el.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
  }, [feedback.result]);

  // Keep both live regions in the accessibility tree before their text changes.
  return (
    <>
      <FeedbackText
        ref={statusRef}
        tone={isError ? 'info' : (feedback.result?.tone ?? 'info')}
        className="text-sm break-words"
      >
        {isError ? null : feedback.result?.text}
      </FeedbackText>
      <FeedbackText ref={errorRef} tone="error" className="text-sm break-words">
        {isError ? feedback.result?.text : null}
      </FeedbackText>
    </>
  );
}

export function DeviceCommands({
  deviceId,
  screens,
  claimed,
  strict,
  online,
  connected,
}: {
  deviceId: string;
  screens: Option[];
  claimed: boolean;
  strict: boolean;
  online: boolean;
  connected: boolean;
}) {
  const router = useRouter();
  const pickerId = useId();
  const liveAvailability = pageCommandAvailability({ online, connected });
  const [screenId, setScreenId] = useState(screens[0]?.id ?? '');
  // A live refresh can drop the chosen screen from the options (e.g. built-ins hidden in Settings);
  // fall back to the first one so the select and "Show once" always agree.
  const selectedId = screens.some((s) => s.id === screenId) ? screenId : (screens[0]?.id ?? '');
  const [feedback, setFeedback] = useState<Record<CommandGroup, GroupFeedback>>({
    page: EMPTY_FEEDBACK,
    navigate: EMPTY_FEEDBACK,
    kiosk: EMPTY_FEEDBACK,
  });

  async function send(group: CommandGroup, command: DeviceCommandRequest) {
    if (feedback[group].pending) return;
    if (group !== 'kiosk' && !liveAvailability.available) {
      setFeedback((prev) => ({
        ...prev,
        [group]: {
          result: liveAvailability.reason ? { tone: 'error', text: liveAvailability.reason } : null,
          pending: false,
        },
      }));
      return;
    }
    setFeedback((prev) => ({
      ...prev,
      [group]: { result: null, pending: true },
    }));
    try {
      const { delivered, queued } = await api<{ delivered: number; queued?: boolean }>(
        `/api/devices/${deviceId}/commands`,
        { method: 'POST', body: command },
      );
      router.refresh();
      setFeedback((prev) => ({
        ...prev,
        [group]: {
          result: formatCommandOutcome(command, { delivered, queued }),
          pending: false,
        },
      }));
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [group]: { result: commandErrorMessage(err), pending: false },
      }));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {liveAvailability.reason && <p className="text-sm text-subtle">{liveAvailability.reason}</p>}
      <div className="flex flex-col gap-2" aria-busy={feedback.page.pending || undefined}>
        <div className="flex flex-wrap gap-2">
          <Button
            onClick={() => void send('page', { type: 'reload' })}
            disabled={!liveAvailability.available || feedback.page.pending}
          >
            Reload page
          </Button>
          <Button
            onClick={() => void send('page', { type: 'refreshData' })}
            disabled={!liveAvailability.available || feedback.page.pending}
          >
            Refresh data
          </Button>
        </div>
        <GroupFeedbackText feedback={feedback.page} />
      </div>
      {claimed && screens.length > 0 && (
        <div className="flex flex-col gap-1.5" aria-busy={feedback.navigate.pending || undefined}>
          <label htmlFor={pickerId} className="ui-label text-ink">
            Screen to show once
          </label>
          <div className="flex flex-wrap gap-2">
            <select
              id={pickerId}
              className={`${inputBase} w-full min-w-0 sm:w-auto sm:min-w-48 sm:flex-1`}
              value={selectedId}
              onChange={(e) => setScreenId(e.target.value)}
              disabled={!liveAvailability.available || feedback.navigate.pending}
            >
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <Button
              onClick={() => void send('navigate', { type: 'navigate', screenId: selectedId })}
              disabled={!liveAvailability.available || !selectedId || feedback.navigate.pending}
            >
              Show once
            </Button>
          </div>
          <GroupFeedbackText feedback={feedback.navigate} />
        </div>
      )}
      <p className="ui-caption text-subtle">
        &ldquo;Show once&rdquo; switches the display without changing its assignment; on a playlist,
        the chosen screen gets one full dwell before rotation resumes.
      </p>
      <div className="flex flex-col gap-2" aria-busy={feedback.kiosk.pending || undefined}>
        <div className="mt-1 flex flex-wrap gap-2 border-t border-divider pt-3">
          <Button
            onClick={() => void send('kiosk', { type: 'openExitMenu' })}
            disabled={feedback.kiosk.pending}
          >
            Open exit menu
          </Button>
          <Button
            onClick={() => void send('kiosk', { type: 'openSettings' })}
            disabled={feedback.kiosk.pending}
          >
            Open Android settings
          </Button>
          {strict && (
            <Button
              variant="danger"
              disabled={feedback.kiosk.pending}
              onClick={() => {
                if (
                  window.confirm(
                    'Leave strict mode? The app stops being device owner; it stays the Home app.',
                  )
                ) {
                  void send('kiosk', { type: 'exitStrictMode' });
                }
              }}
            >
              Leave strict mode
            </Button>
          )}
        </div>
        <GroupFeedbackText feedback={feedback.kiosk} />
      </div>
      <p className="ui-caption text-subtle">
        Kiosk commands run on the display itself and are available even while the page is
        disconnected. They are queued for the device&apos;s next heartbeat and expire after 5
        minutes. The exit menu opens without asking for the PIN when sent from here.
      </p>
    </div>
  );
}

export function RenameDevice({ deviceId, name }: { deviceId: string; name: string | null }) {
  const router = useRouter();
  const [value, setValue] = useState(name ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api(`/api/devices/${deviceId}`, { method: 'PATCH', body: { name: value } });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    }
  }

  return (
    <form onSubmit={(e) => void save(e)} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input
          className={`${inputClass} min-w-0 flex-1`}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setSaved(false);
          }}
          required
        />
        <Button type="submit" disabled={value === (name ?? '')}>
          {saved ? 'Saved' : 'Rename'}
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </form>
  );
}

/** Outline trash can, sized by the surrounding font. */
function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
      <path d="M19 6l-1 14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1L5 6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

/**
 * Deletes a device after a confirm. `icon` renders a compact trash button for list rows; pass
 * `redirectTo` from pages that stop existing with the device (its detail page), list pages just
 * refresh in place.
 */
export function DeleteDevice({
  deviceId,
  name,
  icon = false,
  redirectTo,
}: {
  deviceId: string;
  name: string;
  icon?: boolean;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  async function remove() {
    if (pending) return;
    if (
      !window.confirm(
        `Delete "${name}"? If the app is still running it will register again and show a new pairing code.`,
      )
    )
      return;
    setPending(true);
    setError(null);
    try {
      await api(`/api/devices/${deviceId}`, { method: 'DELETE' });
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }
  if (icon) {
    return (
      <div className="flex flex-col items-end gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="text-subtle hover:text-danger"
          onClick={() => void remove()}
          disabled={pending}
          aria-label={`Delete ${name}`}
          title="Delete"
        >
          <TrashIcon />
        </Button>
        <ErrorText>{error}</ErrorText>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <Button
        variant="danger"
        onClick={() => void remove()}
        aria-disabled={pending}
        className="aria-disabled:cursor-not-allowed aria-disabled:opacity-50"
      >
        {pending ? 'Deleting…' : 'Delete device'}
      </Button>
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
