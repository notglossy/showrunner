import { describe, expect, it } from 'vitest';

import { validateDataRefreshField } from './screen-editor-validation';

class NumberFieldDouble {
  readonly events: string[] = [];
  focusedWhileVisible = false;
  reportedWhileVisible = false;

  constructor(
    private readonly details: { open: boolean },
    readonly validity: { valid: boolean },
  ) {}

  focus() {
    this.events.push('focus');
    this.focusedWhileVisible = this.details.open;
  }

  reportValidity() {
    this.events.push('reportValidity');
    this.reportedWhileVisible = this.details.open;
  }
}

describe('validateDataRefreshField', () => {
  it('opens a closed disclosure before focusing and reporting an invalid field, blocking save', () => {
    const details = { open: false };
    const field = new NumberFieldDouble(details, { valid: false });

    expect(validateDataRefreshField(details, field)).toBe(false);
    expect(details.open).toBe(true);
    expect(field.events).toEqual(['focus', 'reportValidity']);
    expect(field.focusedWhileVisible).toBe(true);
    expect(field.reportedWhileVisible).toBe(true);
  });

  it('permits save for a valid field without opening or focusing the disclosure', () => {
    const details = { open: false };
    const field = new NumberFieldDouble(details, { valid: true });

    expect(validateDataRefreshField(details, field)).toBe(true);
    expect(details.open).toBe(false);
    expect(field.events).toEqual([]);
  });
});
