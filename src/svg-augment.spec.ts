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
});
