// @vitest-environment node
import { renderToString } from '@vue/server-renderer';
import DOMPurify from 'isomorphic-dompurify';
import { createSSRApp, h } from 'vue';

import CachedIcon from './cached-icon.vue';
import { clearProvidedIcons, provideIcons } from './provided';

const LINK = '<p>See <a href="https://example.com/">the docs</a></p>';

describe('CachedIcon on a server', () => {
  afterEach(() => clearProvidedIcons());

  it("leaves the app's own sanitising of links unchanged after rendering an icon", async () => {
    expect(typeof document).toBe('undefined');
    provideIcons({ 'app-link': '<svg><a href="https://example.com/"><rect width="1" height="1"/></a></svg>' });
    const html = await renderToString(createSSRApp({ render: () => h(CachedIcon, { name: 'app-link' }) }));
    expect(html).toContain('<svg');
    expect(html).not.toContain('example.com');
    expect(DOMPurify.sanitize(LINK)).toBe(LINK);
  });
});
