import { describe, expect, it } from 'vitest';

import type { KioskSettings } from '@/lib/settings/service';

import { getSettingsOverrideStatus } from './settings-override-status';

const defaults: KioskSettings = {
  weatherLatitude: 34.05,
  weatherLongitude: -118.24,
  weatherUnits: 'imperial',
  weatherLocationName: null,
  timezone: 'America/Los_Angeles',
};

describe('getSettingsOverrideStatus', () => {
  it('marks a saved override even when its value equals the default', () => {
    expect(
      getSettingsOverrideStatus(
        'weatherLatitude',
        { weatherLatitude: defaults.weatherLatitude },
        new Set(),
      ),
    ).toBe('saved-override');
  });

  it('does not mark a field using its default as an override', () => {
    expect(getSettingsOverrideStatus('weatherLatitude', {}, new Set())).toBe('default');
  });

  it('shows a staged reset instead of the override it will remove on save', () => {
    expect(
      getSettingsOverrideStatus(
        'weatherLatitude',
        { weatherLatitude: defaults.weatherLatitude },
        new Set<keyof KioskSettings>(['weatherLatitude']),
      ),
    ).toBe('staged-reset');
  });
});
