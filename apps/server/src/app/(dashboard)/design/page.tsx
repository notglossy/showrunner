import { DesignTheme } from '@/components/design-theme';
import type { ThemePreviewData } from '@/components/theme-preview';
import { requireAdminPage } from '@/lib/auth/session';
import { customFontFaceCss, listCustomFonts } from '@/lib/design/fonts';
import { getTheme } from '@/lib/design/theme';
import { samplePayload } from '@/lib/providers/sample';
import { BUILTIN_SCREENS } from '@/lib/seed/screens';

// Live state on every request; never prerender.
export const dynamic = 'force-dynamic';

export default async function DesignPage() {
  await requireAdminPage('/design');
  const preview: ThemePreviewData = {
    screens: BUILTIN_SCREENS.map(({ id, name, html }) => ({ id, name, html })),
    sampleData: samplePayload(),
    fontCss: customFontFaceCss(listCustomFonts()),
  };
  return <DesignTheme state={getTheme()} preview={preview} />;
}
