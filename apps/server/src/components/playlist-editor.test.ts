import { describe, expect, it } from 'vitest';

import { planMoveFocus, planRemoveFocus } from './playlist-focus';

describe('playlist move focus targets', () => {
  it('uses the same row’s remaining enabled move button at either boundary', () => {
    expect(planMoveFocus(22, 1, 3, -1)).toEqual({ key: 22, action: 'down' });
    expect(planMoveFocus(22, 1, 3, 1)).toEqual({ key: 22, action: 'up' });
  });

  it('keeps the requested direction for interior moves', () => {
    expect(planMoveFocus(22, 2, 5, -1)).toEqual({ key: 22, action: 'up' });
    expect(planMoveFocus(22, 2, 5, 1)).toEqual({ key: 22, action: 'down' });
  });
});

describe('playlist remove focus targets', () => {
  const items = [{ key: 11 }, { key: 22 }, { key: 33 }];

  it('focuses the next row’s screen picker after removing a middle row', () => {
    expect(planRemoveFocus(items, 1)).toEqual({ key: 33, action: 'screen' });
  });

  it('focuses the previous row’s screen picker after removing the last row', () => {
    expect(planRemoveFocus(items, 2)).toEqual({ key: 22, action: 'screen' });
  });

  it('falls back to Add screen after removing the only row', () => {
    expect(planRemoveFocus([{ key: 11 }], 0)).toBe('add-screen');
  });
});
