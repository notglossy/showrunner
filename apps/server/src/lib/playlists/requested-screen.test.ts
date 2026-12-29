import { describe, expect, it } from 'vitest';

import { requestedScreen } from './requested-screen';

describe('requestedScreen', () => {
  const screens = [
    { id: 'first-screen', name: 'First' },
    { id: 'weather', name: 'Weather' },
    { id: 'hidden-builtin', name: 'Hidden built-in', hidden: true },
  ];

  it('returns the requested non-first screen', () => {
    expect(requestedScreen('weather', screens)).toEqual(screens[1]);
  });

  it('returns a known hidden built-in among the candidates', () => {
    expect(requestedScreen('hidden-builtin', screens)).toEqual(screens[2]);
  });

  it('returns undefined when the requested screen was deleted from candidates', () => {
    expect(requestedScreen('deleted-screen', screens)).toBeUndefined();
  });

  it('returns undefined without falling back to the first screen when param is missing', () => {
    expect(requestedScreen(undefined, screens)).toBeUndefined();
  });

  it('returns undefined for a repeated param instead of picking a candidate', () => {
    expect(requestedScreen(['weather', 'weather'], screens)).toBeUndefined();
    expect(requestedScreen(['weather', 'first-screen'], screens)).toBeUndefined();
  });
});
