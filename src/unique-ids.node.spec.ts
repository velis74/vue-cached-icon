// @vitest-environment node
import DOMPurify from 'isomorphic-dompurify';
import { vi } from 'vitest'; // the rest are handled by globals: true

import { markupDocument, uniqueIds } from './unique-ids';

describe('uniqueIds without a page document', () => {
  it('parses every call in one document', () => {
    expect(typeof document).toBe('undefined');
    const markup = '<svg><defs><linearGradient id="g"></linearGradient></defs><rect fill="url(#g)"></rect></svg>';
    const parser = markupDocument();
    const sanitize = vi.spyOn(DOMPurify, 'sanitize');
    try {
      for (let i = 0; i < 1500; i++) {
        const id = `g_ci_v_${i}`;
        expect(uniqueIds(markup, `_ci_v_${i}`)).toBe(
          `<svg><defs><linearGradient id="${id}"></linearGradient></defs><rect fill="url(#${id})"></rect></svg>`,
        );
      }
      expect(sanitize).not.toHaveBeenCalled();
      expect(markupDocument()).toBe(parser);
    } finally {
      sanitize.mockRestore();
    }
  });
});
