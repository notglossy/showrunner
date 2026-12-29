'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

import type { RegistrationStatus } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';

import { Badge, Button, Card, ErrorText } from './ui';

/** Remaining time as m:ss, rounding up so an open window never reads 0:00. */
export function formatCountdown(closesAt: string, now: number): string {
  const left = Math.max(0, Math.ceil((Date.parse(closesAt) - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** True once per closesAt timestamp when the deadline has passed, so expiry refreshes never loop. */
export function shouldRefreshExpiredWindow(
  closesAt: string | null,
  now: number,
  refreshedFor: string | null,
): boolean {
  if (!closesAt || refreshedFor === closesAt) return false;
  return Date.parse(closesAt) <= now;
}

export function registrationErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.detail || 'Could not update registration.';
  if (err instanceof Error && err.message) return err.message;
  return 'Could not update registration. Please try again.';
}

/** True only when an active window sees an unclaimed ID that was not present on the previous render. */
export function shouldAutoExpandUnclaimed(
  windowActive: boolean,
  previousIds: readonly string[],
  currentIds: readonly string[],
): boolean {
  if (!windowActive) return false;
  const previous = new Set(previousIds);
  return currentIds.some((id) => !previous.has(id));
}

/** Native disclosure that opens for new arrivals without stealing focus or overriding manual collapse. */
export function UnclaimedDisclosure({
  windowActive,
  ids,
  className,
  children,
}: {
  windowActive: boolean;
  ids: string[];
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const previousIdsRef = useRef(ids);

  useEffect(() => {
    if (shouldAutoExpandUnclaimed(windowActive, previousIdsRef.current, ids)) {
      if (ref.current) ref.current.open = true;
    }
    previousIdsRef.current = ids;
  }, [windowActive, ids]);

  if (ids.length === 0) return null;

  return (
    <details ref={ref} className={className}>
      {children}
    </details>
  );
}

interface RegistrationContextValue {
  status: RegistrationStatus;
  open: boolean;
  panelVisible: boolean;
  pending: boolean;
  error: string | null;
  now: number | null;
  onTrigger: () => void;
  closeNow: () => void;
  hidePanel: () => void;
}

const RegistrationContext = createContext<RegistrationContextValue | null>(null);

function useRegistration(): RegistrationContextValue {
  const ctx = useContext(RegistrationContext);
  if (!ctx) throw new Error('Registration components must be used inside RegistrationProvider');
  return ctx;
}

/** Shares registration window state between the page header trigger and the compact panel. */
export function RegistrationProvider({
  status,
  children,
}: {
  status: RegistrationStatus;
  children: ReactNode;
}) {
  const router = useRouter();
  const open = status.mode === 'window' && status.open && status.closesAt !== null;
  // Null until mount so server and client first render match and idle pages re-sync immediately.
  const [now, setNow] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState(open);
  const expiryRefreshedFor = useRef<string | null>(null);

  // One timer drives both the countdown and a single expiry refresh.
  useEffect(() => {
    if (!open) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (shouldRefreshExpiredWindow(status.closesAt, t, expiryRefreshedFor.current)) {
        expiryRefreshedFor.current = status.closesAt;
        router.refresh();
      }
    };
    tick();
    const id = setInterval(tick, 1000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [open, status.closesAt, router]);

  async function set(openNext: boolean) {
    if (pendingRef.current) return;
    pendingRef.current = true;
    setPending(true);
    setError(null);
    try {
      await api('/api/devices/registration', { method: 'PUT', body: { open: openNext } });
      setPanelVisible(openNext);
      router.refresh();
    } catch (err) {
      setError(registrationErrorMessage(err));
      setPanelVisible(true);
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  function onTrigger() {
    if (pendingRef.current) return;
    if (status.mode === 'secret' || open) {
      setPanelVisible((v) => !v);
    } else {
      void set(true);
    }
  }

  function closeNow() {
    if (pendingRef.current) return;
    void set(false);
  }

  return (
    <RegistrationContext.Provider
      value={{
        status,
        open,
        panelVisible,
        pending,
        error,
        now,
        onTrigger,
        closeNow,
        hidePanel: () => setPanelVisible(false),
      }}
    >
      {children}
    </RegistrationContext.Provider>
  );
}

/** Primary header action; keeps the documented "Add a display" label. */
export function RegistrationTrigger() {
  const { status, pending, open, panelVisible, now, onTrigger, closeNow } = useRegistration();
  const countdownText =
    open && now !== null && status.closesAt
      ? `Registration open · ${formatCountdown(status.closesAt, now)} left`
      : 'Registration open';
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {open && !panelVisible && (
        <>
          <div className="max-w-full">
            <Badge tone="green">{countdownText}</Badge>
          </div>
          <Button variant="secondary" size="sm" onClick={closeNow} disabled={pending}>
            Close now
          </Button>
        </>
      )}
      <Button variant="primary" onClick={onTrigger} disabled={pending}>
        Add a display
      </Button>
    </div>
  );
}

/** Compact panel shown only while registration or its instructions are needed. */
export function RegistrationWindow() {
  const { status, open, panelVisible, pending, error, now, closeNow, hidePanel } =
    useRegistration();

  if (!panelVisible) return null;

  if (status.mode === 'secret') {
    return (
      <Card
        title="Add a display"
        className="mb-4"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="gray">Shared secret</Badge>
            <Button variant="ghost" size="sm" onClick={hidePanel}>
              Hide
            </Button>
          </div>
        }
      >
        <p className="text-sm text-subtle">
          Displays can register at any time with the shared secret. Install the app with this
          server&apos;s address and the secret; the display&apos;s pairing code appears under
          Waiting to be claimed within a minute.
        </p>
        <details className="mt-2 text-xs text-subtle">
          <summary className="cursor-pointer underline underline-offset-2 hover:text-ink">
            Server configuration
          </summary>
          <p className="mt-2">
            Registration uses the server&apos;s <code>DEVICE_SHARED_SECRET</code> setting.
          </p>
        </details>
        <ErrorText>{error}</ErrorText>
      </Card>
    );
  }

  return (
    <Card
      title="Add a display"
      className="mb-4"
      actions={
        open ? (
          <Badge tone="green">
            {now !== null && status.closesAt
              ? `Open · ${formatCountdown(status.closesAt, now)} left`
              : 'Open'}
          </Badge>
        ) : (
          <Badge tone="gray">Closed</Badge>
        )
      }
    >
      <p className="text-sm break-words text-subtle">
        {open
          ? 'Open for up to 10 min, closing once you claim a display. Point the app at this server; its code appears under Waiting to be claimed.'
          : 'Opens for 10 minutes. Displays you have already claimed reconnect on their own.'}
      </p>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {open && (
          <Button variant="secondary" size="sm" onClick={closeNow} disabled={pending}>
            Close now
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={hidePanel}>
          Hide
        </Button>
      </div>
      <ErrorText>{error}</ErrorText>
    </Card>
  );
}
