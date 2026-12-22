import { augment } from './svg-augment';

type ProvidedIcon = { svg: string; markup?: string };

const providedIcons = new Map<string, ProvidedIcon>();

/**
 * Supplies the SVG of icons by name, so that they render without a request. An icon with a provided name is never
 * fetched and renders in an icon's first render, also on the server; its SVG is sanitised and augmented like a fetched
 * one when an icon first shows it. A name provided again replaces the SVG for icons that show it later.
 * @param icons SVG markup by icon name (`mdi-magnify`, `app-logo`, a URL …)
 * @throws TypeError when a value is not SVG markup
 */
export function provideIcons(icons: Record<string, string>) {
  const entries = Object.entries(icons);
  for (const [name, svg] of entries) {
    if (typeof svg !== 'string' || !/<svg[\s>]/i.test(svg)) {
      throw new TypeError(`provideIcons: the value for "${name}" is not SVG markup`);
    }
  }
  for (const [name, svg] of entries) providedIcons.set(name, { svg });
}

/**
 * Returns the augmented markup of a provided icon, or undefined when the name is not provided
 * @param name icon name
 */
export function providedIcon(name: string): string | undefined {
  const icon = providedIcons.get(name);
  if (icon === undefined) return undefined;
  icon.markup ??= augment(icon.svg);
  return icon.markup;
}

/** Forgets every provided icon */
export function clearProvidedIcons() {
  providedIcons.clear();
}
