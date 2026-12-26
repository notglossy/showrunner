import { asc, countDistinct, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { devices, playlistItems, type Screen, screens } from '@/lib/db/schema';

export interface ScreenLibraryItem {
  id: string;
  name: string;
  description: string;
  source: Screen['source'];
  updatedAt: Date;
  html: string;
  displayCount: number;
  playlistCount: number;
}

/**
 * Lists every screen ordered by name with its directly assigned display count and the number of
 * distinct playlists containing it. Fetched in one grouped query so list rendering never queries per row.
 */
export function listScreenLibrary(): ScreenLibraryItem[] {
  return getDb()
    .select({
      id: screens.id,
      name: screens.name,
      description: screens.description,
      source: screens.source,
      updatedAt: screens.updatedAt,
      html: screens.html,
      displayCount: countDistinct(devices.id),
      playlistCount: countDistinct(playlistItems.playlistId),
    })
    .from(screens)
    .leftJoin(devices, eq(devices.screenId, screens.id))
    .leftJoin(playlistItems, eq(playlistItems.screenId, screens.id))
    .groupBy(screens.id)
    .orderBy(asc(screens.name), asc(screens.id))
    .all();
}

/** Human summary of screen usage: omits zero categories, or "Not used" when unused. */
export function formatScreenUsage(displayCount: number, playlistCount: number): string {
  const parts: string[] = [];
  if (displayCount > 0) {
    parts.push(`${displayCount} ${displayCount === 1 ? 'display' : 'displays'}`);
  }
  if (playlistCount > 0) {
    parts.push(`${playlistCount} ${playlistCount === 1 ? 'playlist' : 'playlists'}`);
  }
  return parts.length ? parts.join(' · ') : 'Not used';
}
