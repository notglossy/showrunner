'use client';

import Link from 'next/link';
import { useEffect, useId, useRef, useState } from 'react';

import { DeleteDevice } from './device-actions';

/** Trailing row actions behind a compact disclosure; only rendered on narrow viewports. */
export function DeviceRowActions({
  deviceId,
  name,
  href,
}: {
  deviceId: string;
  name: string;
  href: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const firstLinkRef = useRef<HTMLAnchorElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    firstLinkRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      // Leave Escape to an open modal (e.g. a confirm dialog) so it keeps focus handling.
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]'))
        return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative shrink-0"
      onBlur={(e) => {
        // A native confirmation can blur the button without moving focus to another control.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${name}`}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex size-11 items-center justify-center rounded border border-transparent text-subtle hover:border-divider hover:bg-well hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 aria-expanded:border-divider aria-expanded:bg-well aria-expanded:text-ink"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.75" />
          <circle cx="12" cy="12" r="1.75" />
          <circle cx="12" cy="19" r="1.75" />
        </svg>
      </button>
      <div
        id={menuId}
        hidden={!open}
        className="absolute top-full right-0 z-30 mt-1 w-52 max-w-[calc(100vw-3rem)] rounded border border-divider bg-ground p-3 shadow-lg"
      >
        <Link
          ref={firstLinkRef}
          href={href}
          className="block py-1 text-sm font-medium text-ink underline-offset-2 hover:underline"
        >
          View details
        </Link>
        <div className="mt-2 border-t border-divider pt-2">
          <DeleteDevice deviceId={deviceId} name={name} />
        </div>
      </div>
    </div>
  );
}
