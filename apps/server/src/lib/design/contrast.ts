import type { ThemeColorKey } from './tokens';

const HEX6 = /^#[0-9a-f]{6}$/i;

/** WCAG 2.x relative luminance for an opaque #rrggbb color, or null when the hex is invalid. */
export function relativeLuminance(hex: string): number | null {
  if (!HEX6.test(hex)) return null;
  const linearize = (start: number) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(1) + 0.7152 * linearize(3) + 0.0722 * linearize(5);
}

/** WCAG contrast ratio between two #rrggbb colors (1–21), or null if either hex is invalid. */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = relativeLuminance(foreground);
  const bg = relativeLuminance(background);
  if (fg === null || bg === null) return null;
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}

export interface ContrastWarning {
  foreground: ThemeColorKey;
  background: ThemeColorKey;
  foregroundLabel: string;
  backgroundLabel: string;
  ratio: number;
  minimum: number;
}

const NORMAL_TEXT_MINIMUM = 4.5;
const TEXT_PAIRS: readonly {
  foreground: ThemeColorKey;
  background: ThemeColorKey;
  foregroundLabel: string;
  backgroundLabel: string;
}[] = [
  {
    foreground: 'text',
    background: 'bg',
    foregroundLabel: 'Text',
    backgroundLabel: 'Background',
  },
  {
    foreground: 'textMuted',
    background: 'bg',
    foregroundLabel: 'Muted text',
    backgroundLabel: 'Background',
  },
  {
    foreground: 'textFaint',
    background: 'bg',
    foregroundLabel: 'Faint text',
    backgroundLabel: 'Background',
  },
  {
    foreground: 'text',
    background: 'surface',
    foregroundLabel: 'Text',
    backgroundLabel: 'Surface',
  },
  {
    foreground: 'accentText',
    background: 'bg',
    foregroundLabel: 'Accent text',
    backgroundLabel: 'Background',
  },
];

/** Advisory AA normal-text warnings for sample foreground/background pairs with valid hex values. */
export function contrastWarnings(colors: Record<ThemeColorKey, string>): ContrastWarning[] {
  const warnings: ContrastWarning[] = [];
  for (const pair of TEXT_PAIRS) {
    const ratio = contrastRatio(colors[pair.foreground], colors[pair.background]);
    if (ratio !== null && ratio < NORMAL_TEXT_MINIMUM) {
      warnings.push({ ...pair, ratio, minimum: NORMAL_TEXT_MINIMUM });
    }
  }
  return warnings;
}
