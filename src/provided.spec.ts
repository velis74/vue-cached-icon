import { flushPromises, mount } from '@vue/test-utils';
import DOMPurify from 'isomorphic-dompurify';
import { vi } from 'vitest'; // the rest are handled by globals: true
import { h, nextTick, ref } from 'vue';

import { globalCache } from './cache';
import CachedIcon from './cached-icon.vue';
import { clearProvidedIcons, provideIcons } from './provided';
import { iconProviders, registerIconProvider } from './providers';

const { get } = vi.hoisted(() => ({ get: vi.fn(async () => ({ data: '<svg class="fetched"></svg>' })) }));
vi.mock('axios', () => ({ default: { get } }));

const PROVIDED = '<svg viewBox="0 0 24 24"><title>Magnify</title><script>alert(1)</script><path d="M1 1"/></svg>';

describe('provideIcons', () => {
  beforeEach(() => {
    get.mockClear();
    globalCache.clear();
    clearProvidedIcons();
  });

  it('renders a provided icon in the first render, without a request and without the ellipsis', async () => {
    provideIcons({ 'mdi-magnify': PROVIDED });
    const icon = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    expect(icon.find('svg path').exists()).toBe(true);
    expect(icon.html()).not.toContain('…');
    expect(icon.emitted('icon-loaded')).toStrictEqual([['mdi-magnify']]);
    await flushPromises();
    expect(get).not.toHaveBeenCalled();
  });

  it("leaves the app's own sanitising of links unchanged after rendering an icon", () => {
    const link = '<p>See <a href="https://example.com/">the docs</a></p>';
    provideIcons({ 'app-link': '<svg><a href="https://example.com/"><rect width="1" height="1"/></a></svg>' });
    const icon = mount(CachedIcon, { props: { name: 'app-link' } });
    expect(icon.find('svg').exists()).toBe(true);
    expect(icon.html()).not.toContain('example.com');
    expect(DOMPurify.sanitize(link)).toBe(link);
  });

  it('sanitises and augments a provided icon like a fetched one', async () => {
    provideIcons({ 'mdi-magnify': PROVIDED });
    const icon = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    await nextTick();
    const svg = icon.find('svg');
    expect(svg.find('title').exists()).toBe(false);
    expect(svg.find('script').exists()).toBe(false);
    expect(svg.attributes('fill')).toBe('currentColor');
    expect(svg.attributes('width')).toBe('1em');
  });

  it('provides any name, also a URL, and fetches the names it does not provide', async () => {
    provideIcons({ '/icons/logo.svg': '<svg class="logo"></svg>' });
    const logo = mount(CachedIcon, { props: { name: '/icons/logo.svg' } });
    const other = mount(CachedIcon, { props: { name: '/icons/other.svg' } });
    await flushPromises();
    expect(logo.find('svg.logo').exists()).toBe(true);
    expect(other.find('svg.fetched').exists()).toBe(true);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/icons/other.svg');
  });

  it('uses the provided SVG instead of one fetched earlier for icons shown later', async () => {
    mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    await flushPromises();
    provideIcons({ 'mdi-magnify': '<svg class="provided"></svg>' });
    const icon = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    await nextTick();
    expect(icon.find('svg.provided').exists()).toBe(true);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('renders a provided icon also when a provider is registered for its prefix', async () => {
    const mdi = iconProviders.mdi;
    registerIconProvider('mdi', (name) => `/own-icons/${name}.svg`);
    try {
      provideIcons({ 'mdi-magnify': '<svg class="provided"></svg>' });
      const provided = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
      const other = mount(CachedIcon, { props: { name: 'mdi-account' } });
      await flushPromises();
      expect(provided.find('svg.provided').exists()).toBe(true);
      expect(other.find('svg.fetched').exists()).toBe(true);
      expect(get).toHaveBeenCalledTimes(1);
      expect(get).toHaveBeenCalledWith('/own-icons/account.svg');
    } finally {
      iconProviders.mdi = mdi;
    }
  });

  it('replaces the SVG of a name provided again', async () => {
    provideIcons({ 'mdi-magnify': '<svg class="first"></svg>' });
    provideIcons({ 'mdi-magnify': '<svg class="second"></svg>' });
    const icon = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    await nextTick();
    expect(icon.find('svg.second').exists()).toBe(true);
  });

  it('switches to a provided icon when the name changes', async () => {
    provideIcons({ 'mdi-magnify': '<svg class="magnify"></svg>' });
    const icon = mount(CachedIcon, { props: { name: '/icons/other.svg' } });
    await flushPromises();
    await icon.setProps({ name: 'mdi-magnify' });
    await nextTick();
    expect(icon.find('svg.magnify').exists()).toBe(true);
  });

  it('switches from a provided icon to one that is not provided and back', async () => {
    provideIcons({ 'mdi-magnify': '<svg class="magnify"></svg>' });
    const icon = mount(CachedIcon, { props: { name: 'mdi-magnify' } });
    await icon.setProps({ name: '/icons/other.svg' });
    expect(icon.find('svg').exists()).toBe(false);
    await flushPromises();
    expect(icon.find('svg.fetched').exists()).toBe(true);
    await icon.setProps({ name: 'mdi-magnify' });
    expect(icon.find('svg.magnify').exists()).toBe(true);
    expect(icon.emitted('icon-loaded')).toStrictEqual([['mdi-magnify'], ['/icons/other.svg'], ['mdi-magnify']]);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('rejects a value that is not SVG markup and provides none of the icons', async () => {
    expect(() => provideIcons({ 'mdi-ok': '<svg class="ok"></svg>', 'mdi-bad': 'not an svg' })).toThrow(TypeError);
    mount(CachedIcon, { props: { name: 'mdi-ok' } });
    await flushPromises();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('renders an icon loaded earlier on mount, without the ellipsis', async () => {
    mount(CachedIcon, { props: { name: '/icons/other.svg' } });
    await flushPromises();
    const icon = mount(CachedIcon, { props: { name: '/icons/other.svg' } });
    await nextTick();
    expect(icon.find('svg.fetched').exists()).toBe(true);
    expect(get).toHaveBeenCalledTimes(1);
  });

  describe('held vnodes rendered again', () => {
    const GRADIENT =
      '<svg viewBox="0 0 1 1"><defs><linearGradient id="g"></linearGradient></defs><rect fill="url(#g)"/></svg>';
    const ids = (root: Element) => [...root.querySelectorAll('[id]')].map((element) => element.id);

    beforeEach(() => provideIcons({ 'app-grad': GRADIENT }));

    it('gives an icon shown again in each of two apps ids of its own', async () => {
      const shown = ref(true);
      const app = () =>
        mount({
          setup() {
            const held = h(CachedIcon, { name: 'app-grad' });
            return () => h('div', shown.value ? [held] : []);
          },
        });
      const [first, second] = [app(), app()];
      shown.value = false;
      await nextTick();
      shown.value = true;
      await nextTick();
      const all = [...ids(first.element), ...ids(second.element)];
      expect(all).toHaveLength(2);
      expect(new Set(all).size).toBe(2);
    });

    it('gives each copy of an icon vnode rendered twice in each of two apps ids of its own', () => {
      const app = () =>
        mount({
          setup() {
            const held = h(CachedIcon, { name: 'app-grad' });
            return () => h('div', [held, held]);
          },
        });
      const all = [app(), app()].flatMap((wrapper) => ids(wrapper.element));
      expect(all).toHaveLength(4);
      expect(new Set(all).size).toBe(4);
    });
  });
});
