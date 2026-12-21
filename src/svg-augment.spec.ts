import { augment } from './svg-augment';

describe('augment', () => {
  it('removes the id of the root svg element', () => {
    const result = augment('<svg id="mdi-account" viewBox="0 0 24 24"><path id="p" d="M0 0h1v1z"/></svg>');
    expect(result).not.toContain('mdi-account');
    expect(result).toContain('id="p"');
  });

  it('keeps the id of the root svg element when the SVG references it', () => {
    const result = augment('<svg id="root" viewBox="0 0 24 24"><use href="#root"/></svg>');
    expect(result).toMatch(/<svg[^>]*\sid="root"/);
  });

  it.each([
    ['a colour that reads like the id', '<svg id="aabbcc" viewBox="0 0 1 1"><rect fill="#aabbcc"/></svg>'],
    ['the id in text', '<svg id="a" viewBox="0 0 1 1"><text>#a</text></svg>'],
    ['the id in a declaration of a style sheet', '<svg id="a" viewBox="0 0 1 1"><style>.x { fill: #a }</style></svg>'],
    ['a reference to a longer id', '<svg id="a" viewBox="0 0 1 1"><g id="ab"></g><use href="#ab"/></svg>'],
  ])('removes the id of the root svg element when the SVG contains %s', (_, svg) => {
    expect(augment(svg)).not.toMatch(/<svg[^>]*\sid=/);
  });

  it.each([
    ['url()', '<svg id="root" viewBox="0 0 1 1"><rect fill="URL( #root )"/></svg>'],
    ['an id selector', '<svg id="root" viewBox="0 0 1 1"><style>#root rect { fill: red }</style><rect/></svg>'],
    ['an ARIA attribute', '<svg id="root" viewBox="0 0 1 1"><g aria-controls="x root"></g></svg>'],
  ])('keeps the id of the root svg element when the SVG references it through %s', (_, svg) => {
    expect(augment(svg)).toMatch(/<svg[^>]*\sid="root"/);
  });

  const rootFill = (svg: string) => /<svg[^>]*?\sfill="([^"]*)"/.exec(augment(svg))?.[1];

  it('fills the root in currentColor when only strokes use currentColor', () => {
    const svg =
      '<svg viewBox="0 0 10 10"><rect width="8" height="6" fill="none" stroke="currentColor"/>' +
      '<path d="M7 5a1 1 0 1 1 0-2"/></svg>';
    expect(rootFill(svg)).toBe('currentColor');
  });

  it.each([
    ['fill="none"', '<svg viewBox="0 0 10 10" fill="none"><path stroke="currentColor" d="M0 0h5"/></svg>', 'none'],
    ['its own colour', '<svg viewBox="0 0 10 10" fill="#c00"><path d="M0 0h5v5z"/></svg>', '#c00'],
  ])('keeps a root fill of %s', (_, svg, fill) => {
    expect(rootFill(svg)).toBe(fill);
  });

  it('keeps the fill of a root styled with a fill', () => {
    const result = augment('<svg viewBox="0 0 10 10" style="fill: #c00"><path d="M0 0h5v5z"/></svg>');
    expect(result).toMatch(/<svg[^>]*\sstyle="fill: #c00"/);
  });

  it.each([
    ['fill', '<svg viewBox="0 0 10 10" width="5" height="5" aria-label="x fill=1"></svg>', 'currentColor'],
    ['width', '<svg viewBox="0 0 10 10" height="5" aria-label="x width=5"></svg>', '1em'],
    ['height', '<svg viewBox="0 0 10 10" width="5" aria-label="x height=5"></svg>', '1em'],
    ['viewBox', '<svg width="10" height="20" aria-label="x viewBox=1"></svg>', '0 0 10 20'],
  ])('adds %s to a root that names it only in the value of another attribute', (name, svg, value) => {
    const root = new DOMParser().parseFromString(augment(svg), 'text/html').body.firstElementChild!;
    expect(root.getAttribute(name)).toBe(value);
  });

  it.each([
    ['without a value', '<svg viewBox="0 0 10 10" fill width height></svg>'],
    ['with an empty value', '<svg viewBox="0 0 10 10" fill="" width=" " height=""></svg>'],
  ])('gives a root with fill, width and height attributes %s the default fill and size', (_, svg) => {
    const root = new DOMParser().parseFromString(augment(svg), 'text/html').body.firstElementChild!;
    expect([root.getAttribute('fill'), root.getAttribute('width'), root.getAttribute('height')]).toEqual([
      'currentColor',
      '1em',
      '1em',
    ]);
  });

  it('gives a root with an empty viewBox a viewBox from its width and height', () => {
    const root = new DOMParser().parseFromString(augment('<svg viewBox="" width="10" height="20"></svg>'), 'text/html')
      .body.firstElementChild!;
    expect(root.getAttribute('viewBox')).toBe('0 0 10 20');
  });

  it('keeps the colours an SVG declares on its elements', () => {
    const result = augment(
      '<svg viewBox="0 0 10 10"><path fill="#c00" d="M0 0h5v5z"/><path fill="none" d="M5 5h5"/></svg>',
    );
    expect(result).toContain('<path fill="#c00"');
    expect(result).toContain('<path fill="none"');
  });
});
