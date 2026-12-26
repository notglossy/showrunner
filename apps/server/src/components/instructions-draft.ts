export interface InstructionsDraft {
  text: string;
  baseline: string;
  justSaved: boolean;
}

export type InstructionsDraftEvent =
  | { type: 'edit'; text: string }
  | { type: 'saved'; serverText: string }
  | { type: 'prop'; serverText: string }
  | { type: 'discard' };

/** Tracks draft text against the last saved baseline so saves, refreshes and discards stay consistent. */
export function reduceInstructionsDraft(
  draft: InstructionsDraft,
  event: InstructionsDraftEvent,
): InstructionsDraft {
  switch (event.type) {
    case 'edit':
      return { ...draft, text: event.text, justSaved: false };
    case 'saved':
      // Adopt the server's response immediately so dirty clears before router.refresh lands.
      return { text: event.serverText, baseline: event.serverText, justSaved: true };
    case 'prop':
      // Clean drafts follow the server; only dirty drafts keep their text over a refresh.
      return draft.text === draft.baseline
        ? { ...draft, text: event.serverText, baseline: event.serverText }
        : { ...draft, baseline: event.serverText };
    case 'discard':
      return { ...draft, text: draft.baseline, justSaved: false };
  }
}
