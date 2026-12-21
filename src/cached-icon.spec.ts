import { shallowMount, flushPromises } from '@vue/test-utils';
import { vi } from 'vitest'; // the rest are handled by globals: true

import { globalCache } from './cache';
import CachedIcon from './cached-icon.vue';
import { registerIconProvider } from './providers';

let requestsCount = 0;
const { held } = vi.hoisted(() => ({ held: new Map<string, (response: { data: string }) => void>() }));

vi.mock('axios', () => ({
  default: {
    get: async (url: string) => {
      requestsCount += 1;
      if (url.includes('held')) return new Promise((resolve) => held.set(url, resolve));
      if (url.includes('failure')) throw new Error('bad url');
      if (url.includes('test.svg')) return { data: '<svg class="kladivo"></svg>' };
      if (url.includes('not-really-svg')) return { data: '\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR' };
      return {
        data:
          '<svg xmlns="http://www.w3.org/2000/svg" class="ionicon" ' +
          'viewBox="0 0 512 512"><title>Warning</title><path d="M449.07 399.08L278.64 82.58c-12.08-22.44-44.26-' +
          '22.44-56.35 0L51.87 399.08A32 32 0 0080 446.25h340.89a32 32 0 0028.18-47.17zm-198.6-1.83a20 20 0 1120-20' +
          ' 20 20 0 01-20 20zm21.72-201.15l-5.74 122a16 16 0 01-32 0l-5.74-121.95a21.73 21.73 0 0121.5-22.69h.21' +
          'a21.74 21.74 0 0121.73 22.7z"/></svg>',
      };
    },
  },
}));

describe('CachedIcon', () => {
  let consoleError: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    consoleError.mockRestore();
  });

  it("renders for icon and doesn't render when name is null", async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    await flushPromises();
    expect(icon1.find('.cached-icon-wrapper').exists()).toBe(true);
    await icon1.setProps({ name: undefined });
    expect(icon1.find('.cached-icon-wrapper').exists()).toBe(false);
    expect(icon1.find('svg').exists()).toBe(false);
  });
  it('makes no request when mounted without a name', async () => {
    const rc = requestsCount;
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon);
    await flushPromises();
    expect(icon1.find('.cached-icon-wrapper').exists()).toBe(false);
    expect(requestsCount).toEqual(rc);
  });
  it("emits event when rendered and there's a SVG in the DOM", async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'ion-accessibility-outline' } });
    await flushPromises();
    expect(icon1.emitted('icon-loaded')).toStrictEqual([['ion-accessibility-outline']]);
    expect(icon1.html()).toContain('svg');
  });
  it('loads the mocked SVG, not the actual requested SVG', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    await flushPromises();
    expect(icon1.html()).toContain('340.89'); // mocked svg contains this value
  });
  it('fails loading icon and remains in ellipsis state', async () => {
    globalCache.clear();
    const iconFailed1 = shallowMount(CachedIcon, { propsData: { name: 'failure' } });
    const iconFailed2 = shallowMount(CachedIcon, { propsData: { name: 'failure' } });
    await flushPromises();
    expect(iconFailed1.html()).toContain('…'); // svg remains with ellipsis
    expect(iconFailed2.html()).toContain('…'); // svg remains with ellipsis
    expect(consoleError).toHaveBeenCalledTimes(1); // logged once per request, not once per icon
  });
  it('loads two SVGs, but only makes one request', async () => {
    const rc = requestsCount;
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    const icon2 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    await flushPromises();
    expect(icon1.html()).toContain('340.89'); // mocked svg contains this value
    expect(icon2.html()).toContain('340.89'); // mocked svg contains this value
    expect(requestsCount).toEqual(rc + 1);
  });
  it('loads two SVGs one after the other, loading the other from cache without promises', async () => {
    const rc = requestsCount;
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    await flushPromises();
    expect(icon1.html()).toContain('340.89'); // mocked svg contains this value
    const icon2 = shallowMount(CachedIcon, { propsData: { name: 'accessibility-outline' } });
    await flushPromises();
    expect(icon2.html()).toContain('340.89'); // mocked svg contains this value
    expect(requestsCount).toEqual(rc + 1);
  });
  it('loads svg from literal string', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, {
      propsData: {
        name: `
<svg height="537.6" width="298" xmlns="http://www.w3.org/2000/svg" viewBox="0 -15 298 517.6">
  <defs>
    <symbol id="peco">
      <path d="M114.6 354.7c0 4.3-3.5 7.4-7.4 7.4H59c-3.8 0-7.4-3.1-7.4-7.4v-52.5a10 10 0 0 1 10.1-10.1h42.8
               a10 10 0 0 1 10 10.1v52.5z"/>
      <path d="M102.8 360.1H84.4v71c0 12.6 18.4 12.6 18.4 0v-71zM81.6 360.1H63.2v71c0 12.5 18.4 12.5 18.4 0v-71z"/>
      <path d="M83.3 287.8a13.8 13.8 0 1 0 0-27.6 13.8 13.8 0 0 0 0 27.6z"/>
    </symbol>
    <symbol id="d-puscica">
      <path d="M202.9 21.5c-.2-28.5 41-28.8 41.2 0l-.6 86.5L265.7 81C281 64 308 87.5 291.3 106.5l-53.8 64
               c-8.5 8.5-19.5 8.5-28 0L156 106.2c-16.7-19 10.5-42.7 25.6-25.6l22 27.4-.7-86.5z"/>
    </symbol>
    <symbol id="l-puscica">
      <path d="M53.1 155.6c-.2 28.5 41 28.8 41.3 0L93.8 69 116 96.2c15.3 16.8 42.2-6.6 25.6-25.6l-53.8-64
               c-8.5-8.6-19.6-8.5-28 0L6.2 70.8c-16.6 19 10.6 42.6 25.6 25.6l22-27.5-.7 86.6z"/>
    </symbol>
    <clipPath id="l-puscica-dol">
      <rect x="0" y="0" width="298" height="$y1"/>
    </clipPath>
    <clipPath id="d-puscica-gor">
      <rect x="0" y="$0" width="298" height="$y2"/>
    </clipPath>
  </defs>
  <g opacity=".81">
    <path d="M0 448V230a39.2 39.2 0 0 1 39.8-39.8h218.5A39.5 39.5 0 0 1 298 230v218a38.6 38.6 0 0 1-39.5 39.6H39.8
             A39.5 39.5 0 0 1 0 448z"/>
    <path d="M41.2 231.9h215.6v214.4H41.2V231.9z" fill="#fff"/>
    <use href="#l-puscica" y="$y2" clip-path="url(#l-puscica-dol)"/>
    <use href="#l-puscica" y="-$y1"/>
    <use href="#d-puscica" y="$y1" clip-path="url(#d-puscica-gor)"/>
    <use href="#d-puscica" y="-$y2"/>
    <use href="#peco"/>
    <use href="#peco" x="66"/>
    <use href="#peco" x="132"/>
    <use href="//evil" x="132"/>
    <use xlink:href="//evil" x="132"/>
  </g>
  </svg>
      `
          .replace(/\$y1/g, String(0))
          .replace(/\$y2/g, String(187)),
      },
    });
    await flushPromises();
    expect(icon1.html()).toContain('puscica');
    expect(icon1.html()).not.toContain('evil'); // external references are stripped, internal ones stay
    // the internal reference stays, renamed with the symbol it points to
    const symbolId = icon1.find('symbol').attributes('id');
    expect(symbolId).toMatch(/^peco_ci\d+$/);
    expect(icon1.html()).toContain(`href="#${symbolId}"`);
  });
  it('strips the title and paints an icon without its own colours in currentColor', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'ion-warning' } });
    await flushPromises();
    expect(icon1.html()).not.toContain('Warning');
    expect(icon1.html()).toContain('fill="currentColor"');
  });
  it('removes every title and keeps the drawing elements between them', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, {
      propsData: {
        name:
          '<svg viewBox="0 0 10 10"><title>First</title><path id="p1" d="M0 0h1v1z"/>' +
          '<circle id="c1" cx="5" cy="5" r="1"/><title>Second</title><rect id="r1" width="2" height="2"/></svg>',
      },
    });
    await flushPromises();
    const svg = icon1.find('svg');
    expect(svg.exists()).toBe(true);
    expect(['p1', 'c1', 'r1'].map((id) => svg.find(`[id^="${id}_ci"]`).exists())).toStrictEqual([true, true, true]);
    expect(svg.find('title').exists()).toBe(false);
    expect(icon1.html()).not.toContain('First');
    expect(icon1.html()).not.toContain('Second');
  });
  it('removes a title with attributes and a title spanning lines', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, {
      propsData: {
        name:
          '<svg viewBox="0 0 10 10"><title id="t1" lang="en">Labelled</title><path id="p1" d="M0 0h1v1z"/>' +
          '<title\n  lang="en"\n>Spanning\nlines</title\n><path id="p2" d="M1 1h1v1z"/></svg>',
      },
    });
    await flushPromises();
    const svg = icon1.find('svg');
    expect(svg.exists()).toBe(true);
    expect(svg.find('[id^="p1_ci"]').exists()).toBe(true);
    expect(svg.find('[id^="p2_ci"]').exists()).toBe(true);
    expect(svg.find('title').exists()).toBe(false);
    expect(icon1.html()).not.toMatch(/Labelled|Spanning|lines/);
  });
  it.each([
    [
      'its own colours',
      '<svg viewBox="0 0 10 10"><path id="p1" fill="#c00" d="M0 0h5v5z"/></svg>',
      '#c00',
      'currentColor',
    ],
    [
      'currentColor',
      '<svg viewBox="0 0 10 10"><path id="p1" fill="currentColor" d="M0 0h5v5z"/></svg>',
      'currentColor',
      'currentColor',
    ],
  ])('keeps the colours of an SVG painted with %s', async (_, name, fill, rootFill) => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name } });
    await flushPromises();
    const svg = icon1.find('svg');
    expect(svg.attributes('fill')).toBe(rootFill);
    expect(svg.find('[id^="p1_ci"]').attributes('fill')).toBe(fill);
  });
  it('gives a size to icons that only declare a viewBox, and ships default styling', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'ion-warning' } });
    await flushPromises();
    expect(icon1.html()).toContain('width="1em"');
    expect(icon1.html()).toContain('height="1em"');
    expect(document.head.querySelector('style[data-vue-cached-icon]')?.textContent).toContain('.cached-icon-wrapper');
  });
  it('keeps the width / height attributes an SVG declares, without adding 1em', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, {
      propsData: { name: '<svg width="32" height="32" viewBox="0 0 32 32"><path d="M0 0h32v32H0z"/></svg>' },
    });
    await flushPromises();
    expect(icon1.html()).toContain('width="32"');
    expect(icon1.html()).not.toContain('1em');
  });
  it('gives an SVG with a width and height but no viewBox a viewBox of that size, so it scales', async () => {
    globalCache.clear();
    const sized = shallowMount(CachedIcon, {
      propsData: { name: '<svg width="220px" height="49"><path d="M0 0h220v49H0z"/></svg>' },
    });
    const relative = shallowMount(CachedIcon, {
      propsData: { name: '<svg width="100%" height="49"><path d="M0 0h9v9H0z"/></svg>' },
    });
    const own = shallowMount(CachedIcon, {
      propsData: { name: '<svg width="32" height="32" viewBox="4 4 24 24"><path d="M0 0h9v9H0z"/></svg>' },
    });
    await flushPromises();
    expect(sized.find('svg').attributes('viewBox')).toBe('0 0 220 49');
    expect(relative.find('svg').attributes()).not.toHaveProperty('viewBox');
    expect(own.find('svg').attributes('viewBox')).toBe('4 4 24 24');
  });
  it('loads svg from local server resource', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/test.svg' } });
    await flushPromises();
    expect(icon1.html()).toContain('kladivo');
  });
  it('renders a raster image directly, without fetching or sanitising it', async () => {
    const rc = requestsCount;
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/images/photo.png' } });
    await flushPromises();
    expect(icon1.html()).toContain('<img src="/images/photo.png" alt="">');
    expect(requestsCount).toEqual(rc); // no HTTP request made, the img tag lets the browser handle it
  });
  it('renders a raster URL from a custom provider as an image without a request', async () => {
    const rc = requestsCount;
    globalCache.clear();
    registerIconProvider('img', (name) => `/x/${name}.png`);
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'img-photo' } });
    await flushPromises();
    expect(icon1.find('img').attributes()).toMatchObject({ src: '/x/photo.png', alt: '' });
    expect(icon1.find('svg').exists()).toBe(false);
    expect(requestsCount).toEqual(rc);
  });
  it('hides an icon without an accessible name from assistive technology', async () => {
    globalCache.clear();
    const svg = shallowMount(CachedIcon, { propsData: { name: '/test.svg' } });
    const img = shallowMount(CachedIcon, { propsData: { name: '/images/photo.png' } });
    await flushPromises();
    [svg, img].forEach((icon) => {
      expect(icon.attributes('aria-hidden')).toBe('true');
      expect(icon.attributes('role')).toBeUndefined();
    });
    expect(img.find('img').attributes('alt')).toBe('');
  });
  it('makes an icon named by aria-label or aria-labelledby an image', async () => {
    globalCache.clear();
    const labelled = shallowMount(CachedIcon, { propsData: { name: '/test.svg' }, attrs: { 'aria-label': 'Warning' } });
    const byId = shallowMount(CachedIcon, {
      propsData: { name: '/images/photo.png' },
      attrs: { 'aria-labelledby': 'caption' },
    });
    await flushPromises();
    expect(labelled.attributes()).toMatchObject({ role: 'img', 'aria-label': 'Warning' });
    expect(byId.attributes()).toMatchObject({ role: 'img', 'aria-labelledby': 'caption' });
    [labelled, byId].forEach((icon) => expect(icon.attributes('aria-hidden')).toBeUndefined());
  });
  it('recognises raster extensions regardless of query string and case', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/images/photo.JPEG?v=2' } });
    await flushPromises();
    expect(icon1.html()).toContain('<img src="/images/photo.JPEG?v=2" alt="">');
  });
  it('rejects a response that is not a valid SVG instead of sanitising it blindly', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/images/not-really-svg' } });
    await flushPromises();
    expect(icon1.html()).toContain('…'); // stays in loading state, same as any other failure
    expect(icon1.html()).not.toContain('img');
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
  it('rejects a response that is not a valid SVG for concurrent and later loads of the same icon', async () => {
    const rc = requestsCount;
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/images/not-really-svg' } });
    const icon2 = shallowMount(CachedIcon, { propsData: { name: '/images/not-really-svg' } });
    await flushPromises();
    const icon3 = shallowMount(CachedIcon, { propsData: { name: '/images/not-really-svg' } });
    await flushPromises();
    for (const icon of [icon1, icon2, icon3]) {
      expect(icon.html()).toContain('…');
      expect(icon.html()).not.toContain('PNG');
    }
    expect(requestsCount).toEqual(rc + 1);
    expect(consoleError).toHaveBeenCalledTimes(1);
  });
  it('keeps its root element, and the focus on it, while the icon loads and when the name changes', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, {
      propsData: { name: '/held-focus.svg' },
      attrs: { tabindex: '0' },
      attachTo: document.body,
    });
    const root = icon1.element as HTMLElement;
    root.focus();
    expect(document.activeElement).toBe(root);
    held.get('/held-focus.svg')!({ data: '<svg class="focused"></svg>' });
    await flushPromises();
    expect(icon1.html()).toContain('focused');
    await icon1.setProps({ name: '/images/photo.png' });
    await flushPromises();
    expect(icon1.find('img').exists()).toBe(true);
    expect(icon1.element).toBe(root);
    expect(document.activeElement).toBe(root);
    icon1.unmount();
  });
  it('escapes a raster URL in the image source', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/x" onerror="alert(1).png' } });
    await flushPromises();
    expect(icon1.find('img').attributes()).toStrictEqual({ src: '/x" onerror="alert(1).png', alt: '' });
  });
  it('replaces the rendered icon when the name changes', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/images/photo.png' } });
    await flushPromises();
    expect(icon1.find('img').exists()).toBe(true);
    await icon1.setProps({ name: '/test.svg' });
    await flushPromises();
    expect(icon1.find('img').exists()).toBe(false);
    expect(icon1.html()).toContain('kladivo');
    expect(icon1.emitted('icon-loaded')).toStrictEqual([['/images/photo.png'], ['/test.svg']]);
  });
  it('keeps the new icon when the previous icon finishes loading after the name changed', async () => {
    globalCache.clear();
    const loadedB = shallowMount(CachedIcon, { propsData: { name: '/test.svg' } });
    await flushPromises();
    expect(loadedB.html()).toContain('kladivo');
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/held-a.svg' } });
    await flushPromises();
    expect(held.has('/held-a.svg')).toBe(true);
    await icon1.setProps({ name: '/test.svg' });
    await flushPromises();
    expect(icon1.html()).toContain('kladivo');
    held.get('/held-a.svg')!({ data: '<svg class="icon-a"></svg>' });
    await flushPromises();
    expect(icon1.html()).toContain('kladivo');
    expect(icon1.html()).not.toContain('icon-a');
    expect(icon1.emitted('icon-loaded')).toStrictEqual([['/test.svg']]);

    const rc = requestsCount;
    const laterA = shallowMount(CachedIcon, { propsData: { name: '/held-a.svg' } });
    const laterB = shallowMount(CachedIcon, { propsData: { name: '/test.svg' } });
    await flushPromises();
    expect(laterA.html()).toContain('icon-a');
    expect(laterA.html()).not.toContain('kladivo');
    expect(laterB.html()).toContain('kladivo');
    expect(laterB.html()).not.toContain('icon-a');
    expect(requestsCount).toEqual(rc);
  });
  it('emits icon-loaded once when the name changes away and back while the icon is loading', async () => {
    globalCache.clear();
    const icon1 = shallowMount(CachedIcon, { propsData: { name: '/held-c.svg' } });
    await flushPromises();
    await icon1.setProps({ name: '/test.svg' });
    await flushPromises();
    await icon1.setProps({ name: '/held-c.svg' });
    await flushPromises();
    held.get('/held-c.svg')!({ data: '<svg class="icon-c"></svg>' });
    await flushPromises();
    expect(icon1.html()).toContain('icon-c');
    expect(icon1.emitted('icon-loaded')).toStrictEqual([['/test.svg'], ['/held-c.svg']]);
  });
  it('fetches icons from a registered custom provider', async () => {
    globalCache.clear();
    registerIconProvider('my', (name) => `/my-icons/${name}/test.svg`);
    const icon1 = shallowMount(CachedIcon, { propsData: { name: 'my-hammer' } });
    await flushPromises();
    expect(icon1.html()).toContain('kladivo');
  });
});
