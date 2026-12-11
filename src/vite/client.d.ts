declare module 'virtual:cached-icons' {
  /** SVG markup by icon name, collected by the `cachedIcons` Vite plugin */
  const icons: Record<string, string>;
  export default icons;
}
