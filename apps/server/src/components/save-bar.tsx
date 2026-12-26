import type { ReactNode } from 'react';

export function SaveBar({
  dirty,
  pending,
  saved = false,
  created = false,
  error = null,
  notice = null,
  children,
}: {
  dirty: boolean;
  pending: boolean;
  saved?: boolean;
  created?: boolean;
  error?: string | null;
  notice?: string | null;
  children: ReactNode;
}) {
  const status = pending
    ? 'Saving…'
    : dirty
      ? created
        ? 'Created · Unsaved changes'
        : 'Unsaved changes'
      : created
        ? 'Created'
        : saved
          ? 'Saved'
          : 'No changes';
  const message = error ?? notice;

  return (
    <div className="border-divider bg-ground sticky bottom-0 z-10 flex min-h-[calc(4rem+env(safe-area-inset-bottom,0px))] flex-col justify-center gap-1.5 border-t px-3 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom,0px))] sm:gap-2 sm:px-6 sm:pt-3 sm:pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))]">
      <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:gap-3">
        <span
          role="status"
          aria-live="polite"
          className="text-ink min-w-0 flex-1 text-xs leading-4 font-medium"
        >
          {status}
        </span>
        <div className="shrink-0">{children}</div>
      </div>
      {message && (
        <p
          role={error ? 'alert' : 'status'}
          className={`max-h-32 w-full overflow-y-auto text-xs leading-4 break-words ${
            error ? 'text-danger' : 'text-subtle'
          }`}
        >
          {message}
        </p>
      )}
    </div>
  );
}
