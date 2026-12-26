import { randomUUID } from 'node:crypto';

import { beforeEach, describe, expect, it } from 'vitest';

import { getDb } from '@/lib/db/client';
import { devices, playlistItems, playlists, screens } from '@/lib/db/schema';

import { createPlaylist } from '../playlists/service';
import { formatScreenUsage, listScreenLibrary } from './library';
import { createScreen } from './service';

beforeEach(() => {
  const db = getDb();
  db.delete(devices).run();
  db.delete(playlistItems).run();
  db.delete(playlists).run();
  db.delete(screens).run();
});

function addDevice(
  name: string,
  screenId: string | null,
  assignmentType: 'screen' | 'playlist',
  currentScreenId: string | null = screenId,
) {
  const now = new Date();
  getDb()
    .insert(devices)
    .values({
      id: randomUUID(),
      name,
      tokenHash: randomUUID(),
      model: 'Echo_Show_8',
      androidVersion: '11',
      appVersion: '0.1.0',
      screenWidth: 1280,
      screenHeight: 800,
      assignmentType,
      screenId,
      currentScreenId,
      registeredAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

describe('listScreenLibrary', () => {
  it('counts directly assigned displays and distinct playlists once despite repeated items', () => {
    const alpha = createScreen({ name: 'Alpha', description: 'First', html: '<p>alpha</p>' });
    const beta = createScreen({ name: 'Beta', html: '<p>beta</p>' });
    const unused = createScreen({ name: 'Unused', html: '<p>unused</p>' });

    addDevice('Kitchen', alpha.id, 'screen');
    addDevice('Bedroom', alpha.id, 'screen');
    // Shown only via playlist rotation: currentScreenId is alpha, but not a direct assignment.
    addDevice('Hallway', null, 'playlist', alpha.id);
    addDevice('Office', beta.id, 'screen');

    createPlaylist({
      name: 'Loop One',
      items: [
        { screenId: alpha.id, dwellSeconds: 10 },
        { screenId: beta.id, dwellSeconds: 10 },
        { screenId: alpha.id, dwellSeconds: 15 },
      ],
    });
    createPlaylist({
      name: 'Loop Two',
      items: [{ screenId: alpha.id, dwellSeconds: 20 }],
    });

    const rows = listScreenLibrary();
    expect(rows.map((r) => [r.name, r.displayCount, r.playlistCount])).toEqual([
      ['Alpha', 2, 2],
      ['Beta', 1, 1],
      ['Unused', 0, 0],
    ]);
    const first = rows[0]!;
    expect(first).toMatchObject({
      id: alpha.id,
      description: 'First',
      source: 'user',
      html: '<p>alpha</p>',
    });
    expect(first.updatedAt).toBeInstanceOf(Date);
    expect(unused.id).toBe(rows[2]!.id);
  });

  it('orders stably by name even with ties', () => {
    const b = createScreen({ name: 'Same', html: '<p>b</p>' });
    const a = createScreen({ name: 'Same', html: '<p>a</p>' });
    const zeta = createScreen({ name: 'Zeta', html: '<p>z</p>' });
    const able = createScreen({ name: 'Able', html: '<p>able</p>' });

    const rows = listScreenLibrary();
    expect(rows.map((r) => r.id)).toEqual([able.id, ...[a.id, b.id].sort(), zeta.id]);
    expect(rows.map((r) => r.name)).toEqual(['Able', 'Same', 'Same', 'Zeta']);
  });
});

describe('formatScreenUsage', () => {
  it('joins plural and singular counts with a middle dot', () => {
    expect(formatScreenUsage(2, 1)).toBe('2 displays · 1 playlist');
    expect(formatScreenUsage(1, 1)).toBe('1 display · 1 playlist');
    expect(formatScreenUsage(4, 3)).toBe('4 displays · 3 playlists');
  });

  it('omits zero categories and falls back to Not used', () => {
    expect(formatScreenUsage(1, 0)).toBe('1 display');
    expect(formatScreenUsage(0, 2)).toBe('2 playlists');
    expect(formatScreenUsage(0, 1)).toBe('1 playlist');
    expect(formatScreenUsage(0, 0)).toBe('Not used');
  });
});
