import type { KioskSettings, SettingsOverrides } from '@/lib/settings/service';

export type SettingsOverrideStatus = 'default' | 'saved-override' | 'staged-reset';

/** Reads persistence metadata only: an override remains an override even when it equals the default. */
export function getSettingsOverrideStatus(
  key: keyof KioskSettings,
  overrides: SettingsOverrides,
  resetKeys: ReadonlySet<keyof KioskSettings>,
): SettingsOverrideStatus {
  if (resetKeys.has(key)) return 'staged-reset';
  return key in overrides ? 'saved-override' : 'default';
}
