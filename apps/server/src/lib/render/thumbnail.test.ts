import { describe, expect, it } from 'vitest';

import { samplePayload } from '@/lib/providers/sample';

import {
  getThumbnailValue,
  isSafeThumbnailAttribute,
  isSafeThumbnailResourceUrl,
  isThumbnailMissing,
  parseThumbnailAttrBindings,
  renderScreenThumbnailDocument,
  sanitizeThumbnailCss,
  thumbnailBindingText,
} from './thumbnail';

describe('thumbnail data bindings', () => {
  const sample = samplePayload();

  it('resolves nested and derived time fields from sample data', () => {
    expect(getThumbnailValue(sample, 'time.hhmm')).toBe('2:15');
    expect(getThumbnailValue(sample, 'time.hhmm24')).toBe('14:15');
    expect(getThumbnailValue(sample, 'weather.location.name')).toBe('Los Angeles, California');
    expect(getThumbnailValue(sample, 'weather.current.temperature')).toEqual(expect.any(Number));
  });

  it('survives null or missing intermediates such as unavailable weather.current', () => {
    expect(getThumbnailValue({ a: null }, 'a.b.c')).toBeUndefined();
    expect(getThumbnailValue({}, 'a.b')).toBeUndefined();
    expect(getThumbnailValue(sample, 'weather.nope.deep')).toBeUndefined();
    expect(getThumbnailValue('scalar', 'a.b')).toBeUndefined();
    const offline = { ...sample, weather: { ...sample.weather, current: null } };
    expect(
      thumbnailBindingText(getThumbnailValue(offline, 'weather.current.temperature'), '--'),
    ).toBe('--');
  });

  it('matches runtime missing-value and data-fallback semantics', () => {
    for (const missing of [undefined, null, '', { a: 1 }, [1]]) {
      expect(isThumbnailMissing(missing)).toBe(true);
    }
    for (const present of [0, false, '0', 'ok']) {
      expect(isThumbnailMissing(present)).toBe(false);
    }
    expect(thumbnailBindingText(0, null)).toBe('0');
    expect(thumbnailBindingText(false, null)).toBe('false');
    expect(thumbnailBindingText(undefined, null)).toBe('—');
    expect(thumbnailBindingText(null, 'N/A')).toBe('N/A');
    // An explicit empty data-fallback="" must produce empty text, not the em dash.
    expect(thumbnailBindingText(null, '')).toBe('');
  });

  it('parses data-bind-attr pairs the way the runtime does', () => {
    const pairs = parseThumbnailAttrBindings(
      ' title : weather.current.condition ;data-temp: weather.today.high;bad',
    );
    expect(pairs).toEqual([
      { attr: 'title', path: 'weather.current.condition' },
      { attr: 'data-temp', path: 'weather.today.high' },
    ]);
    expect(parseThumbnailAttrBindings(null)).toEqual([]);
    expect(parseThumbnailAttrBindings(':noattr')).toEqual([]);
  });
});

describe('thumbnail sanitization rules', () => {
  it('blocks event handlers and document-active attributes', () => {
    expect(isSafeThumbnailAttribute('onclick')).toBe(false);
    expect(isSafeThumbnailAttribute('ONANIMATIONSTART')).toBe(false);
    expect(isSafeThumbnailAttribute('srcdoc')).toBe(false);
    expect(isSafeThumbnailAttribute('formaction')).toBe(false);
    expect(isSafeThumbnailAttribute('class')).toBe(true);
    expect(isSafeThumbnailAttribute('viewBox')).toBe(true);
  });

  it('allows only fragment links and non-scriptable raster data images', () => {
    expect(isSafeThumbnailResourceUrl('#gradient')).toBe(true);
    expect(isSafeThumbnailResourceUrl(' data:image/png;base64,AAAA ')).toBe(true);
    expect(isSafeThumbnailResourceUrl('https://evil.example/x.png')).toBe(false);
    expect(isSafeThumbnailResourceUrl('/local/x.png')).toBe(false);
    expect(isSafeThumbnailResourceUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeThumbnailResourceUrl('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false);
  });

  it('removes CSS imports and external urls, keeping local paint servers', () => {
    const css =
      '@import url("https://evil.example/a.css"); .a{fill:url(#grad);background:url("https://evil.example/x.png")} .b{background:url(data:image/png;base64,AAAA)}';
    const cleaned = sanitizeThumbnailCss(css);
    expect(cleaned).not.toContain('@import');
    expect(cleaned).not.toContain('evil.example');
    expect(cleaned).toContain('url(#grad)');
    expect(cleaned).toContain('url("data:image/png;base64,AAAA")');
    expect(sanitizeThumbnailCss('background:url(/kiosk/fonts/inter.woff2)')).toBe(
      'background:url("")',
    );
  });

  it('returns null without a browser document rather than executing template markup', () => {
    const result = renderScreenThumbnailDocument({
      html: '<p>hi</p>',
      sample: samplePayload(),
      designCss: '',
    });
    expect(result).toBeNull();
  });
});
