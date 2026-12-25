import { describe, expect, it } from 'vitest';

import {
  consumeCreatedHandoff,
  planSaveCompletion,
  stashCreatedHandoff,
} from './use-created-editor';

describe('planSaveCompletion', () => {
  it('navigates a clean create to the canonical edit URL', () => {
    expect(
      planSaveCompletion({
        sentSnapshot: '{"name":"Clock"}',
        currentSnapshot: '{"name":"Clock"}',
        pathname: '/screens/new',
        editHref: '/screens/s-1',
      }),
    ).toEqual({ type: 'replace', href: '/screens/s-1' });
  });

  it('defers replace when edits were typed while create POST was pending', () => {
    expect(
      planSaveCompletion({
        sentSnapshot: '{"name":"Clock"}',
        currentSnapshot: '{"name":"Kitchen clock"}',
        pathname: '/screens/new',
        editHref: '/screens/s-1',
      }),
    ).toEqual({ type: 'defer' });
  });

  it('keeps deferring across PATCH retries that gain more input, then replaces once clean', () => {
    const editHref = '/playlists/p-1';
    const base = { pathname: '/playlists/new', editHref };

    expect(
      planSaveCompletion({
        ...base,
        sentSnapshot: '{"name":"A"}',
        currentSnapshot: '{"name":"AB"}',
      }),
    ).toEqual({ type: 'defer' });
    // A failed PATCH does not call planSaveCompletion; a dirty retry PATCH still must not replace.
    expect(
      planSaveCompletion({
        ...base,
        sentSnapshot: '{"name":"AB"}',
        currentSnapshot: '{"name":"ABC"}',
      }),
    ).toEqual({ type: 'defer' });
    expect(
      planSaveCompletion({
        ...base,
        sentSnapshot: '{"name":"ABC"}',
        currentSnapshot: '{"name":"ABC"}',
      }),
    ).toEqual({ type: 'replace', href: editHref });
  });

  it('only refreshes on the canonical edit URL, preserving in-flight late edits', () => {
    for (const currentSnapshot of ['{"name":"Sent"}', '{"name":"Edited mid-PATCH"}']) {
      expect(
        planSaveCompletion({
          sentSnapshot: '{"name":"Sent"}',
          currentSnapshot,
          pathname: '/screens/s-1',
          editHref: '/screens/s-1',
        }),
      ).toEqual({ type: 'refresh' });
    }
  });
});

describe('created handoff', () => {
  it('returns input typed during routing once, never replaying it afterwards', () => {
    const key = 'handoff-test:/screens:1';
    const live = { name: 'Saved name' };
    const sentSnapshot = JSON.stringify(live);
    stashCreatedHandoff(key, () => ({ ...live }));

    // Typing continues on the old mounted editor after router.replace() was called.
    live.name = 'Typed while route loads';
    const handedOff = consumeCreatedHandoff<{ name: string }>(key);

    expect(handedOff).toEqual({ name: 'Typed while route loads' });
    expect(JSON.stringify(handedOff)).not.toBe(sentSnapshot);
    expect(consumeCreatedHandoff(key)).toBeUndefined();
  });

  it('does not hand a draft to a different record id', () => {
    const key = 'handoff-test:/playlists:p-a';
    stashCreatedHandoff(key, () => ({ name: 'A' }));

    expect(consumeCreatedHandoff('handoff-test:/playlists:p-b')).toBeUndefined();
    expect(consumeCreatedHandoff(key)).toEqual({ name: 'A' });
  });
});
