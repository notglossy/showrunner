import { describe, expect, it } from 'vitest';

import {
  buildSettingsPatch,
  createSettingsDraft,
  editSettingsDraft,
  isValidTimeZone,
  rebaseSettingsDraft,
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
  it('accepts IANA timezones and aliases outside the canonical datalist suggestions', () => {
    // Legacy aliases are accepted by Intl but omitted from supportedValuesOf suggestions.
    expect(isValidTimeZone('US/Pacific')).toBe(true);
    expect(isValidTimeZone('UTC')).toBe(true);
    expect(isValidTimeZone('america/los_angeles')).toBe(true);
  });

  it('rejects empty and unknown timezones without rejecting unrelated draft edits', () => {
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone('   ')).toBe(false);
    expect(isValidTimeZone('Mars/Olympus_Mons')).toBe(false);
    expect(isValidTimeZone('Not/A_Zone')).toBe(false);

    let draft = createSettingsDraft(defaults);
    draft = editSettingsDraft(draft, {
      timezone: '',
      weatherLocationName: 'Pasadena',
    });
    expect(draft.form.timezone).toBe('');
    expect(buildSettingsPatch(draft, defaults, defaults)).toMatchObject({
      timezone: '',
      weatherLocationName: 'Pasadena',
    });
  });

  it('replaces an invalid timezone draft with a valid default when its reset is staged', () => {
    let draft = createSettingsDraft(defaults);
    draft = editSettingsDraft(draft, { timezone: 'Invalid/Zone' });
    draft = resetSettingsField(draft, defaults, 'timezone');
    expect(isValidTimeZone(draft.form.timezone)).toBe(true);
    expect(buildSettingsPatch(draft, { ...defaults, timezone: 'UTC' }, defaults)).toEqual({
      timezone: null,
    });
  });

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

  it('adopts response values for untouched fields and clears acknowledged resets', () => {
    const saved: KioskSettings = {
      ...defaults,
      timezone: 'UTC',
      weatherLocationName: 'Los Angeles',
    };
    let submitted = createSettingsDraft(saved);
    submitted = editSettingsDraft(submitted, { weatherLocationName: 'Pasadena' });
    submitted = resetSettingsField(submitted, defaults, 'timezone');
    expect(buildSettingsPatch(submitted, saved, defaults)).toEqual({
      weatherLocationName: 'Pasadena',
      timezone: null,
    });

    // Nobody typed while the PATCH was in flight; server applied the value and cleared the reset.
    const nextEffective: KioskSettings = {
      ...saved,
      weatherLocationName: 'Pasadena',
      timezone: defaults.timezone,
    };
    const rebased = rebaseSettingsDraft(submitted, submitted, nextEffective);

    expect(rebased.form).toEqual(toSettingsForm(nextEffective));
    expect(rebased.resetKeys.size).toBe(0);
    expect(buildSettingsPatch(rebased, nextEffective, defaults)).toEqual({});
  });

  it('keeps post-submit text edits on submitted and other fields dirty for another save', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherLocationName: 'Los Angeles',
      timezone: 'UTC',
    };
    let submitted = createSettingsDraft(saved);
    submitted = editSettingsDraft(submitted, { weatherLocationName: 'Pasadena' });

    let current = submitted;
    // Further edit to the field being saved, plus an edit to a field not in the PATCH body.
    current = editSettingsDraft(current, { weatherLocationName: 'Pasadena Old Town' });
    current = editSettingsDraft(current, { timezone: 'Asia/Tokyo' });

    const nextEffective: KioskSettings = { ...saved, weatherLocationName: 'Pasadena' };
    const rebased = rebaseSettingsDraft(current, submitted, nextEffective);

    expect(rebased.form.weatherLocationName).toBe('Pasadena Old Town');
    expect(rebased.form.timezone).toBe('Asia/Tokyo');
    expect(rebased.form.weatherLatitude).toBe(toSettingsForm(nextEffective).weatherLatitude);
    expect(buildSettingsPatch(rebased, nextEffective, defaults)).toEqual({
      weatherLocationName: 'Pasadena Old Town',
      timezone: 'Asia/Tokyo',
    });
  });

  it('keeps late reset intents and drops only submitted resets cancelled after submit', () => {
    const saved: KioskSettings = {
      ...defaults,
      weatherUnits: 'metric',
      timezone: 'UTC',
      weatherLocationName: 'Los Angeles',
    };
    let submitted = createSettingsDraft(saved);
    submitted = resetSettingsField(submitted, defaults, 'weatherUnits');
    submitted = editSettingsDraft(submitted, { timezone: 'Europe/London' });
    expect(buildSettingsPatch(submitted, saved, defaults)).toEqual({
      weatherUnits: null,
      timezone: 'Europe/London',
    });

    let current = submitted;
    // Cancel the submitted weatherUnits reset by picking units manually after submit started.
    current = editSettingsDraft(current, { weatherUnits: 'metric' });
    // Stage a new reset on timezone (submitted as a value) and on weatherLocationName (untouched).
    current = resetSettingsField(current, defaults, 'timezone');
    current = resetSettingsField(current, defaults, 'weatherLocationName');

    const nextEffective: KioskSettings = {
      ...saved,
      weatherUnits: defaults.weatherUnits,
      timezone: 'Europe/London',
    };
    const rebased = rebaseSettingsDraft(current, submitted, nextEffective);

    expect(rebased.resetKeys).toEqual(new Set(['timezone', 'weatherLocationName']));
    expect(buildSettingsPatch(rebased, nextEffective, defaults)).toEqual({
      weatherUnits: 'metric',
      timezone: null,
      weatherLocationName: null,
    });
  });

  it('adopts normalized and unrelated server values without making them dirty again', () => {
    const saved: KioskSettings = {
      ...defaults,
      timezone: 'UTC',
      weatherLongitude: -118.3,
    };
    let submitted = createSettingsDraft(saved);
    submitted = editSettingsDraft(submitted, {
      weatherLocationName: '  Pasadena  ',
      weatherLatitude: '34.2000',
    });
    submitted = resetSettingsField(submitted, defaults, 'timezone');

    // Server trims/normalizes what it saved and weatherUnits changed concurrently on the server.
    const nextEffective: KioskSettings = {
      ...saved,
      weatherLocationName: 'Pasadena',
      weatherLatitude: 34.2,
      timezone: defaults.timezone,
      weatherUnits: 'metric',
    };
    const rebased = rebaseSettingsDraft(submitted, submitted, nextEffective);

    expect(rebased.form).toEqual(toSettingsForm(nextEffective));
    expect(rebased.form.weatherUnits).toBe('metric');
    expect(rebased.resetKeys.size).toBe(0);
    expect(buildSettingsPatch(rebased, nextEffective, defaults)).toEqual({});
  });
});
