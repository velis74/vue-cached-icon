import { flushPromises, mount, VueWrapper } from '@vue/test-utils';
import { vi } from 'vitest'; // the rest are handled by globals: true

import { globalCache } from './cache';
import CachedIcon from './cached-icon.vue';
import { clearProvidedIcons, provideIcons } from './provided';

// an MDI icon as jsDelivr serves it: the root carries the icon's name as its id
const ACCOUNT =
  '<svg xmlns="http://www.w3.org/2000/svg" id="mdi-account" viewBox="0 0 24 24">' +
  '<path d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4Z"/></svg>';
const GRADIENT =
  '<svg xmlns="http://www.w3.org/2000/svg" id="logo" viewBox="0 0 10 10">' +
  '<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/><stop offset="1" stop-color="#00f"/>' +
  '</linearGradient><clipPath id="c"><rect width="5" height="10"/></clipPath></defs>' +
  '<rect class="painted" width="10" height="10" fill="url(#g)" clip-path="url(#c)"/></svg>';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('axios', () => ({ default: { get } }));

/** ids that occur more than once in the document */
const duplicateIds = () => {
  const ids = [...document.querySelectorAll('[id]')].map((element) => element.id);
  return ids.filter((id, index) => ids.indexOf(id) !== index);
};

/** the element a `url(#id)` reference in an attribute of `element` points to */
const referenced = (element: Element, attribute: string) => {
  const id = /^url\(['"]?#([^'")]+)['"]?\)$/.exec(element.getAttribute(attribute) ?? '')?.[1];
  return id === undefined ? null : document.getElementById(id);
};

describe('ids of rendered icons', () => {
  const mounted: VueWrapper[] = [];
  const show = (name: string) => {
    const icon = mount(CachedIcon, { props: { name }, attachTo: document.body });
    mounted.push(icon);
    return icon;
  };

  beforeEach(() => {
    get.mockReset();
    get.mockImplementation(async (url: string) => ({ data: url.includes('logo') ? GRADIENT : ACCOUNT }));
    globalCache.clear();
    clearProvidedIcons();
  });
  afterEach(() => mounted.splice(0).forEach((icon) => icon.unmount()));

  it('renders a fetched icon shown several times, also from the cache, without duplicate ids', async () => {
    show('mdi-account');
    show('mdi-account');
    await flushPromises();
    show('mdi-account'); // reuses the cached markup
    await flushPromises();

    expect(document.querySelectorAll('.cached-icon-wrapper > svg')).toHaveLength(3);
    expect(get).toHaveBeenCalledTimes(1);
    expect(document.getElementById('mdi-account')).toBeNull();
    expect(duplicateIds()).toStrictEqual([]);
  });

  it('renders a provided icon shown several times without duplicate ids', async () => {
    provideIcons({ 'mdi-account': ACCOUNT, 'app-logo': GRADIENT });
    show('mdi-account');
    show('mdi-account');
    show('app-logo');
    show('app-logo');
    await flushPromises();

    expect(document.querySelectorAll('.cached-icon-wrapper > svg')).toHaveLength(4);
    expect(get).not.toHaveBeenCalled();
    expect(duplicateIds()).toStrictEqual([]);
  });

  it.each([
    ['a fetched icon', '/icons/logo.svg', false],
    ['a provided icon', '/icons/logo.svg', true],
    ['an SVG literal', GRADIENT, false],
  ])('paints each copy of %s with the gradient and clip path inside that copy', async (_, name, provide) => {
    if (provide) provideIcons({ [name]: GRADIENT });
    const icons = [show(name), show(name)];
    await flushPromises();
    icons.push(show(name));
    await flushPromises();

    expect(duplicateIds()).toStrictEqual([]);
    for (const icon of icons) {
      const svg = icon.element.querySelector('svg')!;
      const painted = svg.querySelector('.painted')!;
      const gradient = referenced(painted, 'fill');
      const clip = referenced(painted, 'clip-path');
      expect(gradient?.localName).toBe('linearGradient');
      expect(svg.contains(gradient)).toBe(true);
      expect(clip?.localName).toBe('clipPath');
      expect(svg.contains(clip)).toBe(true);
      // the browser resolves the paint to the renamed gradient
      expect(window.getComputedStyle(painted).fill).toContain(`#${gradient!.id}`);
    }
  });
});

describe('references inside a rendered icon', () => {
  const mounted: VueWrapper[] = [];
  /** renders the SVG literal `name` and returns its svg element */
  const show = async (name: string) => {
    const icon = mount(CachedIcon, { props: { name }, attachTo: document.body });
    mounted.push(icon);
    await flushPromises();
    return icon.element.querySelector('svg')!;
  };
  afterEach(() => mounted.splice(0).forEach((icon) => icon.unmount()));

  const GRAD = '<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient></defs>';
  /** whether the paint of `element` resolves to an element inside `svg` */
  const paintedFromInside = (svg: SVGElement, element: Element, property: 'fill' | 'stroke') => {
    const id = /#([^'")\s]+)/.exec(window.getComputedStyle(element)[property])?.[1];
    return id !== undefined && svg.querySelector(`[id="${CSS.escape(id)}"]`) !== null;
  };

  it('resolves URL(#id) written in capitals to the gradient inside the icon', async () => {
    const svg = await show(`<svg viewBox="0 0 10 10">${GRAD}<rect fill="URL(#g)" width="10" height="10"/></svg>`);
    expect(paintedFromInside(svg, svg.querySelector('rect')!, 'fill')).toBe(true);
  });

  it('resolves url() references with spaces and quotes in attributes and style attributes', async () => {
    const svg = await show(
      `<svg viewBox="0 0 10 10">${GRAD}<rect fill="url( '#g' )" width="1" height="1"/>` +
        `<rect style="fill: url(  #g  )" width="1" height="1"/><rect stroke='url("#g")' width="1" height="1"/></svg>`,
    );
    const rects = svg.querySelectorAll('rect');
    expect([
      paintedFromInside(svg, rects[0], 'fill'),
      paintedFromInside(svg, rects[1], 'fill'),
      paintedFromInside(svg, rects[2], 'stroke'),
    ]).toStrictEqual([true, true, true]);
  });

  it('keeps the ARIA id attributes pointing at the element inside the icon', async () => {
    const attributes = [
      'aria-actions',
      'aria-activedescendant',
      'aria-controls',
      'aria-describedby',
      'aria-details',
      'aria-errormessage',
      'aria-flowto',
      'aria-labelledby',
      'aria-owns',
    ];
    const svg = await show(
      `<svg viewBox="0 0 1 1"><g id="d"></g><g ${attributes.map((name) => `${name}="d"`).join(' ')}></g></svg>`,
    );
    const [target, referring] = svg.querySelectorAll('g');
    expect(target.id).toMatch(/^d.ci\d+$/);
    expect(attributes.map((name) => referring.getAttribute(name))).toStrictEqual(attributes.map(() => target.id));
  });
});
