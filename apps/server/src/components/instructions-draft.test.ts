import { describe, expect, it } from 'vitest';

import { type InstructionsDraft, reduceInstructionsDraft } from './instructions-draft';

const initial: InstructionsDraft = { text: 'old', baseline: 'old', justSaved: false };

describe('reduceInstructionsDraft', () => {
  it('adopts refreshed server text when clean and stays clean', () => {
    const refreshed = reduceInstructionsDraft(initial, {
      type: 'prop',
      serverText: 'server-update',
    });
    expect(refreshed.text).toBe('server-update');
    expect(refreshed.baseline).toBe('server-update');
  });

  it('keeps unsaved text across a server prop refresh when dirty and rebases baseline', () => {
    const edited = reduceInstructionsDraft(initial, { type: 'edit', text: 'draft' });
    const refreshed = reduceInstructionsDraft(edited, {
      type: 'prop',
      serverText: 'server-update',
    });
    expect(refreshed.text).toBe('draft');
    expect(refreshed.baseline).toBe('server-update');
    expect(refreshed.text !== refreshed.baseline).toBe(true);
  });

  it('clears dirty state after save even when the response text equals the old baseline', () => {
    const edited = reduceInstructionsDraft(
      { text: 'changed', baseline: 'same', justSaved: false },
      { type: 'edit', text: 'changed' },
    );
    const saved = reduceInstructionsDraft(edited, { type: 'saved', serverText: 'same' });
    expect(saved.baseline).toBe('same');
    expect(saved.text === saved.baseline).toBe(true);
    expect(saved.justSaved).toBe(true);
  });

  it('clears justSaved on further edits and restores baseline text on discard', () => {
    const saved = reduceInstructionsDraft(initial, { type: 'saved', serverText: 'b' });
    const edited = reduceInstructionsDraft(saved, { type: 'edit', text: 'b2' });
    expect(edited.justSaved).toBe(false);
    const discarded = reduceInstructionsDraft(edited, { type: 'discard' });
    expect(discarded.text).toBe('b');
    expect(discarded.text === discarded.baseline).toBe(true);
  });
});
