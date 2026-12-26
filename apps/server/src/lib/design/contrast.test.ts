import { describe, expect, it } from 'vitest';

import { contrastRatio, contrastWarnings, relativeLuminance } from './contrast';
import { THEME_COLORS } from './tokens';

const defaults = Object.fromEntries(THEME_COLORS.map((t) => [t.key, t.default])) as Record<
  (typeof THEME_COLORS)[number]['key'],
  string
>;

describe('contrastRatio', () => {
  it('computes black-on-white and identical-color boundaries', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBe(21);
    expect(contrastRatio('#ffffff', '#000000')).toBe(21);
    expect(contrastRatio('#ffffff', '#ffffff')).toBe(1);
    expect(contrastRatio('#6136f5', '#6136f5')).toBe(1);
  });

  it('handles dark-on-light and light-on-dark symmetrically', () => {
    const darkOnLight = contrastRatio('#1b1b1b', '#f8f8f8');
    expect(darkOnLight).toBeGreaterThan(4.5);
    expect(contrastRatio('#f8f8f8', '#1b1b1b')).toBeCloseTo(darkOnLight!, 10);
  });

  it('rejects malformed and unsupported hex values independently', () => {
    expect(relativeLuminance('#fff')).toBeNull();
    expect(contrastRatio('#gggggg', '#000000')).toBeNull();
    expect(contrastRatio('#000000', '')).toBeNull();
    expect(contrastRatio('white', '#000000')).toBeNull();
  });
});

describe('contrastWarnings', () => {
  it('passes the default theme without advisory warnings', () => {
    expect(contrastWarnings(defaults)).toEqual([]);
  });

  it('separates normal-text boundary ratios around 4.5:1', () => {
    expect(contrastRatio('#767676', '#ffffff')!).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio('#777777', '#ffffff')!).toBeLessThan(4.5);

    const passing = contrastWarnings({ ...defaults, bg: '#ffffff', text: '#767676' });
    expect(passing.find((w) => w.foreground === 'text' && w.background === 'bg')).toBeUndefined();
    const failing = contrastWarnings({ ...defaults, bg: '#ffffff', text: '#777777' });
    const textWarning = failing.find((w) => w.foreground === 'text' && w.background === 'bg');
    expect(textWarning?.minimum).toBe(4.5);
    expect(textWarning!.ratio).toBeLessThan(4.5);
  });

  it('warns for white text on a white background, including accent text and surface pairs', () => {
    const warnings = contrastWarnings({
      ...defaults,
      bg: '#ffffff',
      surface: '#ffffff',
      text: '#ffffff',
      accentText: '#ffffff',
    });
    expect(warnings.map((w) => [w.foreground, w.background])).toEqual([
      ['text', 'bg'],
      ['textMuted', 'bg'],
      ['textFaint', 'bg'],
      ['text', 'surface'],
      ['accentText', 'bg'],
    ]);
  });

  it('warns for dark text on a dark background', () => {
    const warnings = contrastWarnings({ ...defaults, bg: '#111111', text: '#222222' });
    expect(warnings.some((w) => w.foreground === 'text' && w.background === 'bg')).toBe(true);
  });

  it('omits contrast warnings for invalid hex instead of inventing a ratio', () => {
    const warnings = contrastWarnings({ ...defaults, text: '#12', bg: 'not-hex' });
    expect(warnings).toEqual([]);
  });
});
