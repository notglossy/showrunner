export type ItemAction = 'screen' | 'up' | 'down' | 'remove';

export function planMoveFocus(
  key: number,
  index: number,
  itemCount: number,
  delta: number,
): { key: number; action: 'up' | 'down' } {
  const nextIndex = index + delta;
  const action =
    nextIndex === 0 ? 'down' : nextIndex === itemCount - 1 ? 'up' : delta < 0 ? 'up' : 'down';
  return { key, action };
}

export function planRemoveFocus(
  items: readonly { key: number }[],
  index: number,
): { key: number; action: 'screen' } | 'add-screen' {
  const neighbor = items[index + 1] ?? items[index - 1];
  return neighbor ? { key: neighbor.key, action: 'screen' } : 'add-screen';
}
