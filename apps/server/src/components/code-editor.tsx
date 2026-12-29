'use client';

import { indentWithTab } from '@codemirror/commands';
import { html } from '@codemirror/lang-html';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { useEffect, useId, useRef } from 'react';

/**
 * CodeMirror 6 HTML editor. `value` is controlled: external changes (e.g. AI output) replace the document.
 * `height` and `readOnly` are read once at mount.
 */
export function CodeEditor({
  value,
  onChange,
  height = '34rem',
  readOnly = false,
}: {
  value: string;
  onChange: (value: string) => void;
  height?: string;
  readOnly?: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const hintId = useId();
  const onChangeRef = useRef(onChange);
  const initial = useRef({ value, height, readOnly });

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initial.current.value,
        extensions: [
          basicSetup,
          keymap.of([indentWithTab]),
          html(),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({
            'aria-label': 'Screen HTML',
            ...(!initial.current.readOnly && { 'aria-describedby': hintId }),
          }),
          EditorState.readOnly.of(initial.current.readOnly),
          EditorView.editable.of(!initial.current.readOnly),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) onChangeRef.current(update.state.doc.toString());
          }),
          EditorView.theme({
            '&': { height: initial.current.height, fontSize: '13px' },
            '.cm-scroller': { fontFamily: 'ui-monospace, "JetBrains Mono", Menlo, monospace' },
          }),
        ],
      }),
    });
    // Only extend CodeMirror's two-second window when Escape wasn't used by the editor.
    function allowTabExit(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.target !== editor.contentDOM || event.defaultPrevented)
        return;
      editor.setTabFocusMode(Infinity);
    }
    function expireTabExit() {
      // Expire only temporary focus mode, preserving the user's persistent toggle.
      editor.setTabFocusMode(0);
    }
    editor.dom.addEventListener('keydown', allowTabExit);
    editor.dom.addEventListener('pointerdown', expireTabExit, true);
    editor.contentDOM.addEventListener('blur', expireTabExit);
    view.current = editor;
    return () => {
      editor.dom.removeEventListener('keydown', allowTabExit);
      editor.dom.removeEventListener('pointerdown', expireTabExit, true);
      editor.contentDOM.removeEventListener('blur', expireTabExit);
      editor.destroy();
      view.current = null;
    };
  }, [hintId]);

  useEffect(() => {
    const editor = view.current;
    if (editor && value !== editor.state.doc.toString()) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
    }
  }, [value]);

  return (
    <>
      <div ref={host} className="overflow-hidden rounded border border-ink bg-white" />
      {!readOnly && (
        <p id={hintId} className="mt-1 text-xs text-subtle">
          Tab indents code. To leave, press Escape then Tab. If Escape closes suggestions or clears
          a selection, press Escape again before Tab.
        </p>
      )}
    </>
  );
}
