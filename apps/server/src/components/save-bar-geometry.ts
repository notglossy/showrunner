export const SAVE_BAR_GAP = 16;

type Bounds = Pick<DOMRect, 'top' | 'bottom'>;

/** Only move the document when the sticky action bar overlaps the caret. */
export function caretScrollDistance(caret: Bounds, bar: Bounds): number {
  if (caret.bottom <= bar.top || caret.top >= bar.bottom) return 0;
  return caret.bottom - bar.top + SAVE_BAR_GAP;
}
