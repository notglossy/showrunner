'use client';

import { useEffect, useRef, useState } from 'react';

import type { BrowserKioskData } from '@/lib/providers/sample';
import { renderScreenThumbnailDocument } from '@/lib/render/thumbnail';

import { thumbnailScale } from './screen-library';

/**
 * Draws a script-free 1280×800 HTML document scaled to its container's actual width
 * (16:10 in both list and grid layouts). Computed only once scrolled into view (never
 * during SSR) so the inert <template> parser touches only browser DOM and server and
 * client initial markup always match.
 */
export function ScreenThumbnail({
  html,
  sample,
  designCss,
}: {
  html: string;
  sample: BrowserKioskData;
  designCss: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [snapshot, setSnapshot] = useState<{
    html: string;
    sample: BrowserKioskData;
    designCss: string;
    srcDoc: string | null;
  } | null>(null);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    setWidth(element.clientWidth);
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) setWidth(entry.contentRect.width);
          })
        : null;
    resizeObserver?.observe(element);

    const compute = () => {
      const srcDoc = renderScreenThumbnailDocument({ html, sample, designCss });
      setSnapshot({ html, sample, designCss, srcDoc });
    };

    if (typeof IntersectionObserver === 'undefined') {
      const timer = setTimeout(compute, 0);
      return () => {
        clearTimeout(timer);
        resizeObserver?.disconnect();
      };
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        compute();
      }
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      resizeObserver?.disconnect();
    };
  }, [html, sample, designCss]);

  const srcDoc =
    snapshot &&
    snapshot.html === html &&
    snapshot.sample === sample &&
    snapshot.designCss === designCss
      ? snapshot.srcDoc
      : undefined;

  return (
    <div
      ref={containerRef}
      inert
      className="pointer-events-none relative h-full w-full overflow-hidden bg-well"
    >
      {srcDoc ? (
        // Keep the frame in the page's rendering context for high-DPI scaling.
        // Never allow scripts: this document contains user-authored markup.
        <iframe
          title="Static screen thumbnail"
          sandbox="allow-same-origin"
          tabIndex={-1}
          referrerPolicy="no-referrer"
          srcDoc={srcDoc}
          style={{ transform: `scale(${thumbnailScale(width)})` }}
          className="absolute top-0 left-0 h-[800px] w-[1280px] origin-top-left border-0"
        />
      ) : srcDoc === null ? (
        <div className="flex h-full w-full items-center justify-center text-signal">
          <svg
            viewBox="0 0 32 32"
            width="20"
            height="20"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            <title>Preview unavailable</title>
            <rect x="3" y="6" width="26" height="18" rx="2.5" strokeWidth="1.8" />
            <path d="M11 27h10M16 24v3M8 12h7M8 16h11" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </div>
      ) : null}
    </div>
  );
}
