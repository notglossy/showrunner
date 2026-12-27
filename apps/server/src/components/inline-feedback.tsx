import type { ReactNode, Ref } from 'react';

export type FeedbackMessage = { tone: 'info' | 'success' | 'error'; text: string };

const feedbackToneClass: Record<FeedbackMessage['tone'], string> = {
  info: 'text-subtle',
  success: 'text-success',
  error: 'text-danger',
};

export function FeedbackText({
  tone,
  children,
  className,
  ref,
}: {
  tone: FeedbackMessage['tone'];
  children?: ReactNode;
  className?: string;
  ref?: Ref<HTMLParagraphElement>;
}) {
  return (
    <p
      ref={ref}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`feedback-fade empty:sr-only ${feedbackToneClass[tone]}${className ? ` ${className}` : ''}`}
    >
      {children}
    </p>
  );
}
