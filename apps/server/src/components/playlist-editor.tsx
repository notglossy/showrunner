'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { api, ApiClientError } from '@/lib/client/api';
import { duration } from '@/lib/client/format';
import type { PlaylistView } from '@/lib/playlists/service';

import type { Option } from './assignment-select';
import { DraftLink, useDraftNavigationGuard } from './draft-navigation';
import { planMoveFocus, planRemoveFocus, type ItemAction } from './playlist-focus';
import { SaveBar } from './save-bar';
import { Button, Card, Empty, Field, inputClass } from './ui';
import {
  consumeCreatedHandoff,
  createdHandoffKey,
  useCreatedEditorRouting,
} from './use-created-editor';

interface Item {
  key: number;
  screenId: string;
  dwellSeconds: number;
}
type ItemControl = HTMLButtonElement | HTMLSelectElement;

interface PlaylistSnapshot {
  name: string;
  items: { screenId: string; dwellSeconds: number }[];
}

const DEFAULT_DWELL_SECONDS = 30;
let nextKey = 1;
const toItems = (items: { screenId: string; dwellSeconds: number }[]): Item[] =>
  items.map((i) => ({ key: nextKey++, screenId: i.screenId, dwellSeconds: i.dwellSeconds }));

const toSnapshot = (name: string, items: Item[]): PlaylistSnapshot => ({
  name,
  items: items.map(({ screenId, dwellSeconds }) => ({ screenId, dwellSeconds })),
});

export function PlaylistEditor({
  playlist,
  screens,
  devices,
  addScreenId = null,
}: {
  playlist: Pick<PlaylistView, 'id' | 'name' | 'items'> | null;
  screens: Option[];
  devices: { id: string; name: string | null }[];
  addScreenId?: string | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [initialHandoff] = useState(() =>
    playlist?.id
      ? consumeCreatedHandoff<PlaylistSnapshot>(createdHandoffKey('/playlists', playlist.id))
      : undefined,
  );
  const [name, setName] = useState(initialHandoff?.name ?? playlist?.name ?? '');
  const [items, setItems] = useState<Item[]>(() =>
    toItems(initialHandoff?.items ?? playlist?.items ?? []),
  );
  const [savedJson, setSavedJson] = useState(() =>
    JSON.stringify({
      name: playlist?.name ?? '',
      items:
        playlist?.items.map(({ screenId, dwellSeconds }) => ({ screenId, dwellSeconds })) ?? [],
    }),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [addedRequestedScreen, setAddedRequestedScreen] = useState(false);
  const addScreenOption =
    !addedRequestedScreen && addScreenId ? screens.find((s) => s.id === addScreenId) : undefined;
  const routing = useCreatedEditorRouting<PlaylistSnapshot>({
    initialId: playlist?.id ?? null,
    editBasePath: '/playlists',
    pathname,
    router,
    readHandoff: () => toSnapshot(name, items),
  });
  const { recordId } = routing;

  const body = toSnapshot(name, items);
  const dirty = JSON.stringify(body) !== savedJson;
  useDraftNavigationGuard(dirty);
  const total = items.reduce(
    (s, i) => s + (Number.isFinite(i.dwellSeconds) ? i.dwellSeconds : 0),
    0,
  );

  const actionRefs = useRef(new Map<string, ItemControl>());
  const addScreenRef = useRef<HTMLButtonElement>(null);

  const setActionRef = (key: number, action: ItemAction, node: ItemControl | null) => {
    const refKey = `${key}:${action}`;
    if (node) actionRefs.current.set(refKey, node);
    else actionRefs.current.delete(refKey);
  };

  const preserveFocus = (source: HTMLButtonElement, target: () => ItemControl | null) => {
    if (document.activeElement !== source) return;
    requestAnimationFrame(() => {
      const active = document.activeElement;
      // Do not override a pointer or keyboard interaction that happened before the render.
      if (active !== null && active !== source && active !== document.body) return;
      target()?.focus();
    });
  };

  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const move = (key: number, index: number, delta: number, source: HTMLButtonElement) => {
    const nextIndex = index + delta;
    const focusTarget = planMoveFocus(key, index, items.length, delta);
    setItems((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(nextIndex, 0, item!);
      return next;
    });
    preserveFocus(
      source,
      () => actionRefs.current.get(`${focusTarget.key}:${focusTarget.action}`) ?? null,
    );
  };
  const removeItem = (key: number, index: number, source: HTMLButtonElement) => {
    const focusTarget = planRemoveFocus(items, index);
    setItems((list) => list.filter((i) => i.key !== key));
    preserveFocus(source, () =>
      focusTarget === 'add-screen'
        ? addScreenRef.current
        : (actionRefs.current.get(`${focusTarget.key}:${focusTarget.action}`) ?? null),
    );
  };

  const addRequestedScreen = () => {
    if (!addScreenOption) return;
    const screenId = addScreenOption.id;
    setItems((list) => [
      ...list,
      { key: nextKey++, screenId, dwellSeconds: DEFAULT_DWELL_SECONDS },
    ]);
    setAddedRequestedScreen(true);
    // Drop the one-shot param so a refresh or post-save refresh cannot offer the same add again.
    const url = new URL(window.location.href);
    url.searchParams.delete('addScreen');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  };

  async function save() {
    const targetId = recordId;
    setPending(true);
    setError(null);
    setJustSaved(false);
    const sent = toSnapshot(name, items);
    const snapshotJson = JSON.stringify(sent);
    try {
      if (targetId) {
        await api(`/api/playlists/${targetId}`, { method: 'PATCH', body: sent });
        // Edits made while the request was in flight remain dirty against this snapshot.
        setSavedJson(snapshotJson);
        setJustSaved(true);
        routing.completeSave({ id: targetId, isCreate: false, sent });
      } else {
        const { playlist: created } = await api<{ playlist: PlaylistView }>('/api/playlists', {
          method: 'POST',
          body: sent,
        });
        // Rebase onto the created playlist; edits made while POST was pending stay dirty.
        setSavedJson(snapshotJson);
        setJustSaved(true);
        routing.completeSave({ id: created.id, isCreate: true, sent });
      }
    } catch (err) {
      setJustSaved(false);
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    if (
      !recordId ||
      !window.confirm(
        `Delete playlist "${name}"? Devices using it will show nothing until reassigned.`,
      )
    )
      return;
    try {
      await api(`/api/playlists/${recordId}`, { method: 'DELETE' });
      router.push('/playlists');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Name" className="min-w-64 flex-1">
            <input
              className={inputClass}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setJustSaved(false);
              }}
              required
            />
          </Field>
        </div>

        <Card title={`Screens · ${items.length} · ${duration(total)} per loop`}>
          {addScreenOption && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-divider p-3">
              <p className="min-w-0 text-sm text-ink">
                Add <span className="font-medium">{addScreenOption.name}</span> to this playlist?
              </p>
              <Button size="sm" onClick={addRequestedScreen}>
                <span aria-hidden="true">+</span> Add to playlist
              </Button>
            </div>
          )}
          {items.length === 0 ? (
            <Empty>No screens yet. Add one below.</Empty>
          ) : (
            <ol className="flex flex-col gap-3">
              {items.map((item, index) => (
                <li
                  key={item.key}
                  className="grid grid-cols-[auto_minmax(0,1fr)] items-end gap-x-2 gap-y-2 rounded border border-divider p-2 sm:grid-cols-[auto_minmax(0,1fr)_9rem] sm:gap-x-3 sm:gap-y-3 sm:p-3 xl:grid-cols-[auto_minmax(0,1fr)_9rem_auto]"
                >
                  <span
                    className="flex h-10 w-6 items-center justify-end self-end text-sm text-subtle"
                    aria-hidden="true"
                  >
                    {index + 1}.
                  </span>
                  <Field label="Screen" className="min-w-0">
                    <select
                      ref={(node) => setActionRef(item.key, 'screen', node)}
                      className={`${inputClass} min-w-0 max-sm:h-11`}
                      value={item.screenId}
                      onChange={(e) => update(item.key, { screenId: e.target.value })}
                    >
                      {screens.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <div className="col-span-2 flex min-w-0 items-center gap-2 sm:contents">
                    <label className="flex min-w-0 flex-1 flex-col gap-2">
                      <span className="ui-label text-ink max-sm:sr-only">Duration (seconds)</span>
                      <div className="relative min-w-0">
                        <input
                          className={`${inputClass} min-w-0 pr-7 max-sm:h-11 max-sm:[appearance:textfield] max-sm:px-1.5 max-sm:pr-5 max-sm:text-base sm:pr-3 max-sm:[&::-webkit-inner-spin-button]:appearance-none max-sm:[&::-webkit-outer-spin-button]:appearance-none`}
                          type="number"
                          min={5}
                          max={86400}
                          value={Number.isFinite(item.dwellSeconds) ? item.dwellSeconds : ''}
                          onChange={(e) =>
                            update(item.key, { dwellSeconds: e.target.valueAsNumber })
                          }
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 right-1.5 flex items-center text-xs text-subtle sm:hidden"
                        >
                          s
                        </span>
                      </div>
                    </label>
                    <div className="flex shrink-0 items-center gap-1 sm:col-span-3 sm:justify-between sm:gap-6 sm:border-t sm:border-divider sm:pt-3 xl:col-span-1 xl:border-t-0 xl:pt-0">
                      <fieldset className="flex items-center gap-0.5 sm:gap-1">
                        <legend className="sr-only">Reorder screen {index + 1}</legend>
                        <Button
                          ref={(node) => setActionRef(item.key, 'up', node)}
                          size="sm"
                          variant="ghost"
                          className="min-h-11 min-w-11 px-0"
                          onClick={(e) => move(item.key, index, -1, e.currentTarget)}
                          disabled={index === 0}
                          aria-label={`Move screen ${index + 1} up`}
                        >
                          <span aria-hidden="true">↑</span>
                        </Button>
                        <Button
                          ref={(node) => setActionRef(item.key, 'down', node)}
                          size="sm"
                          variant="ghost"
                          className="min-h-11 min-w-11 px-0"
                          onClick={(e) => move(item.key, index, 1, e.currentTarget)}
                          disabled={index === items.length - 1}
                          aria-label={`Move screen ${index + 1} down`}
                        >
                          <span aria-hidden="true">↓</span>
                        </Button>
                      </fieldset>
                      <div className="pl-1 sm:border-l sm:border-divider sm:pl-4">
                        <Button
                          ref={(node) => setActionRef(item.key, 'remove', node)}
                          size="sm"
                          variant="ghost"
                          className="min-h-11 min-w-11"
                          onClick={(e) => removeItem(item.key, index, e.currentTarget)}
                          aria-label={`Remove screen ${index + 1}`}
                        >
                          <span aria-hidden="true" className="sm:hidden">
                            ×
                          </span>
                          <span className="hidden sm:inline">Remove</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-4">
            <Button
              ref={addScreenRef}
              size="sm"
              onClick={() =>
                setItems((list) => [
                  ...list,
                  {
                    key: nextKey++,
                    screenId: screens[0]?.id ?? '',
                    dwellSeconds: DEFAULT_DWELL_SECONDS,
                  },
                ])
              }
              disabled={screens.length === 0}
            >
              <span aria-hidden="true">+</span> Add screen
            </Button>
          </div>
        </Card>

        <SaveBar
          dirty={dirty}
          pending={pending}
          saved={justSaved}
          created={routing.deferred}
          error={error}
        >
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={pending || !dirty || !name.trim()}
          >
            {recordId ? 'Save changes' : 'Create playlist'}
          </Button>
        </SaveBar>
      </div>

      {recordId && (
        <div className="flex flex-col gap-4">
          <Card title="Assigned to">
            {devices.length === 0 ? (
              <DraftLink
                className="text-sm font-medium text-ink underline underline-offset-2"
                href="/devices"
              >
                Assign to display
              </DraftLink>
            ) : (
              <ul className="flex flex-col gap-1 text-sm">
                {devices.map((d) => (
                  <li key={d.id}>
                    <DraftLink className="underline underline-offset-2" href={`/devices/${d.id}`}>
                      {d.name ?? d.id}
                    </DraftLink>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-subtle">
              Saving changes restarts rotation on these devices from the current position.
            </p>
          </Card>
          <div className="flex justify-end">
            <Button variant="danger" size="sm" onClick={() => void remove()}>
              Delete playlist
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
