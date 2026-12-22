import DOMPurify from 'isomorphic-dompurify';

let instances = 0;

/** A suffix for the ids of one rendered icon, unique to this call (`_ci3`) */
export function nextIdSuffix(): string {
  return `_ci${++instances}`;
}

let serverDocument: Document | undefined;

/**
 * The document markup is parsed in: the page's, or without one (on the server) a jsdom document of
 * isomorphic-dompurify, created once, as every jsdom document stays in memory
 */
export function markupDocument(): Document {
  if (typeof document !== 'undefined') return document;
  serverDocument ??= DOMPurify.sanitize('', { RETURN_DOM_FRAGMENT: true }).ownerDocument;
  return serverDocument;
}

/** the new id of an element id, or undefined to leave the references to it as they are */
type Rename = (id: string) => string | undefined;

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

const HEX_DIGIT = /[\da-f]/i;
const CSS_NAME_CHARACTER = /[-\w\u0080-￿]/;
const CSS_WHITESPACE = /[ \t\n\r\f]/;

/**
 * Reads the CSS name (identifier characters and escapes) that starts at `start`
 * @returns the index after the name and the name with its escapes resolved
 */
function readCssName(css: string, start: number): [number, string] {
  let i = start;
  let name = '';
  while (i < css.length) {
    if (css[i] === '\\' && i + 1 < css.length && css[i + 1] !== '\n') {
      let end = i + 1;
      while (end < css.length && end < i + 7 && HEX_DIGIT.test(css[end])) end++;
      if (end === i + 1) {
        name += css[end];
        end++;
      } else {
        const code = parseInt(css.slice(i + 1, end), 16);
        const valid = code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff);
        name += String.fromCodePoint(valid ? code : 0xfffd);
        if (end < css.length && CSS_WHITESPACE.test(css[end])) end++;
      }
      i = end;
    } else if (CSS_NAME_CHARACTER.test(css[i])) {
      name += css[i];
      i++;
    } else break;
  }
  return [i, name];
}

/**
 * Rewrites the id selectors (`#id`) of a style sheet. A `#name` counts as an id selector in the prelude of a rule
 * (the text before `{`); in a declaration (`fill: #abc`) it is a colour and stays. Comments, strings and unquoted
 * `url()` arguments are skipped.
 */
function rewriteIdSelectors(css: string, rename: Rename): string {
  const insertions: [number, string][] = [];
  let prelude: [number, string][] = [];
  let i = 0;
  while (i < css.length) {
    const character = css[i];
    if (character === '/' && css[i + 1] === '*') {
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2;
    } else if (character === '"' || character === "'") {
      i++;
      while (i < css.length && css[i] !== character && css[i] !== '\n') i += css[i] === '\\' ? 2 : 1;
      i++;
    } else if (character === '#') {
      const [end, id] = readCssName(css, i + 1);
      if (id) prelude.push([end, id]);
      i = Math.max(end, i + 1);
    } else if (character === '{') {
      for (const [end, id] of prelude) {
        const target = rename(id);
        // a renamed id extends the original one, so the suffix follows the name as written, escapes included
        if (target !== undefined) insertions.push([end, target.slice(id.length)]);
      }
      prelude = [];
      i++;
    } else if (character === ';' || character === '}') {
      prelude = [];
      i++;
    } else if (character === '\\' || CSS_NAME_CHARACTER.test(character)) {
      const [end, name] = readCssName(css, i);
      i = Math.max(end, i + 1);
      if (name.toLowerCase() === 'url' && css[i] === '(' && !/^\(\s*['"]/.test(css.slice(i, i + 64))) {
        const close = css.indexOf(')', i);
        i = close < 0 ? css.length : close + 1;
      }
    } else i++;
  }
  let result = '';
  let from = 0;
  for (const [at, text] of insertions) {
    result += css.slice(from, at) + text;
    from = at;
  }
  return result + css.slice(from);
}

/**
 * Rewrites the ids of the syncbase and event values (`a.end`, `a.begin+1s`, `a.click`) in a SMIL `begin` / `end` value.
 * A backslash escapes a character of the id (`a\.b.end`).
 */
function rewriteTimingIds(value: string, rename: Rename): string {
  return value
    .split(';')
    .map((part) => {
      const match = /^(\s*)((?:\\.|[^\s\\.;+-])(?:\\.|[^\s\\.;+])*)(?=\.[a-z])/i.exec(part);
      if (!match) return part;
      const id = match[2].replace(/\\(.)/g, '$1');
      const target = rename(id);
      return target === undefined ? part : `${match[0]}${target.slice(id.length)}${part.slice(match[0].length)}`;
    })
    .join(';');
}

/** Rewrites the references to element ids in the attributes and `<style>` elements of `elements` */
function rewriteReferences(elements: Element[], rename: Rename): void {
  const rewriteUrls = (value: string) =>
    value.replace(URL_REFERENCE, (match, name: string, quote: string, id: string) => {
      const target = rename(id);
      return target === undefined ? match : `${name}(${quote}#${target}${quote})`;
    });
  const rewrite = (name: string, value: string) => {
    if ((name === 'href' || name === 'xlink:href') && value.startsWith('#')) {
      const target = rename(value.slice(1));
      return target === undefined ? value : `#${target}`;
    }
    if (ID_LIST_ATTRIBUTES.has(name)) return value.replace(/\S+/g, (id) => rename(id) ?? id);
    if (name === 'begin' || name === 'end') return rewriteTimingIds(value, rename);
    return /url\(/i.test(value) ? rewriteUrls(value) : value;
  };

  for (const element of elements) {
    for (const attribute of [...element.attributes]) {
      if (attribute.name === 'id') continue;
      const value = rewrite(attribute.name, attribute.value);
      if (value !== attribute.value) attribute.value = value;
    }
    if (element.localName === 'style') {
      const text = element.textContent ?? '';
      const rewritten = rewriteUrls(rewriteIdSelectors(text, rename));
      if (rewritten !== text) element.textContent = rewritten;
    }
  }
}

/**
 * Tells whether any of `elements` refers to the id `id` in a way `uniqueIds` rewrites
 * @param elements the elements of an SVG
 * @param id the id
 */
export function referencesId(elements: Element[], id: string): boolean {
  let found = false;
  rewriteReferences(elements, (reference) => {
    if (reference === id) found = true;
    return undefined;
  });
  return found;
}

/**
 * Gives every id in SVG markup a suffix (`grad` → `grad_ci3`) and rewrites the references to them within the markup:
 * `href` / `xlink:href="#id"`, `url(#id)` (any letter case) in attributes and `<style>` elements, `#id` selectors in
 * `<style>` elements, the ids of SMIL `begin` / `end` values (`a.end`, `a.click`) and the ids in ARIA attributes
 * (`aria-labelledby`, `aria-describedby`, `aria-details`, …). Each rendered copy of an icon gets its own ids, so the
 * copies do not duplicate ids in the document and each references its own gradients, clip paths and symbols. Markup
 * without an `id` is returned as it is. Runs on the server too.
 * @param markup sanitised SVG markup
 * @param suffix the suffix of the ids, by default one unique to this call; letters, digits and `_` only, as browsers
 *   read a `-` in a SMIL `begin` / `end` value as the sign of an offset
 * @returns the markup with unique ids
 */
export function uniqueIds(markup: string, suffix: string = nextIdSuffix()): string {
  if (!/\sid\s*=/i.test(markup)) return markup;

  const template = markupDocument().createElement('template');
  template.innerHTML = markup;
  const elements = [...template.content.querySelectorAll('*')];
  const renamed = new Map<string, string>();
  for (const element of elements) {
    const { id } = element;
    if (!id) continue;
    renamed.set(id, `${id}${suffix}`);
    element.id = `${id}${suffix}`;
  }
  rewriteReferences(elements, (id) => renamed.get(id));
  return template.innerHTML;
}
