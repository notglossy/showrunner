import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import { SaveBar } from './save-bar';

function liveRegionText(markup: string, role: 'status' | 'alert') {
  const region = new RegExp(`<p[^>]*role="${role}"[^>]*>(.*?)</p>`, 'g');
  return Array.from(markup.matchAll(region), (match) => match[1]);
}

describe('SaveBar feedback', () => {
  it('renders notices in a status region while keeping the alert region mounted', () => {
    const markup = renderToStaticMarkup(
      <SaveBar dirty={false} pending={false} notice="Draft link copied.">
        Save changes
      </SaveBar>,
    );

    expect(liveRegionText(markup, 'status')).toEqual(['No changes', 'Draft link copied.']);
    expect(liveRegionText(markup, 'alert')).toEqual(['']);
  });

  it('retains the draft state and suppresses stale notices when an error is shown', () => {
    const markup = renderToStaticMarkup(
      <SaveBar
        dirty
        pending={false}
        created
        notice="An older informational notice"
        error="The draft could not be saved."
      >
        Save changes
      </SaveBar>,
    );

    expect(liveRegionText(markup, 'status')).toEqual(['Created · Unsaved changes', '']);
    expect(liveRegionText(markup, 'alert')).toEqual(['The draft could not be saved.']);
    expect(markup).not.toContain('An older informational notice');
  });
});
