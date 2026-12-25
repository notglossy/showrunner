type HistoryGuardDecision = 'stay' | 'discard';

type HistoryGuardPhase = 'idle' | 'rolling-back' | 'prompting' | 'replaying';

interface HistoryGuardAttempt {
  sourceKey: string;
  destinationKey: string;
  destinationUrl: string;
}

export interface HistoryGuardState {
  phase: HistoryGuardPhase;
  settledKey: string | null;
  attempt: HistoryGuardAttempt | null;
  decision: HistoryGuardDecision | null;
}

type HistoryGuardEvent =
  | {
      type: 'popstate';
      currentKey: string | null;
      currentUrl: string;
      previousKey: string | null;
      dirty: boolean;
    }
  | { type: 'stay' }
  | { type: 'discard' }
  | { type: 'traverse-failed'; currentKey: string | null; aborted: boolean };

/** Effects executed by the provider in response to a history traversal guard transition. */
export interface HistoryGuardEffect {
  /** Stop propagation so Next's bubble popstate listener never restores the traversed-to route. */
  suppressPopstate: boolean;
  openPrompt: boolean;
  closePrompt: boolean;
  /** Exact session history entry key to traverse to with navigation.traverseTo, if any. */
  traverseKey: string | null;
}

interface HistoryGuardTransition {
  state: HistoryGuardState;
  effect: HistoryGuardEffect;
}

interface NavigationHistoryEntryLike {
  readonly key: string;
  readonly url?: string | null;
}

export interface HistoryNavigation {
  readonly currentEntry: NavigationHistoryEntryLike | null;
  traverseTo(key: string): { committed: Promise<unknown>; finished: Promise<unknown> };
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
}

const PASS_THROUGH: HistoryGuardEffect = {
  suppressPopstate: false,
  openPrompt: false,
  closePrompt: false,
  traverseKey: null,
};

function idleState(settledKey: string | null): HistoryGuardState {
  return { phase: 'idle', settledKey, attempt: null, decision: null };
}

function transition(
  state: HistoryGuardState,
  effect: Partial<HistoryGuardEffect> = {},
): HistoryGuardTransition {
  return { state, effect: { ...PASS_THROUGH, ...effect } };
}

function otherKey(candidates: Array<string | null>, currentKey: string | null): string | null {
  for (const key of candidates) {
    if (key && key !== currentKey) return key;
  }
  return null;
}

/**
 * Creates the initial traversal guard state keyed by the current session history entry.
 */
export function createHistoryGuardState(initialKey: string | null): HistoryGuardState {
  return idleState(initialKey);
}

/**
 * Returns the browser Navigation API when it supports keyed traversals, or null to fall back cleanly.
 */
export function getHistoryNavigation(target: Window): HistoryNavigation | null {
  const candidate = (target as Window & { navigation?: unknown }).navigation;
  if (!candidate || typeof candidate !== 'object') return null;
  const nav = candidate as Partial<HistoryNavigation>;
  if (
    typeof nav.traverseTo !== 'function' ||
    typeof nav.addEventListener !== 'function' ||
    typeof nav.removeEventListener !== 'function' ||
    !('currentEntry' in nav)
  ) {
    return null;
  }
  return nav as HistoryNavigation;
}

/**
 * Pure state machine for browser Back/Forward guarding. Toolbar and repeated traversals are not
 * cancelable via NavigateEvent.preventDefault, so non-cancelable popstate events are handled by
 * suppressing Next's restore and traversing back to the exact source entry key. Rolling back happens
 * before Stay/Discard so Stay leaves URL and history stack untouched, while Discard replays directly
 * to the exact destination key and lets Next handle that single popstate.
 */
export function reduceHistoryGuard(
  state: HistoryGuardState,
  event: HistoryGuardEvent,
): HistoryGuardTransition {
  if (event.type === 'stay') {
    if (state.phase === 'prompting' && state.attempt) {
      return transition(idleState(state.attempt.sourceKey), { closePrompt: true });
    }
    if (state.phase === 'rolling-back') {
      return transition({ ...state, decision: 'stay' }, { closePrompt: true });
    }
    return transition(state, { closePrompt: state.phase === 'idle' });
  }

  if (event.type === 'discard') {
    if (state.phase === 'prompting' && state.attempt) {
      if (state.attempt.destinationKey === state.attempt.sourceKey) {
        return transition(idleState(state.attempt.sourceKey), { closePrompt: true });
      }
      return transition(
        { ...state, phase: 'replaying', decision: null },
        { closePrompt: true, traverseKey: state.attempt.destinationKey },
      );
    }
    if (state.phase === 'rolling-back') {
      return transition({ ...state, decision: 'discard' }, { closePrompt: true });
    }
    return transition(state);
  }

  if (event.type === 'traverse-failed') {
    if (state.phase === 'idle') return transition(state);
    return transition(idleState(event.currentKey ?? state.settledKey));
  }

  const currentKey = event.currentKey && event.currentKey.length > 0 ? event.currentKey : null;

  if (state.phase === 'idle') {
    const sourceKey = otherKey([event.previousKey, state.settledKey], currentKey);
    if (!event.dirty || !currentKey || !sourceKey) {
      return transition(idleState(currentKey ?? state.settledKey));
    }
    const attempt: HistoryGuardAttempt = {
      sourceKey,
      destinationKey: currentKey,
      destinationUrl: event.currentUrl,
    };
    return transition(
      { phase: 'rolling-back', settledKey: sourceKey, attempt, decision: null },
      { suppressPopstate: true, openPrompt: true, traverseKey: sourceKey },
    );
  }

  const attempt = state.attempt;
  if (!attempt) {
    return transition(idleState(currentKey ?? state.settledKey));
  }

  if (state.phase === 'replaying') {
    if (currentKey === attempt.destinationKey) {
      return transition(idleState(currentKey));
    }
    return transition(state, { suppressPopstate: true });
  }

  if (currentKey === attempt.sourceKey) {
    if (state.phase === 'prompting') {
      return transition(state, { suppressPopstate: true });
    }
    if (state.decision === 'discard' && attempt.destinationKey !== attempt.sourceKey) {
      return transition(
        { phase: 'replaying', settledKey: attempt.destinationKey, attempt, decision: null },
        {
          suppressPopstate: true,
          traverseKey: attempt.destinationKey,
        },
      );
    }
    if (state.decision === 'stay' || state.decision === 'discard') {
      return transition(idleState(attempt.sourceKey), {
        suppressPopstate: true,
        closePrompt: true,
      });
    }
    return transition(
      { ...state, phase: 'prompting' },
      { suppressPopstate: true, openPrompt: true },
    );
  }

  // Browser is not at the source entry: either rollback has not settled yet or the user traversed again.
  const nextDestination =
    currentKey !== null
      ? { destinationKey: currentKey, destinationUrl: event.currentUrl }
      : {
          destinationKey: attempt.destinationKey,
          destinationUrl: attempt.destinationUrl,
        };

  return transition(
    {
      ...state,
      phase: 'rolling-back',
      attempt: { ...attempt, ...nextDestination },
    },
    {
      suppressPopstate: true,
      openPrompt: false,
      traverseKey: attempt.sourceKey,
    },
  );
}
