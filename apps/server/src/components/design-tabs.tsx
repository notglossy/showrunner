'use client';

import { usePathname } from 'next/navigation';

import { DraftLink } from './draft-navigation';
import { viewChoiceClass } from './view-selection';

const TABS = [
  { href: '/design', label: 'Theme' },
  { href: '/design/fonts', label: 'Fonts' },
  { href: '/design/instructions', label: 'Instructions' },
];

/** Design section tab bar; the active tab is the exact pathname match. */
export function DesignTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Design" className="flex flex-wrap gap-1 border-b border-divider">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <DraftLink
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-t px-4 py-2 ui-label ${viewChoiceClass(active)}`}
          >
            {tab.label}
          </DraftLink>
        );
      })}
    </nav>
  );
}
