import Link from 'next/link';
import type { ReactNode } from 'react';

export function RecordLink({
  href,
  children,
  stretched = false,
}: {
  href: string;
  children: ReactNode;
  stretched?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`group inline-flex max-w-full min-w-0 items-center font-medium text-ink ${
        stretched ? 'after:absolute after:inset-0' : ''
      }`}
    >
      <span className="min-w-0 [overflow-wrap:anywhere] underline decoration-subtle decoration-from-font underline-offset-4 group-hover:decoration-ink group-focus-visible:decoration-ink">
        {children}
      </span>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        className="ml-1 size-3.5 shrink-0 text-subtle sm:hidden"
      >
        <path
          d="M7.5 4.5 13 10l-5.5 5.5"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  );
}
