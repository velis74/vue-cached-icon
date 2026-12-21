import { flushPromises, mount, VueWrapper } from '@vue/test-utils';

import { CachedIcon } from './index';

// ion-wallet-outline: strokes in currentColor and a filled path without a fill of its own
const WALLET_OUTLINE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" class="ionicon">' +
  '<rect width="416" height="288" x="48" y="144" rx="48" ry="48" fill="none" stroke="currentColor" ' +
  'stroke-linejoin="round" stroke-width="32px"/>' +
  '<path d="M411.36 144v-30A50 50 0 0 0 352 64.9L88.64 109.85A50 50 0 0 0 48 159v49" fill="none" ' +
  'stroke="currentColor" stroke-linejoin="round" stroke-width="32px"/>' +
  '<path class="filled" d="M368 320a32 32 0 1 1 32-32 32 32 0 0 1-32 32"/></svg>';
const COLOUR = 'rgb(200, 30, 60)';

describe('colours of a rendered SVG', () => {
  const mounted: VueWrapper[] = [];
  afterEach(() => mounted.splice(0).forEach((icon) => icon.unmount()));

  const show = async (name: string) => {
    const host = document.createElement('div');
    host.style.color = COLOUR;
    document.body.append(host);
    const icon = mount(CachedIcon, { props: { name }, attachTo: host });
    mounted.push(icon);
    await flushPromises();
    return icon.element.querySelector('svg')!;
  };

  it('paints the unfilled paths of an outline icon in the text colour', async () => {
    const svg = await show(WALLET_OUTLINE);
    const style = (selector: string) => window.getComputedStyle(svg.querySelector(selector)!);
    expect(style('path.filled').fill).toBe(COLOUR);
    expect(style('rect').fill).toBe('none');
    expect(style('rect').stroke).toBe(COLOUR);
  });

  it('keeps the colours an SVG declares on its shapes', async () => {
    const svg = await show(
      '<svg viewBox="0 0 10 10"><path class="red" fill="#00f" d="M0 0h5v5z"/>' +
        '<path class="none" fill="none" d="M5 5h5"/></svg>',
    );
    expect(window.getComputedStyle(svg.querySelector('.red')!).fill).toBe('rgb(0, 0, 255)');
    expect(window.getComputedStyle(svg.querySelector('.none')!).fill).toBe('none');
  });

  it('keeps a root fill of none', async () => {
    const svg = await show(
      '<svg viewBox="0 0 10 10" fill="none"><path class="p" stroke="currentColor" d="M0 0h5"/></svg>',
    );
    expect(window.getComputedStyle(svg.querySelector('.p')!).fill).toBe('none');
  });
});
