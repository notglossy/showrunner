import { type Theme, THEME_COLORS, THEME_FONTS } from './tokens';

/** `:root{--sr-*:...}` for the kiosk document shell. Pure; font values get quotes and the generic fallback. */
export function themeCss(theme: Theme): string {
  const vars: string[] = [];
  for (const token of THEME_COLORS) {
    const value = theme.colors[token.key];
    if (!/^#[0-9a-f]{6}$/i.test(value))
      throw new Error(`Invalid theme color for ${token.key}: ${value}`);
    vars.push(`${token.cssVar}:${value};`);
  }
  for (const token of THEME_FONTS) {
    const family = theme.fonts[token.key];
    if (!family || /["<>;{}\\]/.test(family))
      throw new Error(`Invalid theme font for ${token.key}: ${family}`);
    vars.push(`${token.cssVar}:"${family}", ${token.generic};`);
  }
  return `:root{${vars.join('')}}\nhtml,body{background:var(--sr-bg)}`;
}
