'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type SaveCompletionAction =
  | { type: 'replace'; href: string }
  | { type: 'refresh' }
  | { type: 'defer' };

let handoffSlot: { key: string; read: () => unknown } | null = null;

export function createdHandoffKey(editBasePath: string, id: string): string {
  return `${editBasePath}:${id}`;
}

/**
 * Decides routing after a save resolves. Edits made after `sentSnapshot` keep a new-record editor
 * mounted (`defer`) so router.replace cannot discard them; once clean it replaces to `editHref`.
 * Already-canonical pages only refresh, which preserves client draft state.
 */
export function planSaveCompletion({
  sentSnapshot,
  currentSnapshot,
  pathname,
  editHref,
}: {
  sentSnapshot: string;
  currentSnapshot: string;
  pathname: string;
  editHref: string;
}): SaveCompletionAction {
  if (pathname === editHref) return { type: 'refresh' };
  if (sentSnapshot !== currentSnapshot) return { type: 'defer' };
  return { type: 'replace', href: editHref };
}

/** Stashes a live draft reader so a pending router.replace cannot drop edits typed while routing. */
export function stashCreatedHandoff(key: string, read: () => unknown): void {
  handoffSlot = { key, read };
}

/** Consumes the stashed draft for `key` once, if it belongs to the mounting record. */
export function consumeCreatedHandoff<T>(key: string): T | undefined {
  if (!handoffSlot || handoffSlot.key !== key) return undefined;
  const slot = handoffSlot;
  handoffSlot = null;
  return slot.read() as T;
}

interface CreatedEditorRouting<THandoff> {
  recordId: string | null;
  deferred: boolean;
  completeSave: (args: { id: string; isCreate: boolean; sent: THandoff }) => void;
}

/**
 * Tracks a newly POSTed record's ID before its route changes, defers router.replace while unsaved
 * edits exist, and carries live draft values across the clean-save remount onto the canonical URL.
 */
export function useCreatedEditorRouting<THandoff>({
  initialId,
  editBasePath,
  pathname,
  router,
  readHandoff,
}: {
  initialId: string | null;
  editBasePath: string;
  pathname: string;
  router: { replace: (href: string) => void; refresh: () => void };
  readHandoff: () => THandoff;
}): CreatedEditorRouting<THandoff> {
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [deferred, setDeferred] = useState(false);
  const latestRef = useRef({ pathname, readHandoff, router });
  useEffect(() => {
    latestRef.current = { pathname, readHandoff, router };
  }, [pathname, readHandoff, router]);

  const completeSave = useCallback(
    ({ id, isCreate, sent }: { id: string; isCreate: boolean; sent: THandoff }) => {
      if (isCreate) setCreatedId(id);
      const editHref = `${editBasePath}/${id}`;
      const action = planSaveCompletion({
        sentSnapshot: JSON.stringify(sent),
        currentSnapshot: JSON.stringify(latestRef.current.readHandoff()),
        pathname: latestRef.current.pathname,
        editHref,
      });
      if (action.type === 'defer') {
        setDeferred(true);
        return;
      }
      setDeferred(false);
      if (action.type === 'replace') {
        // Reads the latest committed draft when the canonical page mounts, not just at replace() time.
        stashCreatedHandoff(createdHandoffKey(editBasePath, id), () =>
          latestRef.current.readHandoff(),
        );
        router.replace(action.href);
      } else {
        router.refresh();
      }
    },
    [editBasePath, router],
  );

  return { recordId: initialId ?? createdId, deferred, completeSave };
}
