/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

import { BUILT_IN_PREFIXES } from '../cdn';

const QUOTED_NAME_RE = new RegExp(`(["'\`])((?:${BUILT_IN_PREFIXES.join('|')})-[a-z0-9]+(?:-[a-z0-9]+)*)\\1`, 'g');
const SCANNED_EXTENSIONS = new Set(['.vue', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.mts', '.cts', '.tsx']);

function* scannedFiles(dir: string): Generator<string> {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* scannedFiles(path);
    } else if (SCANNED_EXTENSIONS.has(extname(entry.name)) && !/\.d\.[cm]?ts$/.test(entry.name)) {
      yield path;
    }
  }
}

/**
 * Returns the quoted icon names of the built-in providers in the files under the directories
 * @param dirs absolute paths of the scanned directories
 */
export function collectIconNames(dirs: string[]): Set<string> {
  const names = new Set<string>();
  for (const dir of dirs) {
    for (const file of scannedFiles(dir)) {
      for (const match of readFileSync(file, 'utf-8').matchAll(QUOTED_NAME_RE)) names.add(match[2]);
    }
  }
  return names;
}

/**
 * Returns the directories of the installed packages
 * @param root directory whose node_modules holds the packages
 * @param packages package names, `'@scope/*'` for every package of the scope
 */
export function packageDirs(root: string, packages: string[]): string[] {
  return packages.flatMap((pkg) => {
    if (!pkg.endsWith('/*')) return [resolve(root, 'node_modules', pkg)];
    const scopeDir = resolve(root, 'node_modules', pkg.slice(0, -2));
    if (!existsSync(scopeDir)) return [];
    return readdirSync(scopeDir).map((name) => join(scopeDir, name));
  });
}
