import DOMPurify from 'isomorphic-dompurify';

import { referencesId } from './unique-ids';

// removes the elements that refer to anything other than a fragment within the SVG
const keepFragmentReferences = (node: Element) => {
  if (node.hasAttribute('xlink:href') && !node.getAttribute('xlink:href')?.match(/^#/)) {
    node.remove();
  }
  if (node.hasAttribute('href') && !node.getAttribute('href')?.match(/^#/)) {
    node.remove();
  }
};

/**
 * Prepares an SVG string for inline rendering: removes its <title>, gives its root element `fill="currentColor"` where
 * the root declares no `fill` value, gives it a viewBox from its width / height where it declares none, sizes it to 1em
 * where it declares no width / height (an empty attribute declares no value), and sanitises it with DOMPurify, which
 * also removes elements referencing anything other than a fragment within the SVG (`href="#id"`). Removes the `id` of
 * the root `<svg>` element unless the SVG references it (the references `uniqueIds` rewrites).
 * @param svg SVG markup
 * @returns sanitised SVG markup
 */
export function augment(svg: string): string {
  // <title> elements are part of an element's text in selenium, so they would end up in the text of e.g. a button
  // containing the icon
  const result = svg.replace(/<title\b[^>]*>[\s\S]*?<\/title\s*>/gi, '');
  // DOMPurify is shared with the app: the hook applies to this call only, so the app's own sanitising keeps its links
  DOMPurify.addHook('afterSanitizeAttributes', keepFragmentReferences);
  let sanitised: DocumentFragment;
  try {
    sanitised = DOMPurify.sanitize(result, {
      USE_PROFILES: { svg: true },
      ADD_TAGS: ['use'],
      RETURN_DOM_FRAGMENT: true,
    });
  } finally {
    DOMPurify.removeHook('afterSanitizeAttributes', keepFragmentReferences);
  }
  const root = sanitised.firstElementChild;
  if (root?.localName === 'svg') {
    const pixels = (name: string) => /^\s*([\d.]+)(?:px)?\s*$/i.exec(root.getAttribute(name) ?? '')?.[1];
    const declares = (name: string) => !!root.getAttribute(name)?.trim();
    // a default fill only: a fill on an element (fill="black", fill="none") or in a style still takes precedence
    if (!declares('fill')) root.setAttribute('fill', 'currentColor');
    // without a viewBox an svg does not scale: sized by the wrapper, it would show a crop of its drawing
    if (!declares('viewBox') && pixels('width') && pixels('height')) {
      root.setAttribute('viewBox', `0 0 ${pixels('width')} ${pixels('height')}`);
    }
    // Icon sets ship a viewBox but no intrinsic size, so an unstyled svg collapses to nothing. These are presentation
    // attributes, so any consumer CSS still wins over them.
    if (!declares('width')) root.setAttribute('width', '1em');
    if (!declares('height')) root.setAttribute('height', '1em');
  }
  // the root id (`id="mdi-account"`) would repeat in the document with every copy of the icon
  if (root?.id && !referencesId([...sanitised.querySelectorAll('*')], root.id)) root.removeAttribute('id');
  const container = sanitised.ownerDocument.createElement('div');
  container.append(sanitised);
  return container.innerHTML;
}
