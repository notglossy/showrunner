import { randomUUID } from 'node:crypto';

import { count, eq } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { devices, playlistItems, screens, settings } from '@/lib/db/schema';
import { publish } from '@/lib/events/bus';
import { createScreen } from '@/lib/screens/service';

import { BUILTIN_SCREENS } from './screens';

const RESCUE_KEY = 'builtinRescue';

// A seeded row gets createdAt and updatedAt from two clock reads, so they can differ by a tick.
const UNTOUCHED_SLACK_MS = 1000;

function markRescueDone(): void {
  getDb()
    .insert(settings)
    .values({ key: RESCUE_KEY, value: true })
    .onConflictDoNothing({ target: settings.key })
    .run();
}

/**
 * One-time upgrade step, run before the first sync of a database: releases up to v0.3.0-beta.6 let
 * owners edit built-in screens in place, and the sync would overwrite that work. Every built-in row
 * that was modified after it was seeded and whose template differs from the shipped one is copied to
 * a user screen named "<name> (your edits)", and the displays and playlist items that pointed at the
 * built-in are moved to the copy. Returns the names of the copies; later calls do nothing.
 */
export function rescueEditedBuiltinScreens(): string[] {
  const db = getDb();
  if (db.select().from(settings).where(eq(settings.key, RESCUE_KEY)).get()) return [];
  const rescued: string[] = [];
  db.transaction((tx) => {
    for (const row of tx.select().from(screens).where(eq(screens.source, 'builtin')).all()) {
      const shipped = BUILTIN_SCREENS.find((s) => s.id === row.id);
      if (!shipped || row.html === shipped.html) continue;
      // Never modified since seeding: an older shipped template, not owner work.
      if (row.updatedAt.getTime() - row.createdAt.getTime() <= UNTOUCHED_SLACK_MS) continue;
      const copyId = randomUUID();
      const name = `${row.name} (your edits)`;
      tx.insert(screens)
        .values({
          id: copyId,
          name,
          description: row.description,
          html: row.html,
          dataRefreshSeconds: row.dataRefreshSeconds,
          generationPrompt: row.generationPrompt,
          source: 'user',
        })
        .run();
      tx.update(devices).set({ screenId: copyId }).where(eq(devices.screenId, row.id)).run();
      tx.update(devices)
        .set({ currentScreenId: copyId })
        .where(eq(devices.currentScreenId, row.id))
        .run();
      tx.update(playlistItems)
        .set({ screenId: copyId })
        .where(eq(playlistItems.screenId, row.id))
        .run();
      rescued.push(name);
    }
  });
  markRescueDone();
  return rescued;
}

/**
 * Brings existing built-in screen rows in line with the shipped templates: updates name, description,
 * html and refresh interval when they differ, and tells devices showing a changed screen to reload.
 * Built-ins are read-only (the API refuses edits), and edits made before that rule existed are copied
 * out first by rescueEditedBuiltinScreens, so no owner changes are lost. Built-ins the owner
 * deleted are not re-created, and rows with another source are left alone. Returns the ids updated.
 */
export function syncBuiltinScreens(): string[] {
  const db = getDb();
  const updated: string[] = [];
  const reload: string[] = [];
  db.transaction((tx) => {
    for (const row of tx.select().from(screens).where(eq(screens.source, 'builtin')).all()) {
      const shipped = BUILTIN_SCREENS.find((s) => s.id === row.id);
      if (!shipped) continue;
      if (
        row.name === shipped.name &&
        row.description === shipped.description &&
        row.html === shipped.html &&
        row.dataRefreshSeconds === shipped.dataRefreshSeconds
      ) {
        continue;
      }
      tx.update(screens)
        .set({
          name: shipped.name,
          description: shipped.description,
          html: shipped.html,
          dataRefreshSeconds: shipped.dataRefreshSeconds,
        })
        .where(eq(screens.id, row.id))
        .run();
      const showing = tx
        .select({ id: devices.id })
        .from(devices)
        .where(eq(devices.currentScreenId, row.id))
        .all();
      reload.push(...showing.map((d) => d.id));
      updated.push(row.id);
    }
  });
  // Published after the commit. Usually nobody is subscribed yet at startup (devices reconnect and
  // load the fresh page); this covers calling it on a running server.
  for (const id of reload) publish(id, { type: 'reload' });
  return updated;
}

/**
 * Inserts the built-in screens when the screens table is empty (first boot); otherwise rescues
 * built-ins edited under an older release (once), then syncs the existing built-in rows to the
 * shipped templates. Returns the ids inserted.
 * They stay read-only (source 'builtin'); the owner duplicates one to get an editable copy.
 */
export function seedBuiltinScreens(): string[] {
  const db = getDb();
  const existing = db.select({ n: count() }).from(screens).get()?.n ?? 0;
  if (existing > 0) {
    const rescued = rescueEditedBuiltinScreens();
    if (rescued.length) {
      console.warn(
        `[showrunner] built-in screens are now read-only; your edited copies were kept as: ${rescued.join(', ')}`,
      );
    }
    syncBuiltinScreens();
    return [];
  }
  // Nothing to rescue in a fresh database.
  markRescueDone();
  for (const screen of BUILTIN_SCREENS) createScreen({ ...screen, source: 'builtin' });
  return BUILTIN_SCREENS.map((s) => s.id);
}
