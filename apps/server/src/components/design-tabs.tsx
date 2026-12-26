'use client';

import { usePathname } from 'next/navigation';

import { DraftLink } from './draft-navigation';

const TABS = [
  { href: '/design', label: 'Theme' },
  { href: '/design/fonts', label: 'Fonts' },
  { href: '/design/instructions', label: 'Instructions' },
];

/** Design section tab bar; the active tab is the exact pathname match. */
export function DesignTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Design" className="flex gap-1 border-b border-divider">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <DraftLink
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-t px-4 py-2 ui-label transition-colors focus-visible:-outline-offset-2 ${
              active
                ? 'bg-ink text-white focus-visible:outline-signal-tint'
                : 'text-subtle hover:bg-well hover:text-ink'
            }`}
          >
            {tab.label}
          </DraftLink>
        );
      })}
    </nav>
  );
}
