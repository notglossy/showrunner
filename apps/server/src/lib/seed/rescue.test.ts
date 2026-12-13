import { randomUUID } from 'node:crypto';

import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import { getDb } from '@/lib/db/client';
import { devices, playlistItems, screens, settings } from '@/lib/db/schema';
import { registerDevice } from '@/lib/devices/service';
import { createPlaylist } from '@/lib/playlists/service';
import { findScreen, listScreens } from '@/lib/screens/service';

import { BUILTIN_SCREENS } from './screens';
import { rescueEditedBuiltinScreens, seedBuiltinScreens } from './seed';

describe('rescueEditedBuiltinScreens', () => {
  type Builtin = (typeof BUILTIN_SCREENS)[number];
  const [edited, outdated] = BUILTIN_SCREENS as [Builtin, Builtin];
  const longAgo = new Date(Date.now() - 86_400_000);
  const copies = () => listScreens().filter((s) => s.name.endsWith('(your edits)'));

  it('has nothing to rescue in a database seeded by this release', () => {
    expect(seedBuiltinScreens()).toEqual(BUILTIN_SCREENS.map((s) => s.id));
    getDb()
      .update(screens)
      .set({ html: '<p>tampered</p>', createdAt: longAgo })
      .where(eq(screens.id, edited.id))
      .run();
    expect(seedBuiltinScreens()).toEqual([]);
    expect(copies()).toEqual([]);
    expect(findScreen(edited.id)?.html).toBe(edited.html);
  });

  it('copies a built-in edited under an older release and repoints its users, once', () => {
    const db = getDb();
    // A database from v0.3.0-beta.6 or earlier: no rescue marker yet.
    db.delete(settings).where(eq(settings.key, 'builtinRescue')).run();
    // Edited by the owner well after it was seeded.
    db.update(screens)
      .set({ html: '<p>my kitchen clock</p>', createdAt: longAgo })
      .where(eq(screens.id, edited.id))
      .run();
    // Holds an older shipped template and was never touched since seeding.
    db.update(screens)
      .set({ html: '<p>old template</p>', createdAt: longAgo, updatedAt: longAgo })
      .where(eq(screens.id, outdated.id))
      .run();

    const { device } = registerDevice(
      {
        deviceId: randomUUID(),
        model: 'm',
        androidVersion: '11',
        appVersion: '1',
        screenWidth: 1280,
        screenHeight: 800,
      },
      null,
    );
    db.update(devices)
      .set({ assignmentType: 'screen', screenId: edited.id, currentScreenId: edited.id })
      .where(eq(devices.id, device.id))
      .run();
    const playlist = createPlaylist({
      name: 'Loop',
      items: [
        { screenId: edited.id, dwellSeconds: 30 },
        { screenId: outdated.id, dwellSeconds: 30 },
      ],
    });

    expect(seedBuiltinScreens()).toEqual([]);

    const [copy, ...rest] = copies();
    expect(rest).toEqual([]);
    expect(copy).toMatchObject({ name: `${edited.name} (your edits)`, source: 'user' });
    expect(findScreen(copy!.id)?.html).toBe('<p>my kitchen clock</p>');
    // Both built-ins now hold the shipped templates.
    expect(findScreen(edited.id)?.html).toBe(edited.html);
    expect(findScreen(outdated.id)?.html).toBe(outdated.html);

    expect(db.select().from(devices).where(eq(devices.id, device.id)).get()).toMatchObject({
      screenId: copy!.id,
      currentScreenId: copy!.id,
    });
    const items = db
      .select()
      .from(playlistItems)
      .where(eq(playlistItems.playlistId, playlist.id))
      .orderBy(playlistItems.position)
      .all();
    expect(items.map((i) => i.screenId)).toEqual([copy!.id, outdated.id]);

    expect(rescueEditedBuiltinScreens()).toEqual([]);
    expect(copies()).toHaveLength(1);
  });
});
