import { afterEach, describe, expect, it } from 'vitest';

import { env, resetEnv } from './env';

describe('env', () => {
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
    resetEnv();
  });
  const load = (vars: Record<string, string>) => {
    Object.assign(process.env, vars);
    resetEnv();
    return env();
  };

  it('treats a blank DEVICE_SHARED_SECRET as unset (registration window mode)', () => {
    expect(load({ DEVICE_SHARED_SECRET: '' }).DEVICE_SHARED_SECRET).toBeUndefined();
  });

  it('refuses a missing admin password', () => {
    expect(() => load({ ADMIN_PASSWORD: '' })).toThrow(/ADMIN_PASSWORD/);
  });

  it('refuses the change-me placeholder for either credential and says what to set', () => {
    expect(() => load({ ADMIN_PASSWORD: 'change-me' })).toThrow(
      /ADMIN_PASSWORD is still the "change-me" placeholder/,
    );
    expect(() => load({ DEVICE_SHARED_SECRET: 'change-me' })).toThrow(
      /DEVICE_SHARED_SECRET is still the "change-me" placeholder.*leave it blank/,
    );
  });
});
