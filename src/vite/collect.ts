/// <reference types="node" />
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';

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
 * Returns the quoted icon names with the prefixes in the files under the directories
 * @param dirs absolute paths of the scanned directories
 * @param prefixes name prefixes, without the dash
 */
export function collectIconNames(dirs: string[], prefixes: string[]): Set<string> {
  const quotedNameRe = new RegExp(`(["'\`])((?:${prefixes.join('|')})-[a-z0-9]+(?:-[a-z0-9]+)*)\\1`, 'g');
  const names = new Set<string>();
  for (const dir of dirs) {
    for (const file of scannedFiles(dir)) {
      for (const match of readFileSync(file, 'utf-8').matchAll(quotedNameRe)) names.add(match[2]);
    }
  }
  return names;
}

/** Returns the `node_modules` directories Node searches from `root`: its own, then each ancestor's */
function nodeModulesDirs(root: string): string[] {
  const dirs: string[] = [];
  for (let dir = resolve(root); ; dir = dirname(dir)) {
    if (basename(dir) !== 'node_modules') dirs.push(join(dir, 'node_modules'));
    if (dirname(dir) === dir) return dirs;
  }
}

/**
 * Returns the directories of the installed packages, resolved as Node resolves them from `root`: the nearest
 * `node_modules` that holds a package wins. `'@scope/*'` lists the scope directory in every `node_modules`.
 * @param root directory the packages are resolved from
 * @param packages package names, `'@scope/*'` for every package of the scope
 * @returns `dirs`, the package directories, and `missing`, the listed packages and scopes found in no `node_modules`
 */
export function packageDirs(root: string, packages: string[]): { dirs: string[]; missing: string[] } {
  const searched = nodeModulesDirs(root);
  const found = new Map<string, string>();
  const missing: string[] = [];
  for (const pkg of packages) {
    const names = pkg.endsWith('/*')
      ? [
          ...new Set(
            searched.flatMap((nodeModules) => {
              const scopeDir = join(nodeModules, pkg.slice(0, -2));
              return existsSync(scopeDir) ? readdirSync(scopeDir).map((name) => `${pkg.slice(0, -2)}/${name}`) : [];
            }),
          ),
        ]
      : [pkg];
    let any = false;
    for (const name of names) {
      const dir = searched.map((nodeModules) => join(nodeModules, name)).find((path) => existsSync(path));
      if (dir) {
        any = true;
        found.set(name, dir);
      }
    }
    if (!any) missing.push(pkg);
  }
  return { dirs: [...found.values()], missing };
}
