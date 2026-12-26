'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiClientError } from '@/lib/client/api';
import type { Screen } from '@/lib/db/schema';
import type { KioskDataPayload } from '@/lib/providers/payload';
import { buildDuplicateScreenInput } from '@/lib/screens/duplicate';
import { isReadOnlyScreen } from '@/lib/screens/read-only';

import { AiPanel, type AiResult } from './ai-panel';
import { CodeEditor } from './code-editor';
import { DraftLink, useDraftNavigationGuard } from './draft-navigation';
import { type PreviewLog, ScreenPreview } from './screen-preview';
import { Badge, Button, Card, ErrorText, Field, inputClass } from './ui';
import {
  consumeCreatedHandoff,
  createdHandoffKey,
  useCreatedEditorRouting,
} from './use-created-editor';

export interface EditableScreen {
  id: string | null;
  name: string;
  description: string;
  html: string;
  dataRefreshSeconds: number;
  source: Screen['source'];
  generationPrompt: string | null;
}

export interface ScreenUsage {
  devices: { id: string; name: string | null }[];
  playlists: { id: string; name: string }[];
}

/** Fields that make up an unsaved screen draft (and travel across a clean-save route handoff). */
interface ScreenSnapshot {
  name: string;
  description: string;
  html: string;
  dataRefreshSeconds: number;
  aiPrompt: string | null;
}

const toSnapshot = (draft: EditableScreen, aiPrompt: string | null): ScreenSnapshot => ({
  name: draft.name,
  description: draft.description,
  html: draft.html,
  dataRefreshSeconds: draft.dataRefreshSeconds,
  aiPrompt,
});

export function ScreenEditor({
  screen,
  sampleData,
  designCss,
  usage,
}: {
  screen: EditableScreen;
  sampleData: KioskDataPayload;
  designCss: string;
  usage: ScreenUsage;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [initialHandoff] = useState(() =>
    screen.id
      ? consumeCreatedHandoff<ScreenSnapshot>(createdHandoffKey('/screens', screen.id))
      : undefined,
  );
  const [saved, setSaved] = useState(screen);
  const [draft, setDraft] = useState<EditableScreen>(() =>
    initialHandoff
      ? {
          ...screen,
          name: initialHandoff.name,
          description: initialHandoff.description,
          html: initialHandoff.html,
          dataRefreshSeconds: initialHandoff.dataRefreshSeconds,
        }
      : screen,
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [previewLogs, setPreviewLogs] = useState<PreviewLog[]>([]);
  const [mobileView, setMobileView] = useState<'code' | 'preview'>('code');
  /** html before each AI change, newest last, for undo. */
  const [aiHistory, setAiHistory] = useState<string[]>([]);
  /** Most recent instruction that produced the current draft, saved as generationPrompt. */
  const [aiPrompt, setAiPrompt] = useState<string | null>(initialHandoff?.aiPrompt ?? null);
  const routing = useCreatedEditorRouting<ScreenSnapshot>({
    initialId: screen.id,
    editBasePath: '/screens',
    pathname,
    router,
    readHandoff: () => toSnapshot(draft, aiPrompt),
  });
  const { recordId } = routing;
  const readOnly = isReadOnlyScreen(saved);
  const dirty =
    draft.name !== saved.name ||
    draft.description !== saved.description ||
    draft.html !== saved.html ||
    draft.dataRefreshSeconds !== saved.dataRefreshSeconds ||
    aiPrompt !== null;

  useDraftNavigationGuard(dirty);

  const setHtml = useCallback(
    (html: string) => {
      setDraft((d) => ({ ...d, html }));
      setJustSaved(false);
    },
    [setDraft, setJustSaved],
  );

  // Latest html, readable from async callbacks (an AI result can arrive after further edits).
  const htmlRef = useRef(draft.html);
  useEffect(() => {
    htmlRef.current = draft.html;
  }, [draft.html]);

  const applyAi = useCallback(
    (result: AiResult) => {
      const before = htmlRef.current;
      setAiHistory((h) => [...h, before].slice(-20));
      setDraft((d) => ({ ...d, html: result.html }));
      setAiPrompt(result.instruction);
      setJustSaved(false);
    },
    [setAiHistory, setDraft, setAiPrompt, setJustSaved],
  );

  function undoAi() {
    const previous = aiHistory.at(-1);
    if (previous === undefined) return;
    setAiHistory(aiHistory.slice(0, -1));
    setDraft((d) => ({ ...d, html: previous }));
    setJustSaved(false);
  }

  async function save() {
    const targetId = recordId;
    setPending(true);
    setError(null);
    setJustSaved(false);
    const sentAiPrompt = aiPrompt;
    const sent = toSnapshot(draft, sentAiPrompt);
    const body = {
      name: sent.name,
      description: sent.description,
      html: sent.html,
      dataRefreshSeconds: sent.dataRefreshSeconds,
      ...(sentAiPrompt ? { source: 'ai' as const, generationPrompt: sentAiPrompt } : {}),
    };
    try {
      if (targetId) {
        const { screen: updated } = await api<{ screen: Screen }>(`/api/screens/${targetId}`, {
          method: 'PATCH',
          body,
        });
        // Compare against what was sent so edits made during the save stay unsaved.
        setSaved({
          id: targetId,
          name: sent.name,
          description: sent.description,
          html: sent.html,
          dataRefreshSeconds: sent.dataRefreshSeconds,
          source: updated.source,
          generationPrompt: updated.generationPrompt,
        });
        setDraft((d) => ({
          ...d,
          source: updated.source,
          generationPrompt: updated.generationPrompt,
        }));
        setAiPrompt((p) => (p === sentAiPrompt ? null : p));
        setJustSaved(true);
        routing.completeSave({ id: targetId, isCreate: false, sent });
      } else {
        const { screen: created } = await api<{ screen: Screen }>('/api/screens', {
          method: 'POST',
          body,
        });
        // Rebase the mounted form onto the created row; edits typed during POST stay dirty.
        setSaved({
          id: created.id,
          name: sent.name,
          description: sent.description,
          html: sent.html,
          dataRefreshSeconds: sent.dataRefreshSeconds,
          source: created.source,
          generationPrompt: created.generationPrompt,
        });
        setDraft((d) => ({
          ...d,
          id: created.id,
          source: created.source,
          generationPrompt: created.generationPrompt,
        }));
        setAiPrompt((p) => (p === sentAiPrompt ? null : p));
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
    if (!recordId || !window.confirm(`Delete screen "${saved.name}"?`)) return;
    setError(null);
    try {
      await api(`/api/screens/${recordId}`, { method: 'DELETE' });
      router.push('/screens');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    }
  }

  async function duplicate() {
    if (!recordId) return;
    setPending(true);
    setError(null);
    try {
      // Copies the visible draft (including unsaved edits), not the saved row.
      const { screen: copy } = await api<{ screen: Screen }>('/api/screens', {
        method: 'POST',
        body: buildDuplicateScreenInput(draft, { savedName: saved.name, aiPrompt }),
      });
      router.push(`/screens/${copy.id}`);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Name" className="min-w-0 flex-1 basis-52">
          <input
            className={inputClass}
            value={draft.name}
            onChange={(e) => {
              setDraft({ ...draft, name: e.target.value });
              setJustSaved(false);
            }}
            required
            disabled={readOnly}
          />
        </Field>
        <Field label="Description" className="min-w-0 flex-1 basis-64">
          <input
            className={inputClass}
            value={draft.description}
            onChange={(e) => {
              setDraft({ ...draft, description: e.target.value });
              setJustSaved(false);
            }}
            disabled={readOnly}
          />
        </Field>
        <Field label="Data refresh (s)" className="w-32">
          <input
            className={inputClass}
            type="number"
            min={5}
            max={3600}
            value={draft.dataRefreshSeconds}
            onChange={(e) => {
              setDraft({ ...draft, dataRefreshSeconds: Number(e.target.value) });
              setJustSaved(false);
            }}
            disabled={readOnly}
          />
        </Field>
        <div className="flex flex-wrap items-center gap-2 pb-0.5">
          {readOnly ? (
            <Button variant="primary" onClick={duplicate} disabled={pending}>
              Duplicate
            </Button>
          ) : (
            <>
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
              {recordId && (
                <Button onClick={duplicate} disabled={pending}>
                  Duplicate
                </Button>
              )}
              <Button
                variant="primary"
                onClick={save}
                disabled={pending || !dirty || !draft.name.trim() || !draft.html.trim()}
              >
                {pending ? 'Saving…' : recordId ? 'Save' : 'Create screen'}
              </Button>
            </>
          )}
        </div>
      </div>
      {readOnly && (
        <p className="text-subtle text-sm">
          Built-in screen: read-only. Duplicate it to make an editable copy.
        </p>
      )}
      <ErrorText>{error}</ErrorText>

      <div className="flex gap-2 xl:hidden" role="group" aria-label="Editor panel">
        <Button
          className="flex-1"
          variant={mobileView === 'code' ? 'primary' : 'secondary'}
          aria-pressed={mobileView === 'code'}
          onClick={() => setMobileView('code')}
        >
          Code
        </Button>
        <Button
          className="flex-1"
          variant={mobileView === 'preview' ? 'primary' : 'secondary'}
          aria-pressed={mobileView === 'preview'}
          onClick={() => setMobileView('preview')}
        >
          Preview
        </Button>
      </div>

      {/* Both panes stay mounted below xl so editor history and preview/AI state survive switching.
          The preview collapses instead of using display:none, which would give its iframe a 0x0
          viewport and break templates that measure themselves on load. */}
      <div className="grid gap-4 xl:grid-cols-2">
        <div
          className={`${mobileView === 'code' ? 'flex' : 'hidden'} min-w-0 flex-col gap-3 xl:flex`}
        >
          {!readOnly && (
            <AiPanel
              currentHtml={draft.html}
              hasExistingScreen={Boolean(recordId)}
              previewErrors={previewLogs.map(
                (l) => `${l.message}${l.line ? ` (line ${l.line})` : ''}`,
              )}
              onResult={applyAi}
            />
          )}
          {!readOnly && aiHistory.length > 0 && (
            <div className="text-subtle flex items-center gap-2 text-xs">
              <Button size="sm" onClick={undoAi}>
                Undo AI change
              </Button>
              <span>
                {aiHistory.length} AI version{aiHistory.length === 1 ? '' : 's'} this session
              </span>
            </div>
          )}
          <CodeEditor value={draft.html} onChange={setHtml} readOnly={readOnly} />
          <p className="text-subtle mt-1 text-xs">
            Body fragment: one &lt;style&gt;, markup with data-bind attributes, optional
            &lt;script&gt;. See docs/screen-authoring.md.
          </p>
        </div>
        <div
          className={`${mobileView === 'preview' ? '' : 'invisible -mt-4 h-0 overflow-hidden'} flex min-w-0 flex-col gap-3 xl:visible xl:sticky xl:top-4 xl:mt-0 xl:h-auto xl:self-start xl:overflow-visible`}
        >
          <ScreenPreview
            html={draft.html}
            title={draft.name}
            sampleData={sampleData}
            designCss={designCss}
            onLogs={setPreviewLogs}
          />
          {previewLogs.length > 0 && (
            <Card title={`Preview errors (${previewLogs.length})`}>
              <ul className="flex flex-col gap-1 text-xs">
                {previewLogs.map((log, i) => (
                  <li key={i} className="text-danger font-mono">
                    {log.message}
                    {log.line ? ` (line ${log.line})` : ''}
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {recordId && (
            <Card title="Used by">
              {usage.devices.length === 0 && usage.playlists.length === 0 ? (
                <p className="text-subtle text-sm">Not assigned to any device or playlist.</p>
              ) : (
                <ul className="flex flex-col gap-1 text-sm">
                  {usage.devices.map((d) => (
                    <li key={d.id}>
                      Device{' '}
                      <DraftLink className="underline underline-offset-2" href={`/devices/${d.id}`}>
                        {d.name ?? d.id}
                      </DraftLink>
                    </li>
                  ))}
                  {usage.playlists.map((p) => (
                    <li key={p.id}>
                      Playlist{' '}
                      <DraftLink
                        className="underline underline-offset-2"
                        href={`/playlists/${p.id}`}
                      >
                        {p.name}
                      </DraftLink>
                    </li>
                  ))}
                </ul>
              )}
              {!readOnly && (
                <div className="mt-3 flex justify-end">
                  <Button variant="danger" size="sm" onClick={remove}>
                    Delete screen
                  </Button>
                </div>
              )}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
