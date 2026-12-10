/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import type { Plugin } from 'vite';

import { BUILT_IN_PREFIXES, builtInIconUrl } from '../cdn';

import { collectIconNames, packageDirs } from './collect';

/** Id of the module that exports the collected icons: `{ [name]: svg }` */
export const VIRTUAL_MODULE_ID = 'virtual:cached-icons';
const RESOLVED_ID = `\0${VIRTUAL_MODULE_ID}`;

export type CachedIconsOptions = {
  /** icon names of the built-in providers to include (`mdi-magnify`, `ion-warning`, `fa-house`) */
  icons?: string[];
  /**
   * directories, relative to the Vite root, whose files are scanned for quoted icon names of the built-in providers;
   * default `['src']`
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
};

const NAME_RE = new RegExp(`^(${BUILT_IN_PREFIXES.join('|')})-([a-z0-9]+(?:-[a-z0-9]+)*)$`);
const MISSING = '';
const CONCURRENCY = 8;

/**
 * Collects icon names of the built-in providers and serves their SVGs as the module `virtual:cached-icons`, whose
 * default export is passed to `provideIcons`. The SVGs are downloaded when the build starts, from the URLs the
 * built-in providers use, and kept in `cacheDir`: a later build reads them from there, also without network.
 */
export function cachedIcons(options: CachedIconsOptions = {}): Plugin {
  let root = process.cwd();
  let icons: Record<string, string> = {};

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
      if (!/<svg[\s>]/i.test(svg)) throw new Error(`Response from "${url}" is not SVG`);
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
      const explicit = new Set(options.icons ?? []);
      const invalid = [...explicit].filter((name) => !NAME_RE.test(name));
      if (invalid.length) {
        this.error(`Not an icon name of a built-in provider (${BUILT_IN_PREFIXES.join(', ')}): ${invalid.join(', ')}`);
      }
      const packages = packageDirs(root, options.packages ?? []);
      if (packages.missing.length) {
        this.error(`Packages not in node_modules of the Vite root or its parents: ${packages.missing.join(', ')}`);
      }
      const dirs = [...(options.sources ?? ['src']).map((dir) => resolve(root, dir)), ...packages.dirs];
      const names = [...new Set([...explicit, ...collectIconNames(dirs)])].sort();
      const cacheDir = resolve(root, options.cacheDir ?? 'node_modules/.cache/vue-cached-icon');

      const svgs: string[] = [];
      for (let i = 0; i < names.length; i += CONCURRENCY) {
        svgs.push(...(await Promise.all(names.slice(i, i + CONCURRENCY).map((name) => download(name, cacheDir)))));
      }
      icons = {};
      const missing: string[] = [];
      names.forEach((name, i) => {
        if (svgs[i] !== MISSING) icons[name] = svgs[i];
        else if (explicit.has(name)) this.error(`Icon "${name}" does not exist`);
        else missing.push(name);
      });
      // a scanned string such as a CSS class name ('mdi-spin') matches the name pattern without being an icon
      if (missing.length) this.warn(`Scanned names that are not icons, left out: ${missing.join(', ')}`);
    },
    resolveId(id) {
      return id === VIRTUAL_MODULE_ID ? RESOLVED_ID : undefined;
    },
    load(id) {
      return id === RESOLVED_ID ? `export default ${JSON.stringify(icons)};\n` : undefined;
    },
  };
}
