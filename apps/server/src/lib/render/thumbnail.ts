import type { BrowserKioskData } from '@/lib/providers/sample';

import { BASE_CSS } from './document';

const MISSING_TEXT = '—';
const SVG_NS = 'http://www.w3.org/2000/svg';

// Preserve the animation name: disabling it would leave fade-ins at opacity zero.
const STATIC_OVERRIDE_CSS = `
img:not([src]){display:none}
*,*::before,*::after {
  animation-duration:0s!important;
  animation-delay:0s!important;
  animation-iteration-count:1!important;
  animation-fill-mode:forwards!important;
  animation-play-state:running!important;
  transition:none!important;
}
`;

const BLOCKED_TAGS: Record<string, true> = {
  script: true,
  noscript: true,
  iframe: true,
  frame: true,
  frameset: true,
  object: true,
  embed: true,
  applet: true,
  link: true,
  meta: true,
  base: true,
  template: true,
  animate: true,
  animatemotion: true,
  animatetransform: true,
  animatecolor: true,
  set: true,
  discard: true,
};

const URL_ATTRIBUTES: Record<string, true> = { src: true, href: true, 'xlink:href': true };

/** Walks a dotted path against sample data without throwing on null intermediates. */
export function getThumbnailValue(data: unknown, path: string): unknown {
  let value: unknown = data;
  for (const key of String(path).split('.')) {
    if (value === null || value === undefined) return undefined;
    if (typeof value !== 'object' && typeof value !== 'function') return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value === null || value === undefined ? undefined : value;
}

/** Matches the kiosk runtime's missing-value rule (objects, null and empty strings fall back). */
export function isThumbnailMissing(value: unknown): boolean {
  return value === undefined || value === null || value === '' || typeof value === 'object';
}

/** Text for a data-bind element, honouring an explicit data-fallback (even an empty one). */
export function thumbnailBindingText(value: unknown, fallback: string | null): string {
  return isThumbnailMissing(value) ? (fallback ?? MISSING_TEXT) : String(value);
}

/** Parses data-bind-attr pairs ("title: weather.current.condition; data-x: ...") like the runtime. */
export function parseThumbnailAttrBindings(spec: string | null): { attr: string; path: string }[] {
  if (!spec) return [];
  const out: { attr: string; path: string }[] = [];
  for (const pair of spec.split(';')) {
    const idx = pair.indexOf(':');
    if (idx < 1) continue;
    const attr = pair.slice(0, idx).trim();
    const path = pair.slice(idx + 1).trim();
    if (attr) out.push({ attr, path });
  }
  return out;
}

/** Attributes never allowed on a static thumbnail (event handlers and document-active sinks). */
export function isSafeThumbnailAttribute(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower.startsWith('on')) return false;
  return lower !== 'srcdoc' && lower !== 'formaction' && lower !== 'action';
}

/**
 * URLs safe inside the thumbnail: fragment references (SVG gradients/use) and raster data images.
 * Remote URLs, relative paths and scriptable SVG data URLs are refused.
 */
export function isSafeThumbnailResourceUrl(value: string): boolean {
  const trimmed = value.trim();
  if (trimmed.startsWith('#')) return true;
  return /^data:image\/(png|jpeg|jpg|gif|webp)[;,]/i.test(trimmed);
}

/** Strips @import and non-local url() targets from CSS so styles cannot reference remote content. */
export function sanitizeThumbnailCss(css: string): string {
  return (
    css
      // Consume the whole import target first: font weight lists can contain semicolons.
      .replace(/@import\s*(?:url\([^)]*\)|"[^"]*"|'[^']*')[^;{}]*(?:;|$)/gi, '')
      .replace(/expression\s*\(/gi, 'none(')
      .replace(/javascript\s*:/gi, '')
      .replace(/url\(\s*(['"]?)([^'")]*?)\1\s*\)/gi, (_match, _quote: string, target: string) => {
        const trimmed = target.trim();
        return isSafeThumbnailResourceUrl(trimmed) && trimmed.startsWith('data:image/')
          ? `url("${trimmed}")`
          : trimmed.startsWith('#')
            ? `url(${trimmed})`
            : 'url("")';
      })
  );
}

function applyThumbnailBindings(root: DocumentFragment, sample: BrowserKioskData): void {
  for (const el of root.querySelectorAll('[data-bind]')) {
    const value = getThumbnailValue(sample, el.getAttribute('data-bind') ?? '');
    const text = thumbnailBindingText(value, el.getAttribute('data-fallback'));
    if (el.textContent !== text) el.textContent = text;
    el.toggleAttribute('data-bind-missing', isThumbnailMissing(value));
  }
  for (const el of root.querySelectorAll('[data-bind-attr]')) {
    for (const { attr, path } of parseThumbnailAttrBindings(el.getAttribute('data-bind-attr'))) {
      if (!isSafeThumbnailAttribute(attr)) continue;
      const value = getThumbnailValue(sample, path);
      if (isThumbnailMissing(value) && value !== '') el.removeAttribute(attr);
      else el.setAttribute(attr, String(value));
    }
  }
}

/**
 * Draws the known built-in Dial geometry (ticks and hand rotations) that its script normally builds.
 * Matches by structure only, so duplicated screens are included and arbitrary templates stay untouched.
 */
function drawStaticDial(root: DocumentFragment, sample: BrowserKioskData): void {
  for (const dial of root.querySelectorAll('svg.dial[viewBox="0 0 620 620"]')) {
    const ticks = dial.querySelector('g#ticks');
    const handHour = dial.querySelector<SVGLineElement>('line#handHour');
    const handMin = dial.querySelector<SVGLineElement>('line#handMin');
    const handSec = dial.querySelector<SVGGElement>('g#handSec');
    if (!ticks || !handHour || !handMin || !handSec) continue;

    const doc = root.ownerDocument;
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0;
      const a = (i * 6 * Math.PI) / 180;
      const rOut = 302;
      const rIn = major ? 276 : 292;
      const line = doc.createElementNS(SVG_NS, 'line');
      line.setAttribute('class', major ? 'tick-hour' : 'tick-min');
      line.setAttribute('x1', (310 + Math.sin(a) * rIn).toFixed(2));
      line.setAttribute('y1', (310 - Math.cos(a) * rIn).toFixed(2));
      line.setAttribute('x2', (310 + Math.sin(a) * rOut).toFixed(2));
      line.setAttribute('y2', (310 - Math.cos(a) * rOut).toFixed(2));
      ticks.appendChild(line);
    }

    const seconds = Number(sample.time.second) || 0;
    const minutes = Number(sample.time.minute) || 0;
    const hours = (Number(sample.time.hour24) || 0) % 12;
    handHour.style.transform = `rotate(${(hours * 30 + minutes * 0.5).toFixed(3)}deg)`;
    handMin.style.transform = `rotate(${(minutes * 6 + seconds * 0.1).toFixed(3)}deg)`;
    handSec.style.transform = `rotate(${seconds * 6}deg)`;
  }
}

function sanitizeThumbnailFragment(root: DocumentFragment): void {
  for (const el of Array.from(root.querySelectorAll('*'))) {
    if (BLOCKED_TAGS[el.localName.toLowerCase()]) el.remove();
  }
  for (const el of root.querySelectorAll('*')) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (!isSafeThumbnailAttribute(name) || name === 'srcset' || name === 'http-equiv') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (URL_ATTRIBUTES[name] && !isSafeThumbnailResourceUrl(attr.value)) {
        el.removeAttribute(attr.name);
      } else if (name === 'style') {
        el.setAttribute(attr.name, sanitizeThumbnailCss(attr.value));
      }
    }
  }
  for (const style of root.querySelectorAll('style')) {
    style.textContent = sanitizeThumbnailCss(style.textContent ?? '');
  }
}

/**
 * Builds an inert srcdoc for a sandboxed thumbnail. The resource policy must precede
 * all template markup; CSS filtering alone cannot prevent subresource requests.
 */
export function renderScreenThumbnailDocument(
  { html, sample, designCss }: { html: string; sample: BrowserKioskData; designCss: string },
  doc?: Document,
): string | null {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc || !html.trim()) return null;
  try {
    const template = targetDoc.createElement('template');
    template.innerHTML = html;
    const content = template.content;
    applyThumbnailBindings(content, sample);
    drawStaticDial(content, sample);
    sanitizeThumbnailFragment(content);
    const visible = Array.from(content.childNodes).some((node) =>
      node.nodeType === 1
        ? (node as Element).localName !== 'style'
        : node.nodeType === 3 && node.textContent?.trim(),
    );
    if (!visible) return null;

    // Only server-generated design CSS may keep its local @font-face URLs.
    // The template's own styles have already passed through sanitizeThumbnailFragment.
    const css = BASE_CSS + designCss.replaceAll('<', '\\3c ');
    return `<!doctype html><html lang="en" data-viewer="preview"><head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="color-scheme" content="dark">
<style>${css}</style></head><body>${template.innerHTML}<style>${STATIC_OVERRIDE_CSS}</style></body></html>`;
  } catch {
    return null;
  }
}
