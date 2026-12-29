/**
 * Resolves the screen named by a single `addScreen` search param value, ignoring missing, repeated,
 * or unknown values.
 */
export function requestedScreen<T extends { id: string }>(
  value: string | string[] | undefined,
  screens: readonly T[],
): T | undefined {
  if (typeof value !== 'string') return undefined;
  return screens.find((s) => s.id === value);
}
