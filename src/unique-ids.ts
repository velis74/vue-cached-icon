let instances = 0;

const URL_REFERENCE = /(url)\(\s*(['"]?)#([^'")\s]+)\2\s*\)/gi;
// the ARIA attributes whose value is an id or a list of ids
const ID_LIST_ATTRIBUTES = new Set([
  'aria-actions',
  'aria-activedescendant',
  'aria-controls',
  'aria-describedby',
  'aria-details',
  'aria-errormessage',
  'aria-flowto',
  'aria-labelledby',
  'aria-owns',
]);

/**
 * Gives every id in SVG markup a suffix unique to this call (`grad` → `grad-ci3`) and rewrites the references to them
 * within the markup: `href` / `xlink:href="#id"`, `url(#id)` (any letter case) in attributes and `<style>` elements,
 * and the ids in ARIA attributes (`aria-labelledby`, `aria-describedby`, `aria-details`, …). Each rendered copy of an
 * icon gets its own ids, so the copies do not duplicate ids in the document and each references its own gradients,
 * clip paths and symbols. Markup without an `id` is returned as it is.
 * @param markup sanitised SVG markup
 * @returns the markup with unique ids
 */
export function uniqueIds(markup: string): string {
  if (!/\sid\s*=/i.test(markup)) return markup;

  const template = document.createElement('template');
  template.innerHTML = markup;
  const elements = [...template.content.querySelectorAll('*')];
  const suffix = `-ci${++instances}`;
  const renamed = new Map<string, string>();
  for (const element of elements) {
    const { id } = element;
    if (!id) continue;
    renamed.set(id, `${id}${suffix}`);
    element.id = `${id}${suffix}`;
  }
  const rewriteUrls = (value: string) =>
    value.replace(URL_REFERENCE, (match, name: string, quote: string, id: string) =>
      renamed.has(id) ? `${name}(${quote}#${renamed.get(id)}${quote})` : match,
    );

  for (const element of elements) {
    for (const attribute of [...element.attributes]) {
      const { name, value } = attribute;
      if (name === 'id') continue;
      if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) {
        const target = renamed.get(value.slice(1));
        if (target) attribute.value = `#${target}`;
      } else if (ID_LIST_ATTRIBUTES.has(name)) {
        attribute.value = value
          .split(/\s+/)
          .map((id) => renamed.get(id) ?? id)
          .join(' ');
      } else if (/url\(/i.test(value)) {
        attribute.value = rewriteUrls(value);
      }
    }
    const text = element.localName === 'style' ? (element.textContent ?? '') : '';
    if (/url\(/i.test(text)) element.textContent = rewriteUrls(text);
  }
  return template.innerHTML;
}
