/** Packages on jsDelivr that serve the built-in providers' SVGs, by prefix: [package, directory of the SVGs] */
const CDN_PACKAGES: Record<string, [string, string]> = {
  ion: ['ionicons', 'dist/svg'],
  mdi: ['@mdi/svg', 'svg'],
  fa: ['@fortawesome/fontawesome-free', 'svgs/solid'],
};

/** Prefixes of the built-in providers: ion (Ionicons), mdi (Material Design Icons), fa (Font Awesome, solid) */
export const BUILT_IN_PREFIXES = Object.keys(CDN_PACKAGES);

/**
 * Returns the jsDelivr URL of a built-in provider's icon
 * @param prefix built-in provider prefix, without the dash
 * @param name icon name following the prefix
 * @param version npm version (or dist-tag) of the icon package
 */
export function builtInIconUrl(prefix: string, name: string, version = 'latest'): string {
  const [pkg, dir] = CDN_PACKAGES[prefix];
  return `https://cdn.jsdelivr.net/npm/${pkg}@${version}/${dir}/${name}.svg`;
}
