import { flushPromises, mount, VueWrapper } from '@vue/test-utils';
import { vi } from 'vitest'; // the rest are handled by globals: true

import { globalCache } from './cache';
import CachedIcon from './cached-icon.vue';
import { clearProvidedIcons, provideIcons } from './provided';
import { augment } from './svg-augment';
import { uniqueIds } from './unique-ids';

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
    return (icon.element as Element).querySelector('svg')!;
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

  it('styles the elements of a single icon through the id selectors of its <style>', async () => {
    const svg = await show(
      '<svg viewBox="0 0 10 10"><style>#p { fill: rgb(1, 2, 3) }</style><rect id="p" width="10" height="10"/></svg>',
    );
    expect(window.getComputedStyle(svg.querySelector('rect')!).fill).toBe('rgb(1, 2, 3)');
  });

  it('starts animations at the begin and end of the animations they refer to by id', async () => {
    const svg = await show(
      '<svg viewBox="0 0 10 10"><rect width="10" height="10">' +
        '<animateTransform id="a" attributeName="transform" type="rotate" from="0" to="90" begin="0s" dur="0.5s"/>' +
        '<animateTransform attributeName="transform" type="rotate" from="0" to="90" begin="a.end" dur="1s"/>' +
        '<animateTransform attributeName="transform" type="rotate" from="0" to="90" begin="a.begin+1s" dur="1s"/>' +
        '</rect></svg>',
    );
    await new Promise((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
    const [, afterEnd, afterBegin] = svg.querySelectorAll<SVGAnimationElement>('animateTransform');
    expect([afterEnd.getStartTime(), afterBegin.getStartTime()]).toStrictEqual([0.5, 1]);
  });

  it('rewrites references to ids that are prefixes of other ids or contain special characters', () => {
    const template = document.createElement('template');
    template.innerHTML = uniqueIds(
      augment(
        '<svg><linearGradient id="a"/><linearGradient id="a-b"/><linearGradient id="a.b*c"/>' +
          '<rect fill="url(#a-b)" stroke="url(#a)"/><rect fill="url(#a.b*c)"/><use href="#a.b*c"/></svg>',
      ),
    );
    const ids = [...template.content.querySelectorAll('linearGradient')].map((element) => element.id);
    const rects = template.content.querySelectorAll('rect');
    expect(rects[0].getAttribute('fill')).toBe(`url(#${ids[1]})`);
    expect(rects[0].getAttribute('stroke')).toBe(`url(#${ids[0]})`);
    expect(rects[1].getAttribute('fill')).toBe(`url(#${ids[2]})`);
    expect(template.content.querySelector('use')!.getAttribute('href')).toBe(`#${ids[2]}`);
  });

  it.each([
    '<svg><g id="x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"></g>' +
      '<use href="#x&quot;&gt;&lt;img src=x onerror=alert(1)&gt;"/></svg>',
    '<svg><style>.a{fill:url(#x)} &lt;/style&gt;&lt;img src=x onerror=alert(2)&gt;</style><g id="x"></g></svg>',
    '<svg><g id="&lt;/style&gt;&lt;img src=x onerror=alert(3)&gt;"></g>' +
      '<style>.a{fill:url(#&lt;/style&gt;&lt;img)}</style></svg>',
    '<svg><g id="x"></g><style>#x{fill:url(#x)}</style>' +
      '<style><![CDATA[</style><img src=x onerror=alert(4)>]]></style></svg>',
    '<svg><g id="--&gt;&lt;img src=x onerror=alert(5)&gt;"></g>' +
      '<g aria-labelledby="--&gt;&lt;img src=x onerror=alert(5)&gt;"></g></svg>',
  ])('renames ids without producing active markup: %s', (svg) => {
    const host = document.createElement('div');
    host.innerHTML = uniqueIds(augment(svg));
    const active = [...host.querySelectorAll('*')].filter(
      (element) =>
        ['img', 'script'].includes(element.localName) ||
        [...element.attributes].some((attribute) => attribute.name.startsWith('on')),
    );
    expect(active.map((element) => element.outerHTML)).toStrictEqual([]);
  });
});
