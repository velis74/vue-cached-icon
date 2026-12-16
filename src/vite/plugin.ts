/// <reference types="node" />
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import type { Plugin } from 'vite';

import { BUILT_IN_PREFIXES, builtInIconUrl } from '../cdn';

import { collectIconNames, packageDirs } from './collect';

/** Id of the module that exports the collected icons: `{ [name]: svg }` */
export const VIRTUAL_MODULE_ID = 'virtual:cached-icons';
const RESOLVED_ID = `\0${VIRTUAL_MODULE_ID}`;

export type CachedIconsOptions = {
  /** icon names to include: of the built-in providers (`mdi-magnify`, `ion-warning`, `fa-house`) or `local` ones */
  icons?: string[];
  /**
   * directories, relative to the Vite root, whose files are scanned for quoted icon names of the built-in providers
   * and of the `local` prefixes; default `['src']`
   */
  sources?: string[];
  /**
   * installed packages whose files are scanned like `sources`, resolved as Node resolves them from the Vite root
   * (`node_modules` of the root and of its parent directories); `'@scope/*'` scans every package of the scope.
   * A package or scope found in none of them fails the build.
   */
  packages?: string[];
  /** npm version or dist-tag of each built-in provider's icon package; default `latest` */
  versions?: { ion?: string; mdi?: string; fa?: string };
  /** directory of the downloaded SVGs, relative to the Vite root; default `node_modules/.cache/vue-cached-icon` */
  cacheDir?: string;
  /**
   * directories of the app's own SVGs by name prefix, relative to the Vite root: with `{ app: 'src/icons' }` every
   * `src/icons/<name>.svg` is the icon `app-<name>`
   */
  local?: Record<string, string>;
};

const ICON_NAME = '[a-z0-9]+(?:-[a-z0-9]+)*';
const NAME_RE = new RegExp(`^(${BUILT_IN_PREFIXES.join('|')})-(${ICON_NAME})$`);
const ICON_NAME_RE = new RegExp(`^${ICON_NAME}$`);
// the extension in any case: `Star.SVG` is an SVG file, and its name is checked like any other
const isSvgFile = (file: string) => /\.svg$/i.test(file);
const PREFIX_RE = /^[a-z0-9]+$/;
const isSvg = (text: string) => /<svg[\s>]/i.test(text);
const MISSING = '';
const CONCURRENCY = 8;

/**
 * Collects icon names of the built-in providers and serves their SVGs as the module `virtual:cached-icons`, whose
 * default export is passed to `provideIcons`. The SVGs are downloaded when the build starts, from the URLs the
 * built-in providers use, and kept in `cacheDir`: a later build reads them from there, also without network. The
 * module also serves every SVG of the `local` directories.
 */
export function cachedIcons(options: CachedIconsOptions = {}): Plugin {
  let root = process.cwd();
  let builtIn: Record<string, string> = {};
  let local: Record<string, string> = {};
  const prefixes = Object.keys(options.local ?? {});
  const localDirs = () => Object.entries(options.local ?? {}).map(([prefix, dir]) => [prefix, resolve(root, dir)]);
  const isLocal = (name: string) => prefixes.some((prefix) => name.startsWith(`${prefix}-`));

  // returns the SVGs of the `local` directories by icon name; throws for a file that is not an icon
  const readLocal = (): Record<string, string> => {
    const svgs: Record<string, string> = {};
    for (const [prefix, dir] of localDirs()) {
      if (!existsSync(dir) || !statSync(dir).isDirectory()) {
        throw new Error(`Directory of the local icons "${prefix}" does not exist: ${dir}`);
      }
      for (const entry of readdirSync(dir)) {
        if (!isSvgFile(entry)) continue;
        const file = join(dir, entry);
        // a symbolic link is followed
        if (!existsSync(file)) throw new Error(`Symbolic link points to no file: ${file}`);
        if (!statSync(file).isFile()) continue;
        const name = entry.slice(0, -'.svg'.length);
        if (!ICON_NAME_RE.test(name)) {
          throw new Error(`File name is not an icon name (lowercase letters, digits, dashes): ${file}`);
        }
        const svg = readFileSync(file, 'utf-8');
        if (!isSvg(svg)) throw new Error(`File is not SVG markup: ${file}`);
        svgs[`${prefix}-${name}`] = svg;
      }
    }
    return svgs;
  };

  // returns the SVG of the icon, MISSING when the URL answers 404
  const download = async (name: string, cacheDir: string): Promise<string> => {
    const [, prefix, iconName] = NAME_RE.exec(name)!;
    const version = options.versions?.[prefix as 'ion' | 'mdi' | 'fa'] ?? 'latest';
    const file = join(cacheDir, `${prefix}@${version}`, `${iconName}.svg`);
    if (existsSync(file)) return readFileSync(file, 'utf-8');
    const url = builtInIconUrl(prefix, iconName, version);
    const response = await fetch(url);
    let svg: string;
    if (response.status === 404) {
      svg = MISSING;
    } else if (!response.ok) {
      throw new Error(`Downloading "${url}" failed with HTTP status ${response.status}`);
    } else {
      svg = await response.text();
      if (!isSvg(svg)) throw new Error(`Response from "${url}" is not SVG`);
    }
    // written to a temporary file and renamed, so an interrupted or parallel build never leaves a partial file
    mkdirSync(dirname(file), { recursive: true });
    const temp = join(dirname(file), `.${basename(file)}.${process.pid}-${Math.random().toString(36).slice(2)}.tmp`);
    try {
      writeFileSync(temp, svg);
      renameSync(temp, file);
    } finally {
      rmSync(temp, { force: true });
    }
    return svg;
  };

  return {
    name: 'vue-cached-icon',
    configResolved(config) {
      root = config.root;
    },
    async buildStart() {
      if (prefixes.includes('')) this.error(`Prefix of the local icons in "${options.local!['']}" is empty`);
      const badPrefixes = prefixes.filter((prefix) => !PREFIX_RE.test(prefix) || BUILT_IN_PREFIXES.includes(prefix));
      if (badPrefixes.length) {
        this.error(
          `Prefixes of local icons are lowercase letters and digits, not ${BUILT_IN_PREFIXES.join(', ')}: ` +
            badPrefixes.join(', '),
        );
      }
      try {
        local = readLocal();
      } catch (error) {
        this.error((error as Error).message);
      }
      const explicit = new Set(options.icons ?? []);
      const localName = new RegExp(`^(${prefixes.join('|')})-${ICON_NAME}$`);
      const invalid = [...explicit].filter((name) => !NAME_RE.test(name) && !(prefixes.length && localName.test(name)));
      if (invalid.length) {
        this.error(
          `Not an icon name of a built-in provider (${BUILT_IN_PREFIXES.join(', ')}) or of a local prefix: ` +
            invalid.join(', '),
        );
      }
      const packages = packageDirs(root, options.packages ?? []);
      if (packages.missing.length) {
        this.error(`Packages not in node_modules of the Vite root or its parents: ${packages.missing.join(', ')}`);
      }
      const dirs = [...(options.sources ?? ['src']).map((dir) => resolve(root, dir)), ...packages.dirs];
      const collected = [...new Set([...explicit, ...collectIconNames(dirs, [...BUILT_IN_PREFIXES, ...prefixes])])];
      // the scan of a local prefix only checks the names: every icon of the directories is served anyway
      const notLocal = collected.filter((name) => isLocal(name) && !(name in local)).sort();
      if (notLocal.length) {
        this.error(
          `Icons not in their local directory (a string with a local prefix is an icon name): ${notLocal.join(', ')}`,
        );
      }
      const names = collected.filter((name) => !isLocal(name)).sort();
      const cacheDir = resolve(root, options.cacheDir ?? 'node_modules/.cache/vue-cached-icon');

      const svgs: string[] = [];
      for (let i = 0; i < names.length; i += CONCURRENCY) {
        svgs.push(...(await Promise.all(names.slice(i, i + CONCURRENCY).map((name) => download(name, cacheDir)))));
      }
      builtIn = {};
      const missing: string[] = [];
      names.forEach((name, i) => {
        if (svgs[i] !== MISSING) builtIn[name] = svgs[i];
        else if (explicit.has(name)) this.error(`Icon "${name}" does not exist`);
        else missing.push(name);
      });
      // a scanned string such as a CSS class name ('mdi-spin') matches the name pattern without being an icon
      if (missing.length) this.warn(`Scanned names that are not icons, left out: ${missing.join(', ')}`);
    },
    configureServer(server) {
      const dirs = localDirs().map(([, dir]) => dir);
      if (!dirs.length) return;
      server.watcher.add(dirs);
      // a changed, added or removed SVG of a local directory reloads the module, and with it the page
      const reload = (file: string) => {
        if (!isSvgFile(file) || !dirs.includes(dirname(file))) return;
        try {
          local = readLocal();
        } catch (error) {
          server.config.logger.error(`[vue-cached-icon] ${(error as Error).message}`);
          return;
        }
        const module = server.moduleGraph.getModuleById(RESOLVED_ID);
        if (module) void server.reloadModule(module);
      };
      server.watcher.on('add', reload).on('change', reload).on('unlink', reload);
    },
    resolveId(id) {
      return id === VIRTUAL_MODULE_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      if (id !== RESOLVED_ID) return undefined;
      const icons = Object.fromEntries(Object.entries({ ...builtIn, ...local }).sort(([a], [b]) => (a < b ? -1 : 1)));
      return `export default ${JSON.stringify(icons)};\n`;
    },
  };
}
