export type ScreenLibraryView = 'list' | 'grid';

/** Only an exact `view=grid` parameter opts into grid; everything else stays compact list. */
export function parseScreenLibraryView(value: string | string[] | undefined): ScreenLibraryView {
  const candidate = Array.isArray(value) ? value[0] : value;
  return candidate === 'grid' ? 'grid' : 'list';
}

export function screenLibraryViewHref(view: ScreenLibraryView): string {
  return view === 'grid' ? '/screens?view=grid' : '/screens';
}

/** Scale factor mapping the 1280×800 render surface onto an available container width. */
export function thumbnailScale(containerWidth: number): number {
  return Number.isFinite(containerWidth) && containerWidth > 0 ? containerWidth / 1280 : 0;
}
