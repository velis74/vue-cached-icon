import { commands } from '@vitest/browser/context';
import { flushPromises, mount, VueWrapper } from '@vue/test-utils';
import { vi } from 'vitest'; // the rest are handled by globals: true

declare module '@vitest/browser/context' {
  interface BrowserCommands {
    blockNetwork: () => Promise<void>;
    blockedRequests: () => Promise<string[]>;
  }
}

const MAGNIFY = '<svg viewBox="0 0 24 24"><path id="magnify" d="M9.5 3A6.5 6.5 0 0 1 16 9.5"/></svg>';

describe('provided icons without network', () => {
  let index: typeof import('./index');
  const mounted: VueWrapper[] = [];

  beforeAll(async () => {
    await commands.blockNetwork();
    index = await import('./index');
  });
  afterEach(() => mounted.splice(0).forEach((icon) => icon.unmount()));

  it('renders a provided icon and requests only the icon that is not provided', async () => {
    index.provideIcons({ 'mdi-magnify': MAGNIFY });
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const provided = mount(index.CachedIcon, { props: { name: 'mdi-magnify' }, attachTo: document.body });
      const other = mount(index.CachedIcon, { props: { name: 'mdi-account' }, attachTo: document.body });
      mounted.push(provided, other);
      await vi.waitFor(async () => expect(await commands.blockedRequests()).toHaveLength(1));
      await flushPromises();

      const path = provided.element.querySelector('svg path[id^="magnify-ci"]');
      expect(path).not.toBeNull();
      const { width, height } = provided.element.querySelector('svg')!.getBoundingClientRect();
      expect(width).toBeGreaterThan(0);
      expect(height).toBeGreaterThan(0);
      expect(other.element.querySelector('svg')).toBeNull();
      expect(other.text()).toBe('…');
      expect(await commands.blockedRequests()).toStrictEqual([
        'https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/account.svg',
      ]);
    } finally {
      error.mockRestore();
    }
  });
});
