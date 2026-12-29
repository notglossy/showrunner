import { describe, expect, it } from 'vitest';

import { parseScreenLibraryView, screenLibraryViewHref, thumbnailScale } from './screen-library';

describe('parseScreenLibraryView', () => {
  it('defaults to list when missing or unrecognized', () => {
    expect(parseScreenLibraryView(undefined)).toBe('list');
    expect(parseScreenLibraryView('')).toBe('list');
    expect(parseScreenLibraryView('list')).toBe('list');
    expect(parseScreenLibraryView('Grid')).toBe('list');
    expect(parseScreenLibraryView('card')).toBe('list');
  });

  it('selects grid only for the exact grid value', () => {
    expect(parseScreenLibraryView('grid')).toBe('grid');
  });

  it('handles repeated query parameters by taking the first value', () => {
    expect(parseScreenLibraryView(['grid', 'list'])).toBe('grid');
    expect(parseScreenLibraryView(['list', 'grid'])).toBe('list');
    expect(parseScreenLibraryView([])).toBe('list');
  });
});

describe('screenLibraryViewHref', () => {
  it('keeps the canonical clean URL for list and query URL for grid', () => {
    expect(screenLibraryViewHref('list')).toBe('/screens');
    expect(screenLibraryViewHref('grid')).toBe('/screens?view=grid');
  });
});

describe('thumbnailScale', () => {
  it('scales 1280px content proportionally to container width in list and grid', () => {
    expect(thumbnailScale(72)).toBeCloseTo(0.05625);
    expect(thumbnailScale(88)).toBeCloseTo(0.06875);
    expect(thumbnailScale(320)).toBeCloseTo(0.25);
    expect(thumbnailScale(640)).toBeCloseTo(0.5);
    // Height at 16:10 matches scaled 800px render height exactly.
    expect(1280 * thumbnailScale(640)).toBeCloseTo(640);
    expect(800 * thumbnailScale(640)).toBeCloseTo(400);
  });

  it('never produces negative or non-finite scales before measurement', () => {
    expect(thumbnailScale(0)).toBe(0);
    expect(thumbnailScale(-10)).toBe(0);
    expect(thumbnailScale(Number.NaN)).toBe(0);
  });
});
