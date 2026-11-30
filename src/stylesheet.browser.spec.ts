import { flushPromises, mount, VueWrapper } from '@vue/test-utils';

const OWN_SIZE = 'cached-icon-own-size';
const SQUARE = '<svg viewBox="0 0 10 10"><path d="M0 0h10v10H0z"/></svg>';
const SIZED = '<svg width="32" height="16" viewBox="0 0 32 16"><path d="M0 0h32v16H0z"/></svg>';
const WIDTH_ONLY = '<svg width="32" viewBox="0 0 32 16"><path d="M0 0h32v16H0z"/></svg>';
const TEXT_SIZE = 20; // px, font size of the text around the icons

const normalise = (selector: string) => selector.replace(/\s+/g, '');
const packageSheet = () => document.head.querySelector<HTMLStyleElement>('style[data-vue-cached-icon]')!;
const packageRules = () => [...packageSheet().sheet!.cssRules];
const size = (element: Element) => {
  const { width, height } = element.getBoundingClientRect();
  return { width, height };
};

describe('CachedIcon package stylesheet', () => {
  let CachedIcon: (typeof import('./index'))['CachedIcon'];
  const mounted: VueWrapper[] = [];
  const cleanup: Element[] = [];

  /** Mounts an icon in a new element of the page with the given inline style and class. */
  const mountIcon = async (name: string, { attrs = {}, style = '', className = '', parent = document.body } = {}) => {
    const host = document.createElement('div');
    host.setAttribute('style', `font-size: ${TEXT_SIZE}px; line-height: 1; ${style}`);
    host.className = className;
    parent.appendChild(host);
    cleanup.push(host);
    const icon = mount(CachedIcon, { props: { name }, attrs, attachTo: host });
    mounted.push(icon);
    await flushPromises();
    return icon;
  };
  const addAppStyle = (css: string) => {
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);
    cleanup.push(style);
  };

  beforeAll(async () => {
    const appStyle = document.createElement('style');
    appStyle.id = 'app-style';
    appStyle.textContent = '.app { color: red; }';
    document.head.appendChild(appStyle);
    ({ CachedIcon } = await import('./index'));
  });
  afterEach(() => {
    mounted.splice(0).forEach((icon) => icon.unmount());
    cleanup.splice(0).forEach((element) => element.remove());
  });

  it('is the first element of head, before the styles already there', () => {
    expect(document.head.firstElementChild).toBe(packageSheet());
    expect(document.head.querySelector('#app-style')).not.toBeNull();
  });

  it('holds only unlayered style rules with class selectors', () => {
    expect(packageRules().every((rule) => rule instanceof CSSStyleRule)).toBe(true);
    expect(packageRules().map((rule) => normalise((rule as CSSStyleRule).selectorText))).toEqual([
      '.cached-icon-wrapper',
      `.cached-icon-wrapper:where(:not(.${OWN_SIZE}))>svg`,
      `.cached-icon-wrapper.${OWN_SIZE}`,
      '.cached-icon-wrapper>img',
    ]);
  });

  it(`passes the "${OWN_SIZE}" class through to the wrapper`, async () => {
    const icon = await mountIcon(SIZED, { attrs: { class: OWN_SIZE } });
    expect(icon.classes()).toEqual(expect.arrayContaining(['cached-icon-wrapper', OWN_SIZE]));
  });

  it('sizes the wrapper at 1em and fills it with every SVG without the class', async () => {
    for (const name of [SQUARE, SIZED]) {
      const icon = await mountIcon(name);
      expect(size(icon.element)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
      expect(size(icon.find('svg').element)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
      expect(window.getComputedStyle(icon.element).fontSize).toBe(`${TEXT_SIZE}px`);
      expect(window.getComputedStyle(icon.element).marginBottom).toBe('0px');
    }
  });

  it(`keeps the SVG's own size with "${OWN_SIZE}" and sizes the wrapper to it`, async () => {
    const icon = await mountIcon(SIZED, { attrs: { class: OWN_SIZE } });
    expect(size(icon.find('svg').element)).toEqual({ width: 32, height: 16 });
    expect(size(icon.element)).toEqual({ width: 32, height: 16 });
  });

  it(`keeps 1em in a dimension the SVG does not declare with "${OWN_SIZE}"`, async () => {
    const icon = await mountIcon(WIDTH_ONLY, { attrs: { class: OWN_SIZE } });
    expect(size(icon.find('svg').element)).toEqual({ width: 32, height: TEXT_SIZE });
  });

  it.each([
    ['24px', 24],
    ['1.5em', 1.5 * TEXT_SIZE],
  ])('renders an icon inside an element that sets --cached-icon-size: %s at that size', async (value, expected) => {
    const icon = await mountIcon(SQUARE, { style: `--cached-icon-size: ${value}` });
    expect(size(icon.element)).toEqual({ width: expected, height: expected });
    expect(size(icon.find('svg').element)).toEqual({ width: expected, height: expected });
  });

  it('resolves an em --cached-icon-size set on an ancestor against the text around each icon', async () => {
    const near = await mountIcon(SQUARE, { style: '--cached-icon-size: 2em; font-size: 10px' });
    const far = await mountIcon(SQUARE, { style: 'font-size: 15px', parent: near.element.parentElement! });
    expect(size(near.element)).toEqual({ width: 20, height: 20 });
    expect(size(far.element)).toEqual({ width: 30, height: 30 });
  });

  it('lowers the icon below the baseline by --cached-icon-descent, in the icon size', async () => {
    const icon = await mountIcon(SQUARE, { style: '--cached-icon-size: 1.5em; --cached-icon-descent: .25em' });
    expect(window.getComputedStyle(icon.element).marginBottom).toBe(`${-0.25 * 1.5 * TEXT_SIZE}px`);
  });

  it('reproduces "font-size: 1.5em; margin-bottom: -.1667em" on the wrapper with the custom properties', async () => {
    addAppStyle('.legacy-look .cached-icon-wrapper { font-size: 1.5em; margin-bottom: -.1667em; }');
    const legacy = await mountIcon(SQUARE, { className: 'legacy-look' });
    const custom = await mountIcon(SQUARE, { style: '--cached-icon-size: 1.5em; --cached-icon-descent: .1667em' });
    const legacyStyle = window.getComputedStyle(legacy.element);
    const customStyle = window.getComputedStyle(custom.element);
    expect(size(custom.element)).toEqual(size(legacy.element));
    expect(customStyle.fontSize).toBe(legacyStyle.fontSize);
    expect(customStyle.marginBottom).toBe(legacyStyle.marginBottom);
    const top = (icon: VueWrapper) =>
      icon.element.getBoundingClientRect().top - icon.element.parentElement!.getBoundingClientRect().top;
    const hostHeight = (icon: VueWrapper) => icon.element.parentElement!.getBoundingClientRect().height;
    expect(top(custom)).toBe(top(legacy));
    expect(hostHeight(custom)).toBe(hostHeight(legacy));
  });

  it.each([
    ['in a layer', (css: string) => `@layer reset { ${css} }`],
    ['outside a layer', (css: string) => css],
  ])('keeps the icon size and descent under element and universal resets %s', async (_, wrap) => {
    addAppStyle(
      wrap(
        '* { margin: 0; font-size: 100%; } ' +
          'span { margin: 0; padding: 0; border: 0; font-size: 100%; vertical-align: baseline; }',
      ),
    );
    const icon = await mountIcon(SQUARE, { style: '--cached-icon-size: 1.5em; --cached-icon-descent: .25em' });
    expect(size(icon.element)).toEqual({ width: 1.5 * TEXT_SIZE, height: 1.5 * TEXT_SIZE });
    expect(window.getComputedStyle(icon.element).fontSize).toBe(`${1.5 * TEXT_SIZE}px`);
    expect(window.getComputedStyle(icon.element).marginBottom).toBe(`${-0.25 * 1.5 * TEXT_SIZE}px`);
  });

  it('lets an app rule for ".cached-icon-wrapper" override the wrapper size', async () => {
    addAppStyle('.cached-icon-wrapper { width: 12px; height: 12px; }');
    const icon = await mountIcon(SQUARE);
    expect(size(icon.element)).toEqual({ width: 12, height: 12 });
    expect(size(icon.find('svg').element)).toEqual({ width: 12, height: 12 });
  });

  it('keeps the wrapper size against an app rule for ".cached-icon-wrapper" in a layer', async () => {
    addAppStyle('@layer app { .toolbar .cached-icon-wrapper { width: 12px; height: 12px; } }');
    const icon = await mountIcon(SQUARE, { className: 'toolbar' });
    expect(size(icon.element)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
  });

  it('lets an unlayered app rule override the size set through --cached-icon-size', async () => {
    addAppStyle('.fixed-icons .cached-icon-wrapper { width: 16px; height: 16px; }');
    const icon = await mountIcon(SQUARE, { className: 'fixed-icons', style: '--cached-icon-size: 40px' });
    expect(size(icon.element)).toEqual({ width: 16, height: 16 });
  });

  it('keeps filling the wrapper when an app CSS reset sizes img and svg elements', async () => {
    addAppStyle('img, svg { display: block; max-width: 100%; height: auto; }');
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width: 10, height: 40 });
    const blob = await new Promise<Blob>((resolve) => canvas.toBlob((png) => resolve(png!), 'image/png'));
    const tallImage = `${URL.createObjectURL(blob)}#tall.png`;
    const svg = await mountIcon(SQUARE);
    const img = await mountIcon(tallImage);
    const imgElement = img.find('img').element as HTMLImageElement;
    await imgElement.decode();
    expect(size(svg.find('svg').element)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
    expect(size(imgElement)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
    expect(size(img.element)).toEqual({ width: TEXT_SIZE, height: TEXT_SIZE });
  });

  it('renders without the custom properties as the 3.2.3 stylesheet does', async () => {
    // the 3.2.3 stylesheet, against which the default rendering is compared
    const reference =
      '.cached-icon-wrapper{display:inline-flex;align-items:center;justify-content:center;width:1em;height:1em}' +
      `.cached-icon-wrapper:where(:not(.${OWN_SIZE}))>svg{width:100%;height:100%}` +
      `.cached-icon-wrapper.${OWN_SIZE}{width:auto;height:auto}` +
      '.cached-icon-wrapper>img{width:100%;height:100%;object-fit:contain}';
    const markup =
      `<p style="font-size: ${TEXT_SIZE}px">a <span class="cached-icon-wrapper">${SQUARE}</span> ` +
      `b <span class="cached-icon-wrapper">${SIZED}</span> ` +
      `c <span class="cached-icon-wrapper ${OWN_SIZE}">${SIZED}</span> ` +
      `d <span class="cached-icon-wrapper ${OWN_SIZE}">${WIDTH_ONLY}</span></p>`;
    const properties = ['display', 'font-size', 'width', 'height', 'margin-bottom', 'vertical-align'];
    const render = async (css: string) => {
      const frame = document.createElement('iframe');
      frame.srcdoc = `<!doctype html><style>${css}</style>${markup}`;
      const loaded = new Promise((resolve) => frame.addEventListener('load', resolve));
      document.body.appendChild(frame);
      cleanup.push(frame);
      await loaded;
      const doc = frame.contentDocument!;
      return [...doc.querySelectorAll('.cached-icon-wrapper, .cached-icon-wrapper > svg')].map((element) => {
        const style = frame.contentWindow!.getComputedStyle(element);
        const { left, top, width, height } = element.getBoundingClientRect();
        return { box: { left, top, width, height }, style: properties.map((name) => style.getPropertyValue(name)) };
      });
    };
    const { DEFAULT_ICON_CSS } = await import('./inject-styles');
    expect(await render(DEFAULT_ICON_CSS)).toEqual(await render(reference));
  });
});
