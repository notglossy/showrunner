'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { api, ApiClientError } from '@/lib/client/api';
import type { InstructionsState } from '@/lib/design/tokens';

import { useDraftNavigationGuard } from './draft-navigation';
import { type InstructionsDraft, reduceInstructionsDraft } from './instructions-draft';
import { SaveBar } from './save-bar';
import { Badge, Button, Card } from './ui';

export function DesignInstructions({ state }: { state: InstructionsState }) {
  const router = useRouter();
  const [draft, setDraft] = useState<InstructionsDraft>(() => ({
    text: state.text,
    baseline: state.text,
    justSaved: false,
  }));
  // Rebase on refreshed props without clobbering unsaved edits.
  const [seen, setSeen] = useState(state.text);
  if (seen !== state.text) {
    setSeen(state.text);
    setDraft((d) => reduceInstructionsDraft(d, { type: 'prop', serverText: state.text }));
  }
  const [pending, setPending] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const text = draft.text;
  const dirty = draft.text !== draft.baseline;
  useDraftNavigationGuard(dirty || pending);

  async function run(fn: () => Promise<InstructionsState>) {
    setError(null);
    setPending(true);
    try {
      const result = await fn();
      setDraft((d) => reduceInstructionsDraft(d, { type: 'saved', serverText: result.text }));
      setConfirmReset(false);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  const save = () =>
    run(() =>
      api<InstructionsState>('/api/design/instructions', { method: 'PUT', body: { text } }),
    );

  function reset() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    void run(() => api<InstructionsState>('/api/design/instructions', { method: 'DELETE' }));
  }

  return (
    <Card
      title="Agent instructions"
      actions={state.customised ? <Badge tone="amber">Customised</Badge> : undefined}
    >
      <div className="space-y-3">
        <p className="text-sm text-subtle">
          The guide the AI follows when it generates or edits a screen. It starts from a built-in
          default. The theme, downloaded fonts and the reply format are added automatically.
        </p>
        <details className="text-xs text-subtle">
          <summary className="w-fit cursor-pointer ui-caption text-ink">Technical details</summary>
          <p className="mt-2">
            Default source: <code className="font-mono text-ink">docs/screen-authoring.md</code>
          </p>
        </details>
        {state.defaultChanged && (
          <p className="rounded border border-signal-tint bg-signal-tint px-3 py-2 text-sm text-ink">
            The built-in guide changed since you edited this (a ShowRunner update). Reset to get the
            new version, or merge the changes by hand.
          </p>
        )}
        <textarea
          className="min-h-[28rem] w-full field-chrome bg-ground p-3 font-mono text-xs leading-relaxed text-ink"
          value={text}
          spellCheck={false}
          disabled={pending}
          onChange={(e) => {
            setDraft((d) => reduceInstructionsDraft(d, { type: 'edit', text: e.target.value }));
            setConfirmReset(false);
          }}
          aria-label="Agent instructions"
        />
        <p className="text-xs text-subtle">{text.length.toLocaleString()} characters</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={pending || !dirty}
            onClick={() => {
              setDraft((d) => reduceInstructionsDraft(d, { type: 'discard' }));
              setError(null);
              setConfirmReset(false);
            }}
          >
            Discard changes
          </Button>
          <Button
            variant={confirmReset ? 'danger' : 'secondary'}
            disabled={pending || !state.customised}
            onClick={reset}
          >
            {confirmReset ? 'Click again to reset' : 'Reset to default'}
          </Button>
        </div>
        <SaveBar dirty={dirty} pending={pending} saved={draft.justSaved} error={error}>
          <Button
            variant="primary"
            disabled={pending || !dirty || !text.trim()}
            onClick={() => void save()}
          >
            Save changes
          </Button>
        </SaveBar>
      </div>
    </Card>
  );
}
