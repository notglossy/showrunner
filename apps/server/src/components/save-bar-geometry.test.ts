import { describe, expect, it } from 'vitest';

import { caretScrollDistance } from './save-bar-geometry';

describe('caret visibility above the sticky save bar', () => {
  const bar = { top: 636, bottom: 700 };

  it('clears a partially obscured line and a fully covered line', () => {
    expect(caretScrollDistance({ top: 620, bottom: 637 }, bar)).toBe(17);
    expect(caretScrollDistance({ top: 661, bottom: 678 }, bar)).toBe(58);
  });

  it('leaves clear lines alone, including when the bar is above the caret', () => {
    expect(caretScrollDistance({ top: 619, bottom: 636 }, bar)).toBe(0);
    expect(caretScrollDistance({ top: 700, bottom: 717 }, bar)).toBe(0);
  });

  it('reveals a previously visible line when an error makes the bar taller', () => {
    const caret = { top: 607, bottom: 624 };
    expect(caretScrollDistance(caret, bar)).toBe(0);
    expect(caretScrollDistance(caret, { top: 600, bottom: 700 })).toBe(40);
  });
});
