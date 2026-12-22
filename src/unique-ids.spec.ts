import { vi } from 'vitest'; // the rest are handled by globals: true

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

  it('renames the ids with the suffix given, also without a page document (on the server)', () => {
    const markup = '<svg><defs><linearGradient id="g"></linearGradient></defs><rect fill="url(#g)"></rect></svg>';
    vi.stubGlobal('document', undefined);
    let renamed: string;
    try {
      renamed = uniqueIds(markup, '_ci_v_0');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(renamed).toBe(
      '<svg><defs><linearGradient id="g_ci_v_0"></linearGradient></defs><rect fill="url(#g_ci_v_0)"></rect></svg>',
    );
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
    expect(g1).toMatch(/^g_ci\d+$/);
    expect(g2).toMatch(/^g_ci\d+$/);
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

  /** the ids of the elements in `svg` by their original id */
  const idsOf = (svg: SVGElement) =>
    Object.fromEntries(
      [...svg.querySelectorAll('[id]')].map((element) => [element.id.replace(/_ci\d+$/, ''), element.id]),
    );

  it('rewrites the id selectors in <style> elements and leaves colours, strings and comments', () => {
    const svg = svgOf(
      uniqueIds(
        '<svg><style>#g, rect#aabbcc > #a\\.b:hover, :is(#a\\2e b) { fill: #aabbcc; stroke: #g }' +
          '@media screen { #g { fill: #abc } } [title="#g"] { } /* #g { */ .x { color: #aabbcc } #gg, #g-x { }' +
          '#g{}</style><g id="g"></g><g id="aabbcc"></g><g id="a.b"></g><g id="g-x2"></g></svg>',
      ),
    );
    const ids = idsOf(svg);
    const suffix = ids.g.slice(1);
    expect(svg.querySelector('style')!.textContent).toBe(
      `#g${suffix}, rect#aabbcc${suffix} > #a\\.b${suffix}:hover, :is(#a\\2e b${suffix}) ` +
        '{ fill: #aabbcc; stroke: #g }' +
        `@media screen { #g${suffix} { fill: #abc } } [title="#g"] { } /* #g { */ .x { color: #aabbcc } #gg, #g-x { }` +
        `#g${suffix}{}`,
    );
  });

  it('rewrites the ids of SMIL begin and end values', () => {
    const svg = svgOf(
      uniqueIds(
        '<svg><g id="a"></g><g id="a.b"></g><g id="a-b"></g>' +
          '<animateTransform begin="a.end; a.begin+1s ;a.click;1.5s; c.end; a\\.b.repeat(2); a-b.end; indefinite" ' +
          'end="a.end-0.5s"></animateTransform></svg>',
      ),
    );
    const ids = idsOf(svg);
    const suffix = ids.a.slice(1);
    const animation = svg.querySelector('animateTransform')!;
    expect(animation.getAttribute('begin')).toBe(
      `a${suffix}.end; a${suffix}.begin+1s ;a${suffix}.click;1.5s; c.end; a\\.b${suffix}.repeat(2); ` +
        `a-b${suffix}.end; indefinite`,
    );
    expect(animation.getAttribute('end')).toBe(`a${suffix}.end-0.5s`);
  });
});
