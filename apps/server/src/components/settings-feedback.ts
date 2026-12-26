export type SettingsNotice = { kind: 'saved' | 'info'; message: string };

export function settingsFeedback(
  notice: SettingsNotice | null,
  dirty: boolean,
  error: string | null,
): { saved: boolean; notice: string | null } {
  if (!notice) return { saved: false, notice: null };
  if (notice.kind === 'info') return { saved: false, notice: notice.message };
  const clean = !dirty && !error;
  return { saved: clean, notice: clean ? notice.message : null };
}
