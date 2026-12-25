import type { UpdateSettingsRequest } from '@/lib/api/types';

import type { KioskSettings } from './service';

/** String-based values shown in the settings inputs. */
export type SettingsFormValues = {
  weatherLatitude: string;
  weatherLongitude: string;
  weatherUnits: KioskSettings['weatherUnits'];
  weatherLocationName: string;
  timezone: string;
};

/** Draft values plus fields explicitly marked to reset to their environment default on save. */
export interface SettingsDraft {
  form: SettingsFormValues;
  resetKeys: ReadonlySet<keyof KioskSettings>;
}

/** Converts effective settings into the string-based draft values shown by the form. */
export function toSettingsForm(s: KioskSettings): SettingsFormValues {
  return {
    weatherLatitude: String(s.weatherLatitude),
    weatherLongitude: String(s.weatherLongitude),
    weatherUnits: s.weatherUnits,
    weatherLocationName: s.weatherLocationName ?? '',
    timezone: s.timezone,
  };
}

/** Creates a clean draft from the last saved effective settings, with no staged resets. */
export function createSettingsDraft(saved: KioskSettings): SettingsDraft {
  return { form: toSettingsForm(saved), resetKeys: new Set() };
}

/** Applies manual field edits, cancelling staged reset intent for each edited field. */
export function editSettingsDraft(
  draft: SettingsDraft,
  patch: Partial<SettingsFormValues>,
): SettingsDraft {
  const resetKeys = new Set(draft.resetKeys);
  for (const key of Object.keys(patch) as (keyof KioskSettings)[]) {
    resetKeys.delete(key);
  }
  return { form: { ...draft.form, ...patch }, resetKeys };
}

/** Stages one field's reset to its environment default without touching other draft edits. */
export function resetSettingsField(
  draft: SettingsDraft,
  defaults: KioskSettings,
  key: keyof KioskSettings,
): SettingsDraft {
  const resetKeys = new Set(draft.resetKeys);
  resetKeys.add(key);
  return {
    form: { ...draft.form, [key]: toSettingsForm(defaults)[key] },
    resetKeys,
  };
}

/**
 * Serializes only staged resets and values that differ from the last saved effective settings.
 * Resets and values equal to a default are sent as null so the override follows the environment.
 */
export function buildSettingsPatch(
  draft: SettingsDraft,
  saved: KioskSettings,
  defaults: KioskSettings,
): UpdateSettingsRequest {
  const values: KioskSettings = {
    weatherLatitude: Number(draft.form.weatherLatitude),
    weatherLongitude: Number(draft.form.weatherLongitude),
    weatherUnits: draft.form.weatherUnits,
    weatherLocationName: draft.form.weatherLocationName.trim() || null,
    timezone: draft.form.timezone,
  };
  const entries: [keyof KioskSettings, string | number | null][] = [];
  for (const key of Object.keys(values) as (keyof KioskSettings)[]) {
    if (draft.resetKeys.has(key)) {
      entries.push([key, null]);
      continue;
    }
    if (values[key] === saved[key]) continue;
    entries.push([key, values[key] === defaults[key] ? null : values[key]]);
  }
  return Object.fromEntries(entries) as UpdateSettingsRequest;
}
