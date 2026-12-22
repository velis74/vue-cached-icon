# vue-cached-icon

Caching icon loader with an emphasis for loading the icons directly from the CDN.

Also supports svg string literals, urls to raster images (png, jpg, gif, webp, bmp, ico, avif) or urls to svg as
source.

![Demo](https://raw.githubusercontent.com/velis74/vue-cached-icon/main/demo.gif)

[Documentation](https://docs.velis.si/vue-cached-icon.html) · [Live demo](https://docs.velis.si/vue-cached-icon/demo/)

## Features

* Renders sanitised SVG
* Gives every rendered icon its own element ids: the `id` of the root `<svg>` (`id="mdi-account"` in MDI icons) is
  removed, and the ids inside the SVG get a suffix unique to the rendered icon (`grad` → `grad_ci3`), with the
  references to them in the same SVG rewritten: `href` / `xlink:href="#id"`; `url(#id)` in any letter case in attributes
  and `<style>`; `#id` selectors in `<style>` (a `#name` in a declaration, such as `fill: #abc`, is a colour and stays);
  the ids of SMIL `begin` / `end` values (`a.end`, `a.begin+1s`, `a.click`); the ARIA id attributes `aria-actions`,
  `aria-activedescendant`, `aria-controls`, `aria-describedby`, `aria-details`, `aria-errormessage`, `aria-flowto`,
  `aria-labelledby`, `aria-owns`. An icon shown several times does not repeat ids in the document, and each copy uses
  its own gradients, clip paths and symbols. An id in a CSS string (`[href="#a"]`) is not rewritten. A root id the SVG
  refers to through one of these references is kept and renamed like the others. A reference from outside the icon to an
  id inside it does not resolve: a `<symbol>` in an icon cannot be used by another icon or by the page through `<use>`,
  and the page cannot refer to the icon's gradients or clip paths.
* Also renders raster images (png, jpg, jpeg, gif, webp, bmp, ico, avif), recognised by their URL's extension and
  handed straight to the browser, unsanitised, since there's no markup for DOMPurify to sanitise
* Rejects a URL that resolves to neither a raster image nor a valid SVG
* Loads from CDN, any local URL, any full URL or SVG literal
  * 'ion-*': loads from ionicons repository
  * 'mdi-*': loads from material design icons repository
  * 'fa-*': loads from font-awesome repository
* Register your own repositories using `registerIconProvider(prefix: string, urlBuilder: (name: string) => string)`
* Caches loaded icons: an icon that has loaded is requested only once as long as the app is running
* Bundles icons by name for use without the network: `provideIcons` and a Vite plugin that collects the names, see
  [Bundled icons](#bundled-icons)
* Retries icons that fail to load for a reason that may pass, see [Failed loads](#failed-loads)
* Applies currentColor to icons: the root `<svg>` without a `fill` value gets `fill="currentColor"`, so every shape
  without a fill of its own has the colour of the surrounding text; fills declared on the root or on shapes
  (`fill="none"`, own colours, `style`) stay. Shapes inside `<mask>` and `<symbol>` without a fill of their own also
  get `currentColor`; give the content of a mask its colour explicitly (e.g. `fill="black"`, `fill="white"`)
* Sizes icons to the surrounding text by default, see [Sizing and styling](#sizing-and-styling)
* Hidden from assistive technology unless named with `aria-label`, see [Accessibility](#accessibility)
* Server-side rendering: provided icons are in the server-rendered HTML, other icons load in the browser after mount,
  see [Server-side rendering](#server-side-rendering)

## Installing

```bash
npm install --save vue-cached-icon
```

The package needs Vue 3.5 or later.

## Using

```html
<template>
  <div>
    <!-- will load by name from Ionicons CDN -->
    <cached-icon name="ion-warning"/>

    <!-- will load from your own server or any other if full URL is provided -->
    <cached-icon name="/images/my-custom-icon.svg"/>

    <!-- raster images are recognised by extension and rendered directly as an <img>, unsanitised -->
    <cached-icon name="/images/my-custom-icon.png"/>

    <!-- will display the provided SVG, but with all processing (sanitising, applying currentColor) -->
    <cached-icon :name="mySvgLiteral"/>
  </div>
</template>
```

```vue
<script setup>
  import { CachedIcon } from 'vue-cached-icon';
</script>
```

The component emits `icon-loaded` with the icon name when it sets the icon's content; the DOM shows the icon after
Vue's next update (`await nextTick()`). An icon with a provided name has its content in the first render and emits
`icon-loaded` on mount.

Besides `CachedIcon`, `registerIconProvider`, `retryFailedIcons` (see [Failed loads](#failed-loads)) and
`provideIcons` (see [Bundled icons](#bundled-icons)) the package
exports `resolveProviderUrl(name)`, which returns the URL a name resolves to, `iconProviders`, the registry of
providers by prefix, its type `IconProvidersRegistry` (`Record<string, (name: string) => string>`), and `augment(svg)`,
the sanitisation and `currentColor` processing applied to every SVG (the per-icon renaming of ids happens when an icon
renders and is not part of `augment`).

### Props

* `name?: string`: the icon to show. A provider-prefixed name (`ion-warning`, `mdi-account`, a registered prefix), a
  URL of an SVG, a URL of a raster image or an SVG literal. An empty or missing `name` renders nothing.

## Accessibility

An icon is decorative by default: its wrapper carries `aria-hidden="true"`, so assistive technology skips it and the
text next to it names the control. An icon that carries meaning on its own gets an accessible name through
`aria-label` or `aria-labelledby`; the wrapper is then `role="img"` with that name:

```html
<button><cached-icon name="ion-trash" /> Delete</button>
<cached-icon name="ion-warning" aria-label="Warning" />
```

The SVG's own `<title>` is removed, and a raster image has an empty `alt`: the name comes only from the wrapper.

The wrapper is one element for the icon's whole life: loading the icon or changing `name` replaces only its content.
Attributes, listeners and focus given to `<cached-icon>` (e.g. `tabindex="0"` with `role="button"`) stay on it.

## Failed loads

An icon that fails to load shows `…`, and the failure is logged to the console once per request. All icons with the
same name share the failure, and the next attempt is again a single request for all of them.

* A network error, HTTP 5xx, 401, 403, 408 and 429 are retried while the icon is displayed: after 2 s, then after a delay
  doubling up to 60 s, or after the delay the server asks for in `Retry-After`. When the browser comes back online,
  the retry happens right away. An icon mounted after the retry is due requests it right away as well.
* Any other HTTP status, such as 404, and a response that is not an SVG are not retried.

Call `retryFailedIcons()` when requests that failed may now succeed, e.g. after the user logs in. It forgets every
failed load, those not retried included, and the displayed icons load again right away:

```javascript
import { retryFailedIcons } from 'vue-cached-icon';

await login();
retryFailedIcons();
```

## Sizing and styling

Icon sets ship their SVGs with a `viewBox` but no `width` / `height`, so the size has to come from the use site.
This package provides it for you: the icon renders in an inline `<span class="cached-icon-wrapper">` sized at `1em`,
so an icon is as big as the text around it and moves with the font size.

Two inherited custom properties size and place the icon:

* `--cached-icon-size`: the font size of the wrapper, which is `1em` wide and high. Default `1em`, the size of the text
  around the icon. A length in `em` or `%` is relative to the font size of the icon's parent, wherever the property
  is set: `--cached-icon-size: 1.5em` on a component root makes every icon in it 1.5 times the text it stands in.
* `--cached-icon-descent`: how far the icon reaches below the text baseline (a negative bottom margin of the wrapper).
  Default `0px`; the bottom edge of the icon sits on the baseline. A length in `em` is relative to the icon size.

Set them on any ancestor. A library sizes the icons inside its components on its component roots; an application
sets its own value at `:root` for every icon, or on any element for the icons inside it, and a value set closer to
the icon wins:

```css
/* a library: icons in its components are 1.5 times the text and reach 1/6 of their size below the baseline */
.my-lib-component {
  --cached-icon-size: 1.5em;
  --cached-icon-descent: .1667em;
}

/* an application: every icon at 1.25 times the text, icons in the toolbar at 24px */
:root { --cached-icon-size: 1.25em; }
.toolbar { --cached-icon-size: 24px; }
```

Content rendered outside the component's element (a menu or dialog teleported to `<body>`) inherits from its new
parent, so a library sets the properties on that content's root as well.

The package's rules are class rules outside any cascade layer, in a `<style>` element prepended to `<head>`. Element
and universal rules of a CSS reset (`* { margin: 0 }`, `span { font-size: 100% }`), in a layer or not, do not change
the icon size or descent. To size the icons differently, set the custom properties above, or write a rule for
`.cached-icon-wrapper` outside a cascade layer: it overrides the package's rule with the same selector because it comes
later in the document, and with a more specific selector regardless of order. A rule in a cascade layer (Vuetify's
`vuetify-*` layers included) does not override them:

```css
/* a fixed size */
.cached-icon-wrapper { width: 24px; height: 24px; }

/* or size a group of icons through the font */
.toolbar .cached-icon-wrapper { font-size: 1.5rem; }
```

Every SVG fills the wrapper, also one that declares its own `width` / `height`. Element rules of a CSS reset
(`img { height: auto }`) do not override the rules that make the SVG or image fill the wrapper; a rule for
`.cached-icon-wrapper > svg` or `.cached-icon-wrapper > img` in your stylesheet does. An SVG with a `width` and
`height` in pixels but no `viewBox` gets `viewBox="0 0 <width> <height>"`, so it scales to the wrapper instead of being
cropped. Raster images are sized the same way through the wrapper, with `object-fit: contain` so their aspect ratio is
preserved rather than stretched to fill it.

An SVG keeps its own size with the class `cached-icon-own-size` on the component:

```html
<cached-icon name="/img/logo.svg" class="cached-icon-own-size" />
```

The SVG then renders at its `width` / `height` attributes and the wrapper takes the size of the SVG. A dimension the SVG
does not declare stays `1em` of the icon size. A raster image with this class renders at its natural size.

## Bundled icons

An icon loaded by name needs the network the first time it is shown. An app that shows icons without the network (an
installed app offline, e.g. with Capacitor) bundles their SVGs, as icon libraries that import SVG files into the bundle
do, and keeps using the names. `provideIcons` supplies the SVG of icons by name:

```javascript
import { provideIcons } from 'vue-cached-icon';
import magnify from '@mdi/svg/svg/magnify.svg?raw';
import logo from './assets/logo.svg?raw';

provideIcons({ 'mdi-magnify': magnify, '/images/logo.svg': logo });
app.mount('#app');
```

* A provided name is never fetched. Any name can be provided: a provider-prefixed name, a URL or a name of a
  registered provider. Names that are not provided load as before.
* A provided icon takes precedence over a provider registered for its prefix: after
  `registerIconProvider('mdi', …)`, a provided `mdi-magnify` (e.g. bundled by the [Vite plugin](#vite-plugin)) renders
  the provided SVG, and only names that are not provided load from the registered provider.
* The SVG is sanitised and augmented like a fetched one when an icon first shows it, on the server too.
* An icon with a provided name renders its SVG in the first render, without the `…` of a loading icon and without
  awaiting anything, also during server-side rendering (see [Server-side rendering](#server-side-rendering)).
* Provide the icons before the icons that show them mount, e.g. before `app.mount()`. An icon shown already keeps its
  content; icons shown later use the provided SVG. A name provided again replaces its SVG.
* A value that is not SVG markup throws a `TypeError`, and none of the icons of that call is provided.

### Vite plugin

The plugin `cachedIcons` (`vue-cached-icon/vite`, Vite 5 or later) collects the names of the built-in providers'
icons that an app uses, downloads their SVGs at build time and serves them as the module `virtual:cached-icons`,
together with the SVGs in the app's own icon directories:

```javascript
// vite.config.js
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import { cachedIcons } from 'vue-cached-icon/vite';

export default defineConfig({
  plugins: [
    vue(),
    cachedIcons({
      icons: ['mdi-magnify'], // names the scan does not find
      packages: ['@dynamicforms/*'], // libraries that use icon names
      versions: { mdi: '7.4.47' },
      local: { myicons: 'src/icons' }, // src/icons/logo.svg is the icon myicons-logo
    }),
  ],
});
```

```javascript
// main.js
import icons from 'virtual:cached-icons';
import { provideIcons } from 'vue-cached-icon';

provideIcons(icons);
```

In TypeScript, the module's type comes from `/// <reference types="vue-cached-icon/vite/client" />`, e.g. in
`env.d.ts`.

Options:

* `icons`: names to bundle (`mdi-magnify`, `ion-warning`, `fa-house`, or a name with a `local` prefix).
* `sources`: directories, relative to the Vite root, scanned for names. Default `['src']`; `[]` scans nothing.
* `packages`: installed packages scanned for names; `'@scope/*'` scans every package of the scope. A package is
  resolved as Node resolves it from the Vite root: from `node_modules` of the root or of a parent directory (e.g.
  dependencies hoisted to the root of a workspace), the nearest first. A listed package or scope found in none of them
  fails the build.
* `versions`: npm version or dist-tag of each built-in provider's icon package (`ion`: `ionicons`, `mdi`: `@mdi/svg`,
  `fa`: `@fortawesome/fontawesome-free`). Default `latest`.
* `cacheDir`: directory of the downloaded SVGs, relative to the Vite root. Default
  `node_modules/.cache/vue-cached-icon`.
* `local`: directories of the app's own SVGs by name prefix, relative to the Vite root (see
  [Local icons](#local-icons)).

A scan finds every quoted string (`'…'`, `"…"` or `` `…` ``) that is a whole name of a built-in provider or of a
`local` prefix: `ion-`, `mdi-`, `fa-` or the local prefix and a dash, followed by lowercase letters, digits and
dashes. It reads `.vue`, `.js`, `.mjs`, `.cjs`, `.jsx`,
`.ts`, `.mts`, `.cts` and `.tsx` files, except `.d.ts`, and skips `node_modules` and directories starting with a
dot. A package is scanned as installed, i.e. its built files.

The SVGs are downloaded when the build or the dev server starts, from the same jsDelivr URLs the built-in providers
use, with the version from `versions`. Every download is stored in `cacheDir`, and a stored SVG is not downloaded
again: later builds need no network, and with `latest` the version downloaded first stays until the directory is
removed. A download is stored under its name only once it is complete, so an interrupted or parallel build leaves
no partial file. A `cacheDir` in the repository makes builds from a fresh checkout work without the network as well.

* A listed name that is not a name of a built-in provider, or whose icon does not exist (HTTP 404), fails the build.
* A scanned name whose icon does not exist is left out with a warning: a string such as the CSS class `'mdi-spin'`
  matches the pattern. The 404 is stored like an SVG.
* Any other HTTP error, a network error and a response that is not SVG fail the build.

#### Local icons

`local: { myicons: 'src/icons' }` serves every `.svg` file directly in `src/icons` as the icon `myicons-<file name
without .svg>`: `src/icons/club-badge.svg` is `myicons-club-badge`. Every SVG of the directory is served, whether a
scan finds its name or not, so names built at run time need no listing. Subdirectories and files of other types are
ignored; a symbolic link is followed.

* A prefix is lowercase letters and digits, other than the built-in `ion`, `mdi` and `fa`; another prefix, an empty
  prefix, or a directory that does not exist, fails the build.
* The extension `.svg` is matched in any case and is not part of the name: `star.SVG` is `myicons-star`.
* A file name is lowercase letters, digits and dashes; another `.svg` file name (`Logo.svg`, `big_logo.svg`) fails
  the build.
* A file that is not SVG markup (no `<svg` element, as `provideIcons` checks), and a symbolic link to a file that does
  not exist, fail the build.
* A listed name with a local prefix that is not an icon name (`myicons-Logo`) fails the build.
* A scanned or listed name with a local prefix whose file is not in the directory fails the build, so a misspelt
  name stops the build instead of rendering an empty icon. A string with the local prefix is therefore always an icon
  name: unlike a built-in prefix, the app chooses the prefix, and a prefix that other strings of the scanned files
  also use (a CSS class `'app-header'`, a storage key) is replaced by one that only icon names use.
* On the dev server, a changed, added or removed SVG of a local directory reloads `virtual:cached-icons` and the page.
  A name added to the sources is checked when the dev server starts again.
* On the dev server, while a local directory holds a file that fails the build (a file name that is not an icon
  name, a file that is not SVG markup), the error is logged and the local icons are not reloaded until the file is
  fixed or removed.
* A local directory under `node_modules` is not watched by the dev server (Vite ignores `node_modules`): its changes
  are served after the dev server starts again.

Limits:

* A name built at run time (`` `mdi-${name}` ``, a name from the server) is not found by the scan: list it in `icons`.
* Icons of registered providers are not collected: provide them with `provideIcons` (e.g. `?raw` imports).
* The dev server collects the names when it starts; a name added later is found after a restart and loads from the
  network until then.

## Server-side rendering

During server-side rendering (Nuxt, VitePress, vite-ssg …) an icon with a provided name (see
[Bundled icons](#bundled-icons)) renders its sanitised SVG, as in the browser. Any other icon renders an empty
`<span class="cached-icon-wrapper">` with the same accessibility attributes and passed-through attributes as a loaded
icon, and loads once the component is mounted in the browser; with an empty `name` the component renders nothing.
Nothing is fetched on the server. Sanitising on the server uses the jsdom of `isomorphic-dompurify`.

The first client render of every icon equals its server-rendered markup, so the page hydrates without mismatches,
provided the server and the browser provide the same icons: call `provideIcons` in code both run, e.g. in VitePress's
`enhanceApp` or before `createSSRApp`. The ids inside a server-rendered icon get a suffix from Vue's `useId()` (`grad` →
`grad_ci_v_3`), the same on the server and in hydration. Every other icon rendered in the browser, also one whose vnode
is rendered again (kept and shown anew, or shown twice), gets a suffix unique on the page (`grad_ci3`). Like `useId()`,
the server-rendered suffixes are unique within one app: several server-rendered apps on one page each need their own
`app.config.idPrefix`.

## Contributing

Contributions are welcome! Feel free to open an issue or submit a pull request.

Please make sure your changes are well-tested and follow the existing code style.

## Credits

* [Vue](https://vuejs.org) The Progressive JavaScript Framework
* [Ionicons](https://github.com/ionic-team/ionicons) project
* [DOMPurify](https://github.com/cure53/DOMPurify) project
