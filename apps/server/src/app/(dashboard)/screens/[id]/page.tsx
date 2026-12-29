import { notFound } from 'next/navigation';

import { ScreenEditor } from '@/components/screen-editor';
import { Badge, PageHeader } from '@/components/ui';
import { requireAdminPage } from '@/lib/auth/session';
import { designCss } from '@/lib/design/css';
import { samplePayload } from '@/lib/providers/sample';
import { findScreen, screenUsage } from '@/lib/screens/service';

const sourceMeta = {
  builtin: { label: 'Built-in', tone: 'gray' },
  ai: { label: 'AI', tone: 'blue' },
  user: { label: 'User', tone: 'green' },
} as const;

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function ScreenPage({ params }: PageProps<'/screens/[id]'>) {
  const { id } = await params;
  await requireAdminPage(`/screens/${id}`);
  const screen = findScreen(id);
  if (!screen) notFound();
  return (
    <>
      <PageHeader
        title={
          <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
            <span className="min-w-0 wrap-anywhere">{screen.name}</span>
            <span className="shrink-0">
              <Badge tone={sourceMeta[screen.source].tone}>{sourceMeta[screen.source].label}</Badge>
            </span>
          </span>
        }
      />
      <ScreenEditor
        key={screen.id}
        screen={{
          id: screen.id,
          name: screen.name,
          description: screen.description,
          html: screen.html,
          dataRefreshSeconds: screen.dataRefreshSeconds,
          source: screen.source,
          generationPrompt: screen.generationPrompt,
        }}
        sampleData={samplePayload()}
        designCss={designCss()}
        usage={screenUsage(screen.id)}
      />
    </>
  );
}
