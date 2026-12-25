import { describe, expect, it } from 'vitest';

import {
  buildSettingsPatch,
  createSettingsDraft,
  editSettingsDraft,
  resetSettingsField,
  toSettingsForm,
} from './form';
import type { KioskSettings } from './service';

const defaults: KioskSettings = {
  weatherLatitude: 34.05,
  weatherLongitude: -118.24,
  weatherUnits: 'imperial',
  weatherLocationName: null,
  timezone: 'America/Los_Angeles',
};

describe('settings draft and patch model', () => {
  it('serializes an explicit reset as null when override equals default', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherUnits: 'imperial',
      weatherLongitude: -118.3,
      timezone: 'UTC',
    };
    let draft = createSettingsDraft(saved);
    draft = editSettingsDraft(draft, {
      weatherLocationName: '  Pasadena  ',
      weatherLatitude: '34.2',
    });
    draft = resetSettingsField(draft, defaults, 'weatherUnits');

    const body = buildSettingsPatch(draft, saved, defaults);

    expect(body).toEqual({
      weatherUnits: null,
      weatherLocationName: 'Pasadena',
      weatherLatitude: 34.2,
    });
    expect(body).not.toHaveProperty('weatherLongitude');
    expect(body).not.toHaveProperty('timezone');
    expect(body).not.toHaveProperty('kioskExitPin');
    expect(body).not.toHaveProperty('hideBuiltinScreens');
  });

  it('changes only the reset field in the draft, leaving other unsaved edits intact', () => {
    const saved: KioskSettings = { ...defaults, weatherLocationName: 'Los Angeles' };
    let draft = createSettingsDraft(saved);
    draft = editSettingsDraft(draft, { timezone: 'Europe/London', weatherLatitude: '40' });
    draft = resetSettingsField(draft, defaults, 'weatherLocationName');

    expect(draft.form).toEqual({
      ...toSettingsForm(saved),
      timezone: 'Europe/London',
      weatherLatitude: '40',
      weatherLocationName: '',
    });
    expect(draft.resetKeys).toEqual(new Set(['weatherLocationName']));
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({
      weatherLocationName: null,
      weatherLatitude: 40,
      timezone: 'Europe/London',
    });
  });

  it('lets manual edits after a reset override the reset intent naturally', () => {
    const saved: KioskSettings = { ...defaults, timezone: 'UTC' };
    let draft = createSettingsDraft(saved);
    draft = resetSettingsField(draft, defaults, 'timezone');
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({ timezone: null });

    draft = editSettingsDraft(draft, { timezone: 'Asia/Tokyo' });
    expect(draft.resetKeys.size).toBe(0);
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({ timezone: 'Asia/Tokyo' });

    // Re-editing back to the saved value drops the staged reset instead of sending a stale null.
    draft = resetSettingsField(draft, defaults, 'timezone');
    draft = editSettingsDraft(draft, { timezone: 'UTC' });
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({});

    // Typing the default manually still clears the override once it differs from the saved value.
    draft = editSettingsDraft(draft, { timezone: 'America/Los_Angeles' });
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({ timezone: null });
  });

  it('clears staged resets only for fields overwritten by a geocode pick', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherLatitude: 34.05,
      weatherLongitude: -118.24,
      timezone: 'UTC',
    };
    let draft = createSettingsDraft(saved);
    draft = resetSettingsField(draft, defaults, 'weatherLatitude');
    draft = resetSettingsField(draft, defaults, 'timezone');
    draft = editSettingsDraft(draft, {
      weatherLatitude: '37.7749',
      weatherLongitude: '-122.4194',
      weatherLocationName: 'San Francisco',
    });

    expect(draft.resetKeys).toEqual(new Set(['timezone']));
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({
      weatherLatitude: 37.7749,
      weatherLongitude: -122.4194,
      weatherLocationName: 'San Francisco',
      timezone: null,
    });
  });

  it('keeps staged resets across a failed-save retry and clears them on rebase after save', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherUnits: 'imperial',
      weatherLongitude: -118.3,
      timezone: 'UTC',
    };
    let draft = createSettingsDraft(saved);
    draft = resetSettingsField(draft, defaults, 'weatherUnits');
    draft = editSettingsDraft(draft, { timezone: 'Europe/London' });

    const firstAttempt = buildSettingsPatch(draft, saved, defaults);
    const retryAfterFailure = buildSettingsPatch(draft, saved, defaults);
    expect(firstAttempt).toEqual({ weatherUnits: null, timezone: 'Europe/London' });
    expect(retryAfterFailure).toEqual(firstAttempt);
    expect(draft.resetKeys).toEqual(new Set(['weatherUnits']));

    // Server response after applying the patch: weatherUnits override removed, weatherLongitude kept.
    const nextEffective: KioskSettings = { ...saved, timezone: 'Europe/London' };
    const rebased = createSettingsDraft(nextEffective);
    expect(buildSettingsPatch(rebased, nextEffective, defaults)).toEqual({});
  });

  it('omits unchanged preexisting overrides and clears overrides edited back to defaults', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherLongitude: -118.3,
      weatherLocationName: 'Los Angeles',
    };
    let draft = createSettingsDraft(saved);
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({});

    draft = editSettingsDraft(draft, { weatherLocationName: '   ', weatherLongitude: '-118.24' });
    expect(buildSettingsPatch(draft, saved, defaults)).toEqual({
      weatherLocationName: null,
      weatherLongitude: null,
    });
  });
});
