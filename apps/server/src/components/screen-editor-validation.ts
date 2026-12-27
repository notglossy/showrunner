interface DisclosureDetails {
  open: boolean;
}

interface NumberField {
  validity: { valid: boolean };
  focus: () => void;
  reportValidity: () => void;
}

/** Reveal and report the refresh field's native validation before allowing a save. */
export function validateDataRefreshField(
  details: DisclosureDetails | null,
  field: NumberField,
): boolean {
  if (field.validity.valid) return true;

  if (details) details.open = true;
  field.focus();
  field.reportValidity();
  return false;
}
