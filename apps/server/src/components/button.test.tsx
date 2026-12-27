import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';

import { Button } from './ui';

it('keeps the native button outside the press target that contains its icon and label', () => {
  const markup = renderToStaticMarkup(
    <Button>
      <svg aria-hidden="true" viewBox="0 0 16 16">
        <path d="m3 8 3 3 7-7" />
      </svg>
      Save changes
    </Button>,
  );

  expect(markup).toMatch(
    /^<button\b(?![^>]*\bdata-press-content)[^>]*><span\b[^>]*\bdata-press-content[^>]*><svg\b[^>]*>.*<\/svg>Save changes<\/span><\/button>$/,
  );
});
