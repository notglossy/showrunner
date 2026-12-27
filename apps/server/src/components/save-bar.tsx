'use client';

import { type ReactNode, useLayoutEffect, useRef } from 'react';

import { FeedbackText } from './inline-feedback';
import { caretScrollDistance, SAVE_BAR_GAP } from './save-bar-geometry';

export function SaveBar({
  dirty,
  pending,
  saved = false,
  created = false,
  error = null,
  notice = null,
  children,
}: {
  dirty: boolean;
  pending: boolean;
  saved?: boolean;
  created?: boolean;
  error?: string | null;
  notice?: string | null;
  children: ReactNode;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = barRef.current!;
    const style = document.documentElement.style;
    const previous = style.scrollPaddingBottom;
    // CodeMirror can move its selection without asking the browser to scroll the page.
    const revealSelection = () => {
      const active = document.activeElement;
      if (!(active instanceof HTMLElement) || !active.isContentEditable) return;
      const selection = window.getSelection();
      if (!selection?.isCollapsed || !selection.rangeCount || !active.contains(selection.focusNode))
        return;
      const caret = selection.getRangeAt(0).getBoundingClientRect();
      const top = caretScrollDistance(caret, bar.getBoundingClientRect());
      if (top) window.scrollBy({ top, behavior: 'instant' });
    };
    // Include wrapped errors and safe-area padding in the browser's focus and caret scroll area.
    const update = () => {
      style.scrollPaddingBottom = `${bar.offsetHeight + SAVE_BAR_GAP}px`;
      revealSelection();
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(bar, { box: 'border-box' });
    document.addEventListener('selectionchange', revealSelection);
    return () => {
      observer.disconnect();
      document.removeEventListener('selectionchange', revealSelection);
      style.scrollPaddingBottom = previous;
    };
  }, []);

  const status = pending
    ? 'Saving…'
    : dirty
      ? created
        ? 'Created · Unsaved changes'
        : 'Unsaved changes'
      : created
        ? 'Created'
        : saved
          ? 'Saved'
          : 'No changes';
  const statusTone =
    !pending && !dirty && (created || saved) && error === null ? 'success' : 'info';
  const feedbackClassName = 'max-h-32 w-full overflow-y-auto text-xs leading-4 break-words';

  return (
    <div
      ref={barRef}
      className="sticky bottom-0 z-10 flex min-h-[calc(4rem+env(safe-area-inset-bottom,0px))] flex-col justify-center gap-1.5 border-t border-divider bg-ground px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:gap-2 sm:px-6 sm:pt-3 sm:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]"
    >
      <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:gap-3">
        <FeedbackText tone={statusTone} className="min-w-0 flex-1 text-xs leading-4 font-medium">
          {status}
        </FeedbackText>
        <div className="shrink-0">{children}</div>
      </div>
      <FeedbackText tone="info" className={feedbackClassName}>
        {error === null ? notice : null}
      </FeedbackText>
      <FeedbackText tone="error" className={feedbackClassName}>
        {error}
      </FeedbackText>
    </div>
  );
}
