'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import type { UpdateThemeRequest } from '@/lib/api/types';
import { api, ApiClientError } from '@/lib/client/api';
import { contrastWarnings } from '@/lib/design/contrast';
import {
  type Theme,
  THEME_COLORS,
  THEME_FONTS,
  type ThemeColorKey,
  type ThemeFontKey,
  type ThemeGroup,
  type ThemeState,
} from '@/lib/design/tokens';

import { useDraftNavigationGuard } from './draft-navigation';
import { SaveBar } from './save-bar';
import { Button, Card, inputBase } from './ui';

const HEX = /^#[0-9a-f]{6}$/i;
const GROUPS: { id: ThemeGroup; title: string }[] = [
  { id: 'background', title: 'Surfaces' },
  { id: 'text', title: 'Typography colours' },
  { id: 'accent', title: 'Accents' },
];

const stack = (family: string, generic: string) => `"${family}", ${generic}`;

function ChangedMarker() {
  return <span className="ui-caption text-signal">Changed</span>;
}

export function DesignTheme({ state }: { state: ThemeState }) {
  const router = useRouter();
  const [saved, setSaved] = useState<Theme>(state.effective);
  const [colors, setColors] = useState<Record<ThemeColorKey, string>>(state.effective.colors);
  const [fonts, setFonts] = useState<Record<ThemeFontKey, string>>(state.effective.fonts);
  // Last valid hex per color, so the swatch holds still while the text box is mid-edit.
  const [lastValid, setLastValid] = useState<Record<ThemeColorKey, string>>(state.effective.colors);
  // From props, not state: adding or deleting a font refreshes the page's server data.
  const fontList = state.availableFonts;
  const [pending, setPending] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = previewDialogRef.current;
    if (!dialog) return;
    if (previewOpen && !dialog.open) dialog.showModal();
    else if (!previewOpen && dialog.open) dialog.close();
  }, [previewOpen]);

  // A modal left open across the lg breakpoint would hide behind lg:hidden while still trapping focus.
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 64rem)');
    const closeOnDesktop = () => {
      if (desktop.matches) setPreviewOpen(false);
    };
    closeOnDesktop();
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  function closePreview() {
    setPreviewOpen(false);
  }

  const valid = THEME_COLORS.every((t) => HEX.test(colors[t.key]));
  const dirty =
    !valid ||
    THEME_COLORS.some((t) => colors[t.key].toLowerCase() !== saved.colors[t.key]) ||
    THEME_FONTS.some((t) => fonts[t.key] !== saved.fonts[t.key]);

  useDraftNavigationGuard(dirty);

  const touch = () => {
    setNotice(null);
    setConfirmReset(false);
  };

  function adopt(next: ThemeState) {
    setSaved(next.effective);
    setColors(next.effective.colors);
    setLastValid(next.effective.colors);
    setFonts(next.effective.fonts);
  }

  async function save() {
    const body: UpdateThemeRequest = { colors: {}, fonts: {} };
    for (const t of THEME_COLORS) {
      const value = colors[t.key].toLowerCase();
      if (value === saved.colors[t.key]) continue;
      body.colors![t.key] = value === t.default ? null : value;
    }
    for (const t of THEME_FONTS) {
      if (fonts[t.key] === saved.fonts[t.key]) continue;
      body.fonts![t.key] = fonts[t.key] === t.default ? null : fonts[t.key];
    }
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      adopt(await api<ThemeState>('/api/design/theme', { method: 'PATCH', body }));
      setNotice('Connected displays are reloading.');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  async function reset() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setPending(true);
    setError(null);
    setNotice(null);
    try {
      adopt(await api<ThemeState>('/api/design/theme', { method: 'DELETE' }));
      setConfirmReset(false);
      setNotice('Back to the defaults. Connected displays are reloading.');
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiClientError ? err.detail : String(err));
    } finally {
      setPending(false);
    }
  }

  const c = colors;
  const previewColor = (key: ThemeColorKey) => (HEX.test(c[key]) ? c[key] : saved.colors[key]);
  const warnings = contrastWarnings(colors);
  const previewContent = (
    <div
      className="overflow-hidden rounded border"
      style={{
        background: previewColor('bg'),
        borderColor: previewColor('border'),
        color: previewColor('text'),
        fontFamily: stack(fonts.body, 'system-ui, sans-serif'),
      }}
    >
      <div className="flex flex-col items-center gap-4 px-4 py-8 text-center">
        <div
          className="text-sm tracking-tight uppercase"
          style={{
            color: previewColor('accentText'),
            fontFamily: stack(fonts.mono, 'monospace'),
          }}
        >
          SAT 11 OCT
        </div>
        <div className="flex items-start">
          <div
            className="text-6xl leading-none font-medium sm:text-7xl"
            style={{
              color: previewColor('text'),
              fontFamily: stack(fonts.display, 'system-ui, sans-serif'),
            }}
          >
            12:34
          </div>
          <span
            className="mt-1 ml-2 font-mono text-lg"
            style={{ color: previewColor('textFaint') }}
          >
            PM
          </span>
        </div>
        <p className="text-base" style={{ color: previewColor('textMuted') }}>
          Good afternoon
        </p>
      </div>
      <div className="h-2" style={{ background: previewColor('surface') }}>
        <div className="h-full w-1/2" style={{ background: previewColor('accent') }} />
      </div>
    </div>
  );

  return (
    <Card title="Theme">
      <div className="flex flex-col gap-6">
        <p className="text-sm text-subtle">
          Choose the colours and fonts used on your displays. Built-in screens use these choices
          automatically, and custom screens can use them too.
        </p>

        <div className="sticky top-0 z-20 -my-2 flex bg-ground py-2 lg:hidden">
          <Button
            variant="secondary"
            className="w-full shadow-sm"
            aria-expanded={previewOpen}
            aria-controls="theme-preview-dialog"
            onClick={() => setPreviewOpen(true)}
          >
            Preview theme
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {GROUPS.map((group) => (
            <div key={group.id} className="flex flex-col gap-4">
              <h3 className="ui-label text-ink">{group.title}</h3>
              {THEME_COLORS.filter((t) => t.group === group.id).map((t) => {
                const value = colors[t.key];
                const ok = HEX.test(value);
                const changed = ok && value.toLowerCase() !== t.default;
                const fieldWarnings = warnings.filter((w) => w.foreground === t.key);
                const describedBy =
                  [
                    !ok ? `hex-hint-${t.key}` : null,
                    ...fieldWarnings.map((w) => `contrast-${w.foreground}-${w.background}`),
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined;
                return (
                  <div key={t.key} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm text-ink">{t.label}</span>
                      {changed && <ChangedMarker />}
                    </div>
                    <span className="text-xs text-subtle">{t.use}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        aria-label={`${t.label} color`}
                        className="h-10 w-12 shrink-0 field-chrome cursor-pointer bg-white p-1 max-lg:scroll-mt-16"
                        value={(ok ? value : lastValid[t.key]).toLowerCase()}
                        disabled={pending}
                        onChange={(e) => {
                          setColors((p) => ({ ...p, [t.key]: e.target.value }));
                          setLastValid((p) => ({ ...p, [t.key]: e.target.value }));
                          touch();
                        }}
                      />
                      <input
                        type="text"
                        aria-label={`${t.label} hex`}
                        aria-invalid={!ok}
                        aria-describedby={describedBy}
                        spellCheck={false}
                        maxLength={7}
                        className={`${inputBase} min-w-0 flex-1 font-mono max-lg:scroll-mt-16`}
                        value={value}
                        disabled={pending}
                        onChange={(e) => {
                          const next = e.target.value.trim();
                          setColors((p) => ({ ...p, [t.key]: next }));
                          if (HEX.test(next)) setLastValid((p) => ({ ...p, [t.key]: next }));
                          touch();
                        }}
                      />
                    </div>
                    {!ok && (
                      <span id={`hex-hint-${t.key}`} className="text-xs text-danger">
                        Use #rrggbb
                      </span>
                    )}
                    {fieldWarnings.map((w) => (
                      <output
                        key={`${w.foreground}-${w.background}`}
                        id={`contrast-${w.foreground}-${w.background}`}
                        className="block text-xs text-danger"
                      >
                        Contrast warning (advisory): {w.foregroundLabel} on {w.backgroundLabel} is{' '}
                        {w.ratio.toFixed(2)}:1, below WCAG AA&apos;s {w.minimum}:1 for normal text.
                        Saving is still allowed.
                      </output>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-4">
          <h3 className="ui-label text-ink">Fonts</h3>
          <div className="grid gap-6 lg:grid-cols-3">
            {THEME_FONTS.map((t) => {
              const changed = fonts[t.key] !== t.default;
              const options = fontList.includes(fonts[t.key])
                ? fontList
                : [fonts[t.key], ...fontList];
              return (
                <div key={t.key} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`font-${t.key}`} className="text-sm text-ink">
                      {t.label}
                    </label>
                    {changed && <ChangedMarker />}
                  </div>
                  <span className="text-xs text-subtle">{t.use}</span>
                  <select
                    id={`font-${t.key}`}
                    className={`${inputBase} w-full max-lg:scroll-mt-16`}
                    style={{ fontFamily: stack(fonts[t.key], t.generic) }}
                    value={fonts[t.key]}
                    disabled={pending}
                    onChange={(e) => {
                      setFonts((p) => ({ ...p, [t.key]: e.target.value }));
                      touch();
                    }}
                  >
                    {options.map((family) => (
                      <option
                        key={family}
                        value={family}
                        style={{ fontFamily: stack(family, t.generic) }}
                      >
                        {family}
                      </option>
                    ))}
                  </select>
                  <p
                    className="text-lg text-ink"
                    style={{ fontFamily: stack(fonts[t.key], t.generic) }}
                  >
                    Quick brown fox 0123456789
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        <details className="rounded border border-divider p-4 disclosure-feedback">
          <summary className="cursor-pointer text-sm font-medium text-ink">CSS variables</summary>
          <p className="mt-3 text-sm text-subtle">
            Use these names to apply your theme choices when styling custom screens. For example,{' '}
            <code className="font-mono text-xs break-all">color: var(--sr-accent);</code>
          </p>
          <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {GROUPS.map((group) => (
              <section key={group.id} className="min-w-0">
                <h4 className="ui-label text-ink">{group.title}</h4>
                <dl className="mt-3 flex flex-col gap-3">
                  {THEME_COLORS.filter((t) => t.group === group.id).map((t) => (
                    <div key={t.key} className="min-w-0">
                      <dt className="text-xs text-ink">{t.label}</dt>
                      <dd className="mt-1">
                        <code className="font-mono text-xs break-all text-subtle">{t.cssVar}</code>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            ))}
            <section className="min-w-0">
              <h4 className="ui-label text-ink">Fonts</h4>
              <dl className="mt-3 flex flex-col gap-3">
                {THEME_FONTS.map((t) => (
                  <div key={t.key} className="min-w-0">
                    <dt className="text-xs text-ink">{t.label}</dt>
                    <dd className="mt-1">
                      <code className="font-mono text-xs break-all text-subtle">{t.cssVar}</code>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </div>
        </details>

        <dialog
          id="theme-preview-dialog"
          ref={previewDialogRef}
          aria-label="Theme preview"
          onClose={() => setPreviewOpen(false)}
          className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-y-auto border-0 bg-ground p-4 text-ink sm:p-6 lg:hidden"
        >
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="ui-label text-ink">Preview</h3>
              <Button variant="secondary" onClick={closePreview}>
                Back to controls
              </Button>
            </div>
            {previewContent}
          </div>
        </dialog>

        <section aria-label="Theme preview" className="hidden flex-col gap-2 lg:flex">
          <h3 className="ui-label text-ink">Preview</h3>
          {previewContent}
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant={confirmReset ? 'danger' : 'secondary'}
            onClick={() => void reset()}
            disabled={pending}
          >
            {confirmReset ? 'Click again to reset' : 'Reset to defaults'}
          </Button>
          <span className="text-xs text-subtle">Connected displays reload when you save.</span>
        </div>

        <SaveBar
          dirty={dirty}
          pending={pending}
          saved={notice !== null}
          error={error}
          notice={notice}
        >
          <Button
            variant="primary"
            onClick={() => void save()}
            disabled={pending || !valid || !dirty}
          >
            Save changes
          </Button>
        </SaveBar>
      </div>
    </Card>
  );
}
