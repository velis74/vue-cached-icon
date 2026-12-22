# Changelog

## 3.6.0 (2026-12-22)

- An icon with a provided name (`provideIcons`) renders its SVG in the first render, also during server-side
  rendering: the server-rendered HTML contains the sanitised SVG, and the first client render produces the same markup,
  so hydration finds no mismatch. In the browser the icon is in the DOM right after `mount()`, without awaiting
  anything; `icon-loaded` is emitted on mount. Names that are not provided still render an empty wrapper on the server
  and load after mount.
- The ids inside an icon rendered on the server or hydrated get a suffix from Vue's `useId()` (`grad_ci_v_3`), equal on
  the server and in hydration. Every other icon rendered in the browser, also one whose vnode is rendered again (kept
  and shown anew, or shown twice), keeps a suffix unique on the page (`grad_ci3`). Several server-rendered apps on one
  page need their own `app.config.idPrefix`, as for `useId()`.
- The filter that removes elements referring to anything other than a fragment of the SVG applies only to the
  sanitising of icons. The app's own `DOMPurify.sanitize()` on the shared DOMPurify instance keeps its links after an
  icon has rendered.
- Peer dependency `vue` is `^3.5.0` (for `useId()`).

## 3.5.1 (2026-12-21)

- The root `<svg>` of an icon gets `fill="currentColor"` whenever it declares no `fill` value, also when the SVG uses
  `currentColor` elsewhere. Shapes without a fill of their own in icons that stroke in `currentColor`, such as the
  filled parts of Ionicons `*-outline` icons (`ion-wallet-outline`), are painted in the colour of the surrounding text
  instead of black. A `fill` on the root or on a shape, and a fill in a `style`, are kept: `<svg fill="#000">` is
  painted in that colour and the shapes of a root with `fill="none"` stay unfilled.
- An empty `fill`, `width`, `height` or `viewBox` on the root `<svg>` counts as not declared: `<svg fill="">` is
  painted in `currentColor` instead of black, an empty `width` / `height` is `1em` and an empty `viewBox` is derived
  from the `width` and `height` in pixels.
- An SVG whose root has a `>` in an attribute value (`<svg aria-label="a > b" width="10" height="20" fill="#0a0">`)
  keeps its `fill`, `width` and `height` and gets a `viewBox` from them; it was painted in `currentColor` at 1em without
  a `viewBox`. An SVG with a comment containing `<svg …>` before its root gets its default `fill`, size and `viewBox`. A
  root that names `fill`, `width`, `height` or `viewBox` only in the value of another attribute
  (`aria-label="x fill=1"`) gets the default for it.

## 3.5.0 (2026-12-16)

- The Vite plugin `cachedIcons` takes the option `local`, directories of the app's own SVGs by name prefix:
  `local: { myicons: 'src/icons' }` serves every `src/icons/<name>.svg` as the icon `myicons-<name>` in
  `virtual:cached-icons`; the extension `.svg` is matched in any case and a symbolic link is followed. The scan of
  `sources` and `packages` also finds names with a local prefix, and `icons` may list them; such a name whose file is
  not in the directory fails the build. An empty prefix or one of a built-in provider, a missing directory, a file name
  that is not an icon name, a file that is not SVG markup and a symbolic link to no file fail the build. On the dev
  server a changed, added or removed SVG of a local directory reloads the module and the page.

## 3.4.1 (2026-12-11)

- The `id` of an SVG's root element (`id="mdi-account"` in MDI icons) is removed when the icon is sanitised, unless the
  SVG refers to it through one of the references listed below (an `#id` elsewhere, such as the colour `#aabbcc`, does
  not keep it). An icon shown several times no longer repeats that id in the document.
- Every rendered icon gives the ids inside its SVG a suffix of its own (`grad` → `grad_ci3`) and rewrites the references
  to them within the SVG (`href` / `xlink:href="#id"`, `url(#id)` in any letter case in attributes and `<style>`, `#id`
  selectors in `<style>`, the ids of SMIL `begin` / `end` values, the ids in the ARIA attributes `aria-actions`,
  `aria-activedescendant`, `aria-controls`, `aria-describedby`, `aria-details`, `aria-errormessage`, `aria-flowto`,
  `aria-labelledby` and `aria-owns`). Copies of an icon with gradients, clip paths or symbols no longer duplicate their
  ids, and each copy uses its own definitions. Applies to fetched, cached, provided and literal SVGs alike. A reference
  from outside an icon to an id inside it (a sprite's `<symbol id>` used by another icon or by the page) no longer
  resolves.

## 3.4.0 (2026-12-10)

- `provideIcons({ [name]: svg })` supplies the SVG of icons by name: a provided name is never fetched, so the icon
  renders without the network. The SVG is sanitised and augmented like a fetched one.
- The Vite plugin `cachedIcons` (`vue-cached-icon/vite`) collects the icon names of the built-in providers from the
  listed names, the app's sources and the listed packages, downloads their SVGs at build time into a cache directory
  and serves them as the module `virtual:cached-icons` for `provideIcons`. Types of the module:
  `vue-cached-icon/vite/client`. Optional peer dependency `vite` (5 or later).
- An icon whose SVG is provided or loaded already renders on mount, without the `…` of a loading icon.

## 3.3.1 (2026-11-30)

- The rules that size the wrapper are no longer in the cascade layer `cached-icon`: they are unlayered class rules,
  as in 3.2.3. Element and universal rules of a CSS reset in a cascade layer (`* { margin: 0 }`,
  `span { font-size: 100% }`) no longer cancel `--cached-icon-size` and `--cached-icon-descent`. An app rule in a
  cascade layer no longer overrides the wrapper size; an unlayered rule for `.cached-icon-wrapper` does.

## 3.3.0 (2026-11-30)

- The inherited custom properties `--cached-icon-size` (font size of the `1em` wrapper, default `1em`) and
  `--cached-icon-descent` (how far the icon reaches below the baseline, default `0px`) size and place the icons
  inside the element that sets them.
- The rules that size the wrapper are in the cascade layer `cached-icon`, the lowest-priority layer of the document:
  any rule outside a layer or in another layer overrides them regardless of specificity. The rules that make the SVG
  or image fill the wrapper stay outside the layer.

## 3.2.3 (2026-11-28)

- The wrapper element stays the same while the icon loads and when `name` changes; only its content is replaced. A
  focused icon (e.g. with `tabindex`) keeps the focus when its SVG arrives.
- An SVG with a `width` and `height` in pixels but no `viewBox` gets a `viewBox` of that size, so it scales to the
  wrapper instead of being cropped.

## 3.2.2 (2026-11-17)

- An icon whose `name` changes while the previous icon is still loading no longer shows the previous icon when that
  load finishes; a name changed away and back loads, emits `icon-loaded` and retries once.
- An icon unmounted while its load fails is not registered for retries, so `retryFailedIcons()` and the `online`
  event do not request it again.
- Every `<title>` of an SVG is removed, also one with attributes or spanning lines; the elements between two titles
  are kept.
- During server-side rendering and before mount the component renders an empty `<span class="cached-icon-wrapper">`
  with its accessibility and passed-through attributes; with an empty `name` it renders nothing.
- The UMD build exposes the global `VueCachedIcon` and expects the globals `Vue`, `axios` and `DOMPurify`.
- The class `cached-icon-own-size` lets an SVG keep its own `width` / `height`; the wrapper takes the size of the SVG,
  and a raster image renders at its natural size.

## 3.2.1 (2026-11-14)

- An icon is hidden from assistive technology (`aria-hidden="true"` on the wrapper) unless it has an `aria-label` or
  `aria-labelledby`; then the wrapper is `role="img"`. A raster image has an empty `alt`, so its URL is not read
  out.

## 3.2.0 (2026-10-04)

- A response that is not valid SVG is rejected also for icons that load the same name concurrently or later from the
  cache, instead of being sanitised and rendered.
- Icons that fail with a network error, HTTP 5xx, 401, 403, 408 or 429 are retried while displayed, with a delay
  doubling from 2 s to 60 s or as `Retry-After` asks, and right away when the browser comes back online. Other
  failures are not retried.
- `retryFailedIcons()` loads every failed icon again, e.g. after the user logs in.
- A failed load is logged once per request instead of once per icon.
- Icons load on mount: during server-side rendering the component neither fetches nor sanitises. Fixes
  `addHook is not a function` in SSR environments that define a stub `window`, and hydration mismatches.

## 3.1.1 (2026-08-29)

- Raster image URLs render as `<img>`.
- Responses that are not valid SVG are rejected.

## 3.1.0 (2026-08-10)

- Default styling: icons sized to `1em`.
- Fixed TypeScript definitions import.

## 3.0.5 (2026-04-06), 3.0.4 (2026-04-06)

- Error resilience, tests, package description.

## 3.0.0 – 3.0.3

- Renamed from `vue-ionicon`. Providers `ion-`, `mdi-`, `fa-` and `registerIconProvider`.
- Composition API. SSR and deployment fixes.

## 2.1.1

- Build fix.

## 2.0.0 – 2.1.0

- Vue 3, TypeScript, Vite.

## 1.1.1, 1.1.0

- `<use>` tags with `#` links.

## 1.0.0

- Initial release.
