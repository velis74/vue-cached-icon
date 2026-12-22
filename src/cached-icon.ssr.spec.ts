import { renderToString } from '@vue/server-renderer';
import { vi } from 'vitest'; // the rest are handled by globals: true
import { createSSRApp, h, nextTick, ref } from 'vue';

import CachedIcon from './cached-icon.vue';
import { clearProvidedIcons, provideIcons } from './provided';

const { get } = vi.hoisted(() => ({ get: vi.fn(async () => ({ data: '<svg class="kladivo"></svg>' })) }));
vi.mock('axios', () => ({ default: { get } }));

const render = (props: Record<string, unknown>) => renderToString(createSSRApp({ render: () => h(CachedIcon, props) }));

describe('CachedIcon server-side rendering', () => {
  beforeEach(() => get.mockClear());

  it.each([
    ['a provider icon', 'ion-warning'],
    ['a URL', '/icons/warning.svg'],
    ['an SVG literal', '<svg class="literal"></svg>'],
    ['a raster image', '/images/photo.png'],
  ])('renders an empty decorative wrapper for %s and neither fetches nor sanitises it', async (_, name) => {
    const span = new DOMParser().parseFromString(await render({ name }), 'text/html').body.firstElementChild!;
    expect(span.tagName).toBe('SPAN');
    expect(span.getAttributeNames().sort()).toEqual(['aria-hidden', 'class']);
    expect(span.className).toBe('cached-icon-wrapper');
    expect(span.getAttribute('aria-hidden')).toBe('true');
    expect(span.childNodes.length).toBe(0);
    expect(get).not.toHaveBeenCalled();
  });

  it.each([
    ['aria-label', 'Warning'],
    ['aria-labelledby', 'caption'],
  ])('renders an empty image wrapper named by %s', async (attr, value) => {
    const html = await render({ name: 'ion-warning', [attr]: value });
    const span = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild!;
    expect(span.outerHTML).toBe(html);
    expect(span.tagName).toBe('SPAN');
    expect(span.className).toBe('cached-icon-wrapper');
    expect(span.getAttribute('role')).toBe('img');
    expect(span.getAttribute(attr)).toBe(value);
    expect(span.hasAttribute('aria-hidden')).toBe(false);
    expect(span.childNodes).toHaveLength(0);
    expect(get).not.toHaveBeenCalled();
  });

  it('passes fallthrough attributes to the empty wrapper', async () => {
    const html = await render({ name: 'ion-warning', class: 'toolbar-icon', id: 'warn', 'data-test': 'icon' });
    const span = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild!;
    expect(span.outerHTML).toBe(html);
    expect(span.tagName).toBe('SPAN');
    expect([...span.classList].sort()).toStrictEqual(['cached-icon-wrapper', 'toolbar-icon']);
    expect(span.getAttribute('aria-hidden')).toBe('true');
    expect(span.getAttribute('id')).toBe('warn');
    expect(span.getAttribute('data-test')).toBe('icon');
    expect(span.childNodes).toHaveLength(0);
    expect(get).not.toHaveBeenCalled();
  });

  it('hydrates the server markup without a mismatch', async () => {
    const props = { name: 'ion-warning', 'aria-label': 'Warning', class: 'toolbar-icon' };
    const container = document.createElement('div');
    container.innerHTML = await render(props);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const app = createSSRApp({ render: () => h(CachedIcon, props) });
      app.mount(container);
      expect([...warn.mock.calls, ...error.mock.calls].flat().join('\n')).not.toMatch(/hydration/i);
      app.unmount();
    } finally {
      warn.mockRestore();
      error.mockRestore();
    }
  });

  describe('of provided icons', () => {
    // a gradient and a clip path, referenced by id, and markup that the sanitiser removes
    const LOGO =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>Logo</title><script>alert(1)</script>' +
      '<defs><linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient>' +
      '<clipPath id="c"><rect width="5" height="10"/></clipPath></defs>' +
      '<rect class="painted" width="10" height="10" fill="url(#g)" clip-path="url(#c)"/></svg>';
    const ICONS = { 'mdi-magnify': '<svg class="provided"><path d="M1 1"/></svg>', 'app-logo': LOGO };
    const page = (names: string[]) => ({
      render: () =>
        h(
          'div',
          names.map((name) => h(CachedIcon, { name })),
        ),
    });
    const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html').body;
    /** ids of `root` that occur more than once */
    const duplicateIds = (root: ParentNode) => {
      const ids = [...root.querySelectorAll('[id]')].map((element) => element.id);
      return ids.filter((id, index) => ids.indexOf(id) !== index);
    };
    /** the element each painted rect's fill and clip path refer to belongs to the rect's own svg */
    const referencesOwnDefinitions = (root: ParentNode) =>
      [...root.querySelectorAll('rect.painted')].every((rect) =>
        ['fill', 'clip-path'].every((attribute) => {
          const id = /^url\(#(.+)\)$/.exec(rect.getAttribute(attribute) ?? '')?.[1];
          return id !== undefined && rect.closest('svg')!.querySelector(`[id="${id}"]`) !== null;
        }),
      );
    /** console warnings and errors that mention hydration while `run` runs */
    const hydrationMessages = async (run: () => unknown) => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const error = vi.spyOn(console, 'error').mockImplementation(() => {});
      try {
        await run();
        return [...warn.mock.calls, ...error.mock.calls].flat().filter((message) => /hydrat/i.test(String(message)));
      } finally {
        warn.mockRestore();
        error.mockRestore();
      }
    };

    beforeEach(() => provideIcons(ICONS));
    afterEach(() => clearProvidedIcons());

    it('renders a provided icon as sanitised SVG and a name that is not provided as an empty wrapper', async () => {
      const body = parse(await renderToString(createSSRApp(page(['mdi-magnify', 'ion-warning', 'app-logo']))));
      const [magnify, warning, logo] = body.querySelectorAll('.cached-icon-wrapper');
      expect(magnify.querySelector(':scope > svg.provided > path')).not.toBeNull();
      expect(magnify.querySelector('svg')!.getAttribute('fill')).toBe('currentColor');
      expect(magnify.querySelector('svg')!.getAttribute('width')).toBe('1em');
      expect(warning.childNodes).toHaveLength(0);
      expect(logo.querySelector('svg')).not.toBeNull();
      expect(logo.querySelector('title, script')).toBeNull();
      expect(get).not.toHaveBeenCalled();
    });

    it('gives each server-rendered copy of an icon its own ids', async () => {
      const body = parse(await renderToString(createSSRApp(page(['app-logo', 'app-logo', 'app-logo']))));
      expect(body.querySelectorAll('svg [id]')).toHaveLength(6);
      expect(duplicateIds(body)).toStrictEqual([]);
      expect(referencesOwnDefinitions(body)).toBe(true);
    });

    it('renders the same markup on every request', async () => {
      const names = ['app-logo', 'mdi-magnify', 'app-logo'];
      const first = await renderToString(createSSRApp(page(names)));
      expect(await renderToString(createSSRApp(page(names)))).toBe(first);
    });

    it('hydrates the server markup without a mismatch and keeps it', async () => {
      const names = ['app-logo', 'ion-loading', 'mdi-magnify', 'app-logo'];
      get.mockImplementationOnce(() => new Promise(() => {})); // the icon that is not provided is still loading
      const html = await renderToString(createSSRApp(page(names)));
      const container = document.createElement('div');
      container.innerHTML = html;
      const svgs = [...container.querySelectorAll('svg')];
      const loaded = vi.fn();
      const app = createSSRApp({
        render: () =>
          h(
            'div',
            names.map((name) => h(CachedIcon, { name, onIconLoaded: loaded })),
          ),
      });

      expect(await hydrationMessages(() => app.mount(container))).toStrictEqual([]);
      // hydration replaces differing v-html content without a warning: markup and elements must stay the server's
      expect(container.innerHTML).toBe(html.replace('wrapper"></span>', 'wrapper">…</span>'));
      expect([...container.querySelectorAll('svg')]).toStrictEqual(svgs); // the server's elements, not replaced
      expect(loaded.mock.calls).toStrictEqual([['app-logo'], ['mdi-magnify'], ['app-logo']]);
      app.unmount();
    });

    it('gives icons rendered after hydration ids of their own', async () => {
      const shown = ref(['app-logo', 'app-logo']);
      const component = {
        render: () =>
          h(
            'div',
            shown.value.map((name) => h(CachedIcon, { name })),
          ),
      };
      const container = document.createElement('div');
      container.innerHTML = await renderToString(createSSRApp(component));
      document.body.append(container);
      const app = createSSRApp(component);
      try {
        app.mount(container);
        shown.value = ['app-logo', 'app-logo', 'app-logo', 'app-logo'];
        await nextTick();
        expect(container.querySelectorAll('svg')).toHaveLength(4);
        expect(duplicateIds(document)).toStrictEqual([]);
        expect(referencesOwnDefinitions(container)).toBe(true);
      } finally {
        app.unmount();
        container.remove();
      }
    });
  });

  it.each([
    ['an empty name', ''],
    ['no name', undefined],
  ])('renders only a comment node for %s', async (_, name) => {
    expect(await render({ name })).toMatch(/^<!--[^>]*-->$/);
    expect(get).not.toHaveBeenCalled();
  });
});
