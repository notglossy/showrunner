import type { ComponentProps, ReactNode } from 'react';

type ViewChoiceTone = 'light' | 'dark';

/** Selected, hover and focus styling for navigation links and filter buttons. */
export function viewChoiceClass(selected: boolean, tone: ViewChoiceTone = 'light'): string {
  const state = selected
    ? tone === 'dark'
      ? 'bg-signal/20 text-signal-tint inset-ring-1 inset-ring-signal-tint'
      : 'bg-signal/10 text-signal inset-ring-1 inset-ring-signal'
    : tone === 'dark'
      ? 'text-steel hover:bg-gunmetal hover:text-white'
      : 'text-subtle hover:bg-well hover:text-ink';
  const focus =
    tone === 'dark' ? 'focus-visible:outline-signal-tint' : 'focus-visible:outline-signal';

  return `${state} focus-visible:outline-2 focus-visible:outline-offset-2 ${focus}`;
}

type SegmentedControlProps = Omit<ComponentProps<'fieldset'>, 'children'> & {
  label: string;
  children: ReactNode;
};

/** A native named group for related filter or view buttons. */
export function SegmentedControl({ label, className, children, ...props }: SegmentedControlProps) {
  return (
    <fieldset
      className={`inline-flex min-w-0 flex-wrap items-stretch gap-1 rounded border border-divider bg-well/60 p-1${className ? ` ${className}` : ''}`}
      {...props}
    >
      <legend className="sr-only">{label}</legend>
      {children}
    </fieldset>
  );
}

type SegmentProps = Omit<ComponentProps<'button'>, 'type' | 'aria-pressed'> & {
  selected: boolean;
};

export function Segment({ selected, className, ...props }: SegmentProps) {
  return (
    <button
      {...props}
      type="button"
      aria-pressed={selected}
      className={`inline-flex min-h-9 items-center justify-center rounded px-3 ui-label ${viewChoiceClass(selected)}${className ? ` ${className}` : ''}`}
    />
  );
}
