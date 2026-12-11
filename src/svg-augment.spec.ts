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
});
