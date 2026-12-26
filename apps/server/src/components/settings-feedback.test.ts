import { describe, expect, it } from 'vitest';

import { settingsFeedback, type SettingsNotice } from './settings-feedback';

const savedNotice: SettingsNotice = { kind: 'saved', message: 'Settings saved' };

describe('settingsFeedback', () => {
  it('reports a clean successful response as saved with its message', () => {
    expect(settingsFeedback(savedNotice, false, null)).toEqual({
      saved: true,
      notice: 'Settings saved',
    });
  });

  it('suppresses a stale saved response after late edits', () => {
    expect(settingsFeedback(savedNotice, true, null)).toEqual({
      saved: false,
      notice: null,
    });
  });

  it('suppresses saved feedback when an error is present', () => {
    expect(settingsFeedback(savedNotice, false, 'Save failed')).toEqual({
      saved: false,
      notice: null,
    });
  });

  it('preserves informational and draft-reset notices without claiming saved', () => {
    const info: SettingsNotice = { kind: 'info', message: 'No changes to save' };
    const draftReset: SettingsNotice = { kind: 'info', message: 'Draft reset to saved settings' };
    expect(settingsFeedback(info, false, null)).toEqual({
      saved: false,
      notice: 'No changes to save',
    });
    expect(settingsFeedback(draftReset, true, 'Save failed')).toEqual({
      saved: false,
      notice: 'Draft reset to saved settings',
    });
  });

  it('returns no feedback for null', () => {
    expect(settingsFeedback(null, false, null)).toEqual({ saved: false, notice: null });
  });
});
