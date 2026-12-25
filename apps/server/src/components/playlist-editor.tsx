'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { api, ApiClientError } from '@/lib/client/api';
import { duration } from '@/lib/client/format';
import type { PlaylistView } from '@/lib/playlists/service';

import type { Option } from './assignment-select';
import { DraftLink, useDraftNavigationGuard } from './draft-navigation';
import { Badge, Button, Card, Empty, ErrorText, Field, inputBase, inputClass } from './ui';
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

interface PlaylistSnapshot {
  name: string;
  items: { screenId: string; dwellSeconds: number }[];
}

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
}: {
  playlist: Pick<PlaylistView, 'id' | 'name' | 'items'> | null;
  screens: Option[];
  devices: { id: string; name: string | null }[];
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

  const update = (key: number, patch: Partial<Item>) =>
    setItems((list) => list.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const move = (index: number, delta: number) =>
    setItems((list) => {
      const next = [...list];
      const [item] = next.splice(index, 1);
      next.splice(index + delta, 0, item!);
      return next;
    });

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
          <span role="status" aria-live="polite" className="flex items-center gap-2">
            {pending ? (
              <Badge tone="blue">Saving…</Badge>
            ) : (
              <>
                {routing.deferred && <Badge tone="green">Created</Badge>}
                {dirty ? (
                  <Badge tone="amber">Unsaved changes</Badge>
                ) : justSaved ? (
                  <Badge tone="green">Saved</Badge>
                ) : null}
              </>
            )}
          </span>
          <Button variant="primary" onClick={save} disabled={pending || !dirty || !name.trim()}>
            {pending ? 'Saving…' : recordId ? 'Save' : 'Create playlist'}
          </Button>
        </div>
        <ErrorText>{error}</ErrorText>

        <Card title={`Screens · ${items.length} · ${duration(total)} per loop`}>
          {items.length === 0 ? (
            <Empty>No screens yet. Add one below.</Empty>
          ) : (
            <ol className="flex flex-col gap-2">
              {items.map((item, index) => (
                <li key={item.key} className="flex flex-wrap items-center gap-2">
                  <span className="text-subtle w-6 text-right text-sm">{index + 1}.</span>
                  <select
                    className={`${inputBase} min-w-48 flex-1`}
                    value={item.screenId}
                    onChange={(e) => update(item.key, { screenId: e.target.value })}
                  >
                    {screens.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <label className="text-subtle flex items-center gap-1 text-sm">
                    <input
                      className={`${inputBase} w-20`}
                      type="number"
                      min={5}
                      max={86400}
                      value={Number.isFinite(item.dwellSeconds) ? item.dwellSeconds : ''}
                      onChange={(e) => update(item.key, { dwellSeconds: e.target.valueAsNumber })}
                    />
                    s
                  </label>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label="Move up"
                  >
                    ↑
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => move(index, 1)}
                    disabled={index === items.length - 1}
                    aria-label="Move down"
                  >
                    ↓
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setItems((list) => list.filter((i) => i.key !== item.key))}
                    aria-label="Remove"
                  >
                    ✕
                  </Button>
                </li>
              ))}
            </ol>
          )}
          <div className="mt-4">
            <Button
              size="sm"
              onClick={() =>
                setItems((list) => [
                  ...list,
                  { key: nextKey++, screenId: screens[0]?.id ?? '', dwellSeconds: 30 },
                ])
              }
              disabled={screens.length === 0}
            >
              + Add screen
            </Button>
          </div>
        </Card>
      </div>

      {recordId && (
        <div className="flex flex-col gap-4">
          <Card title="Assigned to">
            {devices.length === 0 ? (
              <p className="text-subtle text-sm">
                No devices. Assign it from a device&apos;s page.
              </p>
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
            <p className="text-subtle mt-3 text-xs">
              Saving changes restarts rotation on these devices from the current position.
            </p>
          </Card>
          <div className="flex justify-end">
            <Button variant="danger" size="sm" onClick={remove}>
              Delete playlist
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
