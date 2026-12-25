import { describe, expect, it } from 'vitest';

import {
  createHistoryGuardState,
  getHistoryNavigation,
  type HistoryGuardEffect,
  type HistoryGuardState,
  reduceHistoryGuard,
} from './history-traversal';

interface SimEntry {
  key: string;
  url: string;
}

/**
 * Drives the reducer like the provider does: records traverseTo targets and lets tests deliver the
 * resulting popstate explicitly, so delayed traversal completion is observable.
 */
function harness(stack: SimEntry[], startIndex: number, dirty = true) {
  let index = startIndex;
  let state: HistoryGuardState = createHistoryGuardState(stack[startIndex]?.key ?? null);
  const traversals: string[] = [];
  const effects: HistoryGuardEffect[] = [];

  const apply = (effect: HistoryGuardEffect) => {
    effects.push(effect);
    if (effect.traverseKey) traversals.push(effect.traverseKey);
  };

  const traverseBrowserTo = (toIndex: number, currentDirty = dirty) => {
    const from = stack[index];
    index = toIndex;
    const current = stack[index];
    const { state: next, effect } = reduceHistoryGuard(state, {
      type: 'popstate',
      currentKey: current?.key ?? null,
      currentUrl: current?.url ?? '',
      previousKey: from?.key ?? null,
      dirty: currentDirty,
    });
    state = next;
    apply(effect);
    return effect;
  };

  return {
    get state() {
      return state;
    },
    get index() {
      return index;
    },
    traversals,
    effects,
    /** Browser back/forward user gesture: moves to entry `toIndex` and fires popstate. */
    traverseBrowserTo,
    /** Provider-issued traverseTo(key) completing and firing its popstate. */
    completeIssuedTraversal() {
      const target = traversals[traversals.length - 1];
      const toIndex = stack.findIndex((entry) => entry.key === target);
      if (toIndex < 0) throw new Error(`Target ${target} not in stack`);
      return traverseBrowserTo(toIndex);
    },
    decision(kind: 'stay' | 'discard') {
      const { state: next, effect } = reduceHistoryGuard(state, { type: kind });
      state = next;
      apply(effect);
      return effect;
    },
  };
}

const stack = [
  { key: 'entry-a', url: 'https://app.test/a' },
  { key: 'entry-b', url: 'https://app.test/b' },
  { key: 'entry-c', url: 'https://app.test/c' },
  { key: 'entry-d', url: 'https://app.test/d' },
];

describe('reduceHistoryGuard', () => {
  it('passes clean Back and Forward traversals straight through and tracks the settled key', () => {
    const sim = harness(stack, 1, false);

    expect(sim.traverseBrowserTo(0)).toEqual({
      suppressPopstate: false,
      openPrompt: false,
      closePrompt: false,
      traverseKey: null,
    });
    expect(sim.state).toMatchObject({ phase: 'idle', settledKey: 'entry-a' });

    expect(sim.traverseBrowserTo(3)).toEqual({
      suppressPopstate: false,
      openPrompt: false,
      closePrompt: false,
      traverseKey: null,
    });
    expect(sim.state).toMatchObject({ phase: 'idle', settledKey: 'entry-d' });
    expect(sim.traversals).toEqual([]);
  });

  it('guards dirty Back: suppresses Next on attempt and rollback, then Stay keeps source', () => {
    const sim = harness(stack, 2, true); // at entry-c

    // Browser moves Back to entry-a (even multi-step back).
    const first = sim.traverseBrowserTo(0);
    expect(first).toEqual({
      suppressPopstate: true,
      openPrompt: true,
      closePrompt: false,
      traverseKey: 'entry-c',
    });
    expect(sim.traversals).toEqual(['entry-c']);

    // Rollback lands back at source: Next must stay suppressed so editor never remounts.
    const settled = sim.completeIssuedTraversal();
    expect(settled.suppressPopstate).toBe(true);
    expect(settled.traverseKey).toBeNull();
    expect(settled.openPrompt).toBe(true);
    expect(sim.state.phase).toBe('prompting');
    expect(sim.index).toBe(2);

    // Stay only closes the dialog; no pushState or extra traversal rewrites the forward stack.
    const stay = sim.decision('stay');
    expect(stay.closePrompt).toBe(true);
    expect(stay.traverseKey).toBeNull();
    expect(sim.state).toEqual({
      phase: 'idle',
      settledKey: 'entry-c',
      attempt: null,
      decision: null,
    });

    // Later clean traversal (after saving, dirty=false) is immediate and unguarded.
    expect(sim.traverseBrowserTo(0, false).suppressPopstate).toBe(false);
    expect(sim.index).toBe(0);
  });

  it('guards dirty Forward: Discard replays to the exact entry once and lets Next restore', () => {
    const sim = harness(stack, 1, true); // at entry-b, Forward target entry-d is index 3
    const toForward = stack.findIndex((entry) => entry.key === 'entry-d');

    // Simulate a Forward jump to entry-d; rollback brings browser back to entry-b.
    sim.traverseBrowserTo(toForward);
    sim.completeIssuedTraversal();
    expect(sim.state.phase).toBe('prompting');

    const discard = sim.decision('discard');
    expect(discard.closePrompt).toBe(true);
    expect(discard.traverseKey).toBe('entry-d');

    // Exact destination popstate passes through to Next so it restores D exactly once.
    const arrival = sim.completeIssuedTraversal();
    expect(arrival.suppressPopstate).toBe(false);
    expect(arrival.traverseKey).toBeNull();
    expect(arrival.openPrompt).toBe(false);
    expect(arrival.closePrompt).toBe(false);
    expect(sim.state).toMatchObject({ phase: 'idle', settledKey: 'entry-d' });
    expect(sim.traversals).toEqual(['entry-b', 'entry-d']);

    // No further replay popstates are generated or intercepted after settling.
    expect(sim.traversals).toEqual(['entry-b', 'entry-d']);
  });

  it('handles Discard clicked before rollback settles and never double-navigates', () => {
    const sim = harness(stack, 2, true);
    sim.traverseBrowserTo(1); // Back to entry-b

    // User clicks Discard while rollback to entry-c is still in flight.
    const earlyDiscard = sim.decision('discard');
    expect(earlyDiscard.closePrompt).toBe(true);
    expect(earlyDiscard.traverseKey).toBeNull();

    // Rollback popstate reaches source: suppressed from Next, and immediately replays to destination.
    const rollbackArrival = sim.completeIssuedTraversal();
    expect(rollbackArrival.suppressPopstate).toBe(true);
    expect(rollbackArrival.openPrompt).toBe(false);
    expect(rollbackArrival.traverseKey).toBe('entry-b');

    // Replay arrival hands off to Next once and does not reissue traverseTo.
    const replayArrival = sim.completeIssuedTraversal();
    expect(replayArrival.suppressPopstate).toBe(false);
    expect(replayArrival.traverseKey).toBeNull();
    expect(sim.traversals).toEqual(['entry-c', 'entry-b']);
    expect(sim.state.phase).toBe('idle');
  });

  it('finishes Stay rollback after dirty turns false without reopening the prompt', () => {
    const sim = harness(stack, 3, true);
    sim.traverseBrowserTo(2); // Back from d to c

    // User hits Stay before rollback reaches source, then an autosave makes editor clean.
    const earlyStay = sim.decision('stay');
    expect(earlyStay.closePrompt).toBe(true);

    // Superseding/intermediate popstate with dirty=false still finishes rollback to exact source key.
    const settled = sim.traverseBrowserTo(3, false); // lands back on source entry-d via rollback
    expect(settled.suppressPopstate).toBe(true);
    expect(settled.openPrompt).toBe(false);
    expect(settled.closePrompt).toBe(true);
    expect(sim.state).toMatchObject({ phase: 'idle', settledKey: 'entry-d' });
  });

  it('handles repeated Back while prompting: Discard targets the latest traversed entry', () => {
    const sim = harness(stack, 2, true); // source entry-c
    sim.traverseBrowserTo(1); // Back to entry-b -> rollback starts
    sim.completeIssuedTraversal();
    expect(sim.state.phase).toBe('prompting');

    // User presses Back again from source to entry-a while dialog is open.
    const repeated = sim.traverseBrowserTo(0);
    expect(repeated.suppressPopstate).toBe(true);
    expect(repeated.traverseKey).toBe('entry-c');
    expect(repeated.openPrompt).toBe(false); // already open; do not steal focus

    sim.completeIssuedTraversal(); // rollback back to entry-c
    expect(sim.state.phase).toBe('prompting');
    const discard = sim.decision('discard');
    expect(discard.traverseKey).toBe('entry-a');

    const arrival = sim.completeIssuedTraversal();
    expect(arrival.suppressPopstate).toBe(false);
    expect(sim.index).toBe(0);
    expect(sim.state).toMatchObject({ phase: 'idle', settledKey: 'entry-a' });
  });

  it('ignores duplicate source popstates while prompting without closing or re-traversing', () => {
    const sim = harness(stack, 2, true);
    sim.traverseBrowserTo(1);
    sim.completeIssuedTraversal();
    expect(sim.state.phase).toBe('prompting');

    const dup = sim.traverseBrowserTo(2); // popstate landing on source again
    expect(dup.suppressPopstate).toBe(true);
    expect(dup.traverseKey).toBeNull();
    expect(dup.closePrompt).toBe(false);
    expect(sim.state.phase).toBe('prompting');
  });

  it('falls back to settledKey or passes through when source entry key is unknown', () => {
    const settledOnly = reduceHistoryGuard(createHistoryGuardState('entry-c'), {
      type: 'popstate',
      currentKey: 'entry-b',
      currentUrl: 'https://app.test/b',
      previousKey: null,
      dirty: true,
    });
    expect(settledOnly.effect.traverseKey).toBe('entry-c');
    expect(settledOnly.effect.suppressPopstate).toBe(true);

    const sameKey = reduceHistoryGuard(createHistoryGuardState('entry-b'), {
      type: 'popstate',
      currentKey: 'entry-b',
      currentUrl: 'https://app.test/b',
      previousKey: null,
      dirty: true,
    });
    expect(sameKey.effect.suppressPopstate).toBe(false);
    expect(sameKey.effect.traverseKey).toBeNull();
  });

  it('recovers to idle after a failed traversal instead of trapping later popstates', () => {
    const sim = harness(stack, 2, true);
    sim.traverseBrowserTo(1);
    const failed = reduceHistoryGuard(sim.state, {
      type: 'traverse-failed',
      currentKey: 'entry-b',
      aborted: true,
    });
    expect(failed.state.phase).toBe('idle');
    expect(failed.effect.suppressPopstate).toBe(false);

    // Subsequent traversal passes normally instead of being trapped by stale pending state.
    const after = reduceHistoryGuard(failed.state, {
      type: 'popstate',
      currentKey: 'entry-a',
      currentUrl: 'https://app.test/a',
      previousKey: 'entry-b',
      dirty: false,
    });
    expect(after.effect.suppressPopstate).toBe(false);
  });
});

describe('getHistoryNavigation', () => {
  it('returns null when Navigation API or keyed traverseTo is unsupported', () => {
    expect(getHistoryNavigation({} as Window)).toBeNull();
    expect(
      getHistoryNavigation({
        navigation: { currentEntry: { key: 'k' }, traverseTo: 'not-a-fn' },
      } as unknown as Window),
    ).toBeNull();
  });

  it('returns the Navigation object when keyed traverseTo and listeners are supported', () => {
    const fakeNav = {
      currentEntry: { key: 'current' },
      traverseTo: () => ({ committed: Promise.resolve(null), finished: Promise.resolve(null) }),
      addEventListener: () => {},
      removeEventListener: () => {},
    };
    const target = { navigation: fakeNav } as unknown as Window;
    expect(getHistoryNavigation(target)).toBe(fakeNav);
  });
});
