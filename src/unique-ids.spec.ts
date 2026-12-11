import { uniqueIds } from './unique-ids';

describe('uniqueIds', () => {
  const svgOf = (markup: string) => {
    const template = document.createElement('template');
    template.innerHTML = markup;
    return template.content.querySelector('svg')!;
  };

  it('returns markup without ids as it is', () => {
    const markup = '<svg viewBox="0 0 1 1"><path d="M0 0h1v1z"></path></svg>';
    expect(uniqueIds(markup)).toBe(markup);
  });

  it('renames the ids differently on every call and rewrites the references to them', () => {
    const markup =
      '<svg xmlns:xlink="http://www.w3.org/1999/xlink"><style>.a { fill: url("#g"); }</style>' +
      '<defs><linearGradient id="g"></linearGradient><symbol id="s"></symbol><title id="t">x</title></defs>' +
      '<use href="#s"></use><use xlink:href="#s"></use><rect fill="url(#g)" stroke="url(\'#g\')"></rect>' +
      '<g aria-labelledby="t other"></g><rect fill="url(#unknown)"></rect></svg>';
    const first = svgOf(uniqueIds(markup));
    const second = svgOf(uniqueIds(markup));

    const [g1, s1, t1] = [...first.querySelectorAll('[id]')].map((element) => element.id);
    const [g2] = [...second.querySelectorAll('[id]')].map((element) => element.id);
    expect(g1).toMatch(/^g-ci\d+$/);
    expect(g2).toMatch(/^g-ci\d+$/);
    expect(g1).not.toBe(g2);

    const uses = first.querySelectorAll('use');
    expect(uses[0].getAttribute('href')).toBe(`#${s1}`);
    expect(uses[1].getAttribute('xlink:href')).toBe(`#${s1}`);
    const rects = first.querySelectorAll('rect');
    expect(rects[0].getAttribute('fill')).toBe(`url(#${g1})`);
    expect(rects[0].getAttribute('stroke')).toBe(`url('#${g1}')`);
    expect(rects[1].getAttribute('fill')).toBe('url(#unknown)');
    expect(first.querySelector('style')!.textContent).toBe(`.a { fill: url("#${g1}"); }`);
    expect(first.querySelector('g')!.getAttribute('aria-labelledby')).toBe(`${t1} other`);
  });
});
