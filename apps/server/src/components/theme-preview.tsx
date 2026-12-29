'use client';

import { useId } from 'react';

import { themeCss } from '@/lib/design/theme-css';
import type { Theme } from '@/lib/design/tokens';
import type { KioskDataPayload } from '@/lib/providers/payload';

import { ScreenPreview } from './screen-preview';
import { inputBase } from './ui';

export type ThemePreviewData = {
  screens: { id: string; name: string; html: string }[];
  sampleData: KioskDataPayload;
  fontCss: string;
};

export function ThemePreview({
  data,
  theme,
  screenId,
  onScreenChange,
}: {
  data: ThemePreviewData;
  theme: Theme;
  screenId: string;
  onScreenChange: (id: string) => void;
}) {
  const selectId = useId();
  const selected = data.screens.find((s) => s.id === screenId) ?? data.screens[0];
  const designCss = [data.fontCss, themeCss(theme)].filter(Boolean).join('\n');

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={selectId} className="text-xs font-medium text-subtle">
          Preview screen
        </label>
        <select
          id={selectId}
          value={selected?.id ?? ''}
          onChange={(event) => onScreenChange(event.target.value)}
          className={`${inputBase} h-10 max-w-full min-w-0 flex-1 text-base`}
        >
          {data.screens.map((screen) => (
            <option key={screen.id} value={screen.id}>
              {screen.name}
            </option>
          ))}
        </select>
      </div>
      {selected ? (
        <ScreenPreview
          html={selected.html}
          title={selected.name}
          sampleData={data.sampleData}
          designCss={designCss}
          compact
        />
      ) : (
        <p className="text-xs text-subtle">No screens available to preview.</p>
      )}
    </div>
  );
}
