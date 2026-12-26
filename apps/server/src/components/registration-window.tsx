'use client';

import { useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useState } from 'react';

import type { RegistrationStatus } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';

import { Badge, Button, Card, ErrorText } from './ui';

function countdown(closesAt: string, now: number): string {
  const left = Math.max(0, Math.round((Date.parse(closesAt) - now) / 1000));
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

interface RegistrationContextValue {
  status: RegistrationStatus;
  open: boolean;
  panelVisible: boolean;
  pending: boolean;
  error: string | null;
  now: number;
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
  const [now, setNow] = useState(() => Date.now());
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [panelVisible, setPanelVisible] = useState(open);

  // Tick the countdown; once it hits zero, re-render from the server so the window reads closed.
  useEffect(() => {
    if (!open) return;
    const id = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (status.closesAt && Date.parse(status.closesAt) <= t) router.refresh();
    }, 1000);
    return () => clearInterval(id);
  }, [open, status.closesAt, router]);

  async function set(openNext: boolean) {
    setPending(true);
    setError(null);
    try {
      await api('/api/devices/registration', { method: 'PUT', body: { open: openNext } });
      setPanelVisible(openNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
      setPanelVisible(true);
    } finally {
      setPending(false);
    }
  }

  function onTrigger() {
    if (status.mode === 'secret' || open) {
      setPanelVisible((v) => !v);
    } else {
      void set(true);
    }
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
        closeNow: () => void set(false),
        hidePanel: () => setPanelVisible(false),
      }}
    >
      {children}
    </RegistrationContext.Provider>
  );
}

/** Primary header action; keeps the documented "Add a display" label. */
export function RegistrationTrigger() {
  const { pending, open, panelVisible, onTrigger } = useRegistration();
  return (
    <div className="flex flex-wrap items-center gap-2">
      {open && !panelVisible && <Badge tone="green">Registration open</Badge>}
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
        <p className="text-subtle text-sm break-words">
          This server has <code>DEVICE_SHARED_SECRET</code> set, so displays register at any time by
          sending it. Install the app with this server&apos;s address and the secret; the
          display&apos;s pairing code appears under Waiting to be claimed within a minute.
        </p>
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
          <Badge tone="green">Open · {countdown(status.closesAt!, now)} left</Badge>
        ) : (
          <Badge tone="gray">Closed</Badge>
        )
      }
    >
      <p className="text-subtle text-sm">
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
