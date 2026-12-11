// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { build, type Rollup } from 'vite';
import { vi } from 'vitest'; // the rest are handled by globals: true

import { cachedIcons, type CachedIconsOptions } from './plugin';

/** `rename.fail` makes the plugin's `renameSync` throw, as a build killed before it renames */
const rename = vi.hoisted(() => ({ fail: false }));
vi.mock('node:fs', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return {
    ...fs,
    renameSync: (...args: Parameters<typeof fs.renameSync>) => {
      if (rename.fail) throw new Error('killed');
      fs.renameSync(...args);
    },
  };
});

const svgOf = (url: string) => `<svg viewBox="0 0 24 24"><path d="M0 0"/><desc>${url}</desc></svg>`;

/** Answers 404 for icon names starting with `nope`, an SVG naming its URL for every other URL */
const cdn = vi.fn(async (url: string) => {
  const status = /\/nope[^/]*\.svg$/.test(url) ? 404 : 200;
  return new Response(status === 404 ? 'Not found' : svgOf(url), { status });
});

describe('cachedIcons Vite plugin', () => {
  let root: string;
  const write = (path: string, content: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  };

  /** Builds the fixture app, runs the bundle and returns the icons its virtual module exports and the warnings */
  const buildApp = async (options: CachedIconsOptions, appRoot = root) => {
    const warnings: string[] = [];
    const output = (await build({
      root: appRoot,
      logLevel: 'silent',
      configFile: false,
      plugins: [cachedIcons(options)],
      build: {
        write: false,
        minify: false,
        lib: { entry: join(appRoot, 'src/main.ts'), formats: ['es'], fileName: 'main' },
        rollupOptions: {
          onwarn: (warning) => {
            warnings.push(warning.message);
          },
        },
      },
    })) as Rollup.RollupOutput[];
    const code = output[0].output.map((chunk) => (chunk.type === 'chunk' ? chunk.code : '')).join('\n');
    const bundle = (await import(`data:text/javascript,${encodeURIComponent(code)}`)) as {
      loaded: Record<string, string>;
    };
    return { icons: bundle.loaded, warnings };
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'cached-icons-'));
    write('src/main.ts', "import icons from 'virtual:cached-icons';\nexport const loaded = icons;\n");
    write('src/app.vue', '<template><cached-icon name="mdi-magnify" /></template>\n');
    write('src/warning.js', "export const x = 'ion-warning';\n");
    write('src/nested/menu.ts', "export const icons = [`fa-house`, 'mdi-nope-not-an-icon', 'mdi-Upper', 'mdi-'];\n");
    write('src/types.d.ts', "declare const x: 'mdi-from-declarations';\n");
    write('src/style.css', ".x { content: 'mdi-from-css'; }\n");
    write('node_modules/@acme/inputs/dist/inputs.js', "export const clear = 'mdi-close-circle';\n");
    write('node_modules/@acme/grid/dist/grid.mjs', 'export const sort = "mdi-sort";\n');
    write('node_modules/other/index.js', "export const icon = 'mdi-other';\n");
    vi.stubGlobal('fetch', cdn);
    cdn.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    rmSync(root, { recursive: true, force: true });
  });

  it('collects the quoted names of the built-in providers in the app sources and bundles their SVGs', async () => {
    const { icons, warnings } = await buildApp({});
    expect(Object.keys(icons)).toStrictEqual(['fa-house', 'ion-warning', 'mdi-magnify']);
    expect(icons['mdi-magnify']).toBe(svgOf('https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/magnify.svg'));
    expect(icons['ion-warning']).toBe(svgOf('https://cdn.jsdelivr.net/npm/ionicons@latest/dist/svg/warning.svg'));
    expect(icons['fa-house']).toBe(
      svgOf('https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@latest/svgs/solid/house.svg'),
    );
    expect(warnings.join('\n')).toContain('mdi-nope-not-an-icon');
  });

  it('scans the listed packages, every package of a scope with @scope/*', async () => {
    const { icons } = await buildApp({ sources: [], packages: ['@acme/*', 'other'] });
    expect(Object.keys(icons)).toStrictEqual(['mdi-close-circle', 'mdi-other', 'mdi-sort']);
  });

  it('finds the packages in the node_modules of the parent directories, the nearest first', async () => {
    // a workspace: the Vite root is app/, the dependencies are hoisted to the node_modules of its parent
    write('app/src/main.ts', "import icons from 'virtual:cached-icons';\nexport const loaded = icons;\n");
    write('app/node_modules/@acme/grid/dist/grid.js', "export const sort = 'mdi-sort-ascending';\n");
    const { icons } = await buildApp({ sources: [], packages: ['@acme/*', 'other'] }, join(root, 'app'));
    expect(Object.keys(icons)).toStrictEqual(['mdi-close-circle', 'mdi-other', 'mdi-sort-ascending']);
  });

  it('fails the build for a listed package or scope that is not installed', async () => {
    await expect(buildApp({ sources: [], packages: ['other', 'not-installed', '@nobody/*'] })).rejects.toThrow(
      'not-installed, @nobody/*',
    );
  });

  it('bundles the listed names only when no directory is scanned', async () => {
    const { icons } = await buildApp({ icons: ['mdi-account', 'ion-home'], sources: [] });
    expect(Object.keys(icons)).toStrictEqual(['ion-home', 'mdi-account']);
    expect(cdn).toHaveBeenCalledTimes(2);
  });

  it('downloads from the pinned versions', async () => {
    const { icons } = await buildApp({ icons: ['mdi-account'], sources: [], versions: { mdi: '7.4.47' } });
    expect(icons['mdi-account']).toBe(svgOf('https://cdn.jsdelivr.net/npm/@mdi/svg@7.4.47/svg/account.svg'));
  });

  it('keeps the downloaded SVGs and builds again without network', async () => {
    const first = await buildApp({ icons: ['mdi-account'] });
    expect(existsSync(join(root, 'node_modules/.cache/vue-cached-icon/mdi@latest/account.svg'))).toBe(true);
    cdn.mockClear();
    cdn.mockRejectedValue(new TypeError('fetch failed'));
    try {
      const second = await buildApp({ icons: ['mdi-account'] });
      expect(second.icons).toStrictEqual(first.icons);
      expect(second.warnings).toStrictEqual(first.warnings); // the 404 is kept as well
      expect(cdn).not.toHaveBeenCalled();
    } finally {
      cdn.mockReset();
    }
  });

  it('writes a cached SVG under its name only once it is complete', async () => {
    const dir = join(root, 'node_modules/.cache/vue-cached-icon/mdi@latest');
    rename.fail = true;
    try {
      await expect(buildApp({ icons: ['mdi-account'], sources: [] })).rejects.toThrow('killed');
    } finally {
      rename.fail = false;
    }
    expect(readdirSync(dir)).toStrictEqual([]);
  });

  it('ignores a leftover temporary file in the cache', async () => {
    const dir = join(root, 'node_modules/.cache/vue-cached-icon/mdi@latest');
    write('node_modules/.cache/vue-cached-icon/mdi@latest/.account.svg.1-x.tmp', '');
    const { icons } = await buildApp({ icons: ['mdi-account'], sources: [] });
    expect(icons['mdi-account']).toBe(svgOf('https://cdn.jsdelivr.net/npm/@mdi/svg@latest/svg/account.svg'));
    expect(readdirSync(dir).sort()).toStrictEqual(['.account.svg.1-x.tmp', 'account.svg']);
  });

  it('uses the cache directory it is given', async () => {
    await buildApp({ icons: ['mdi-account'], sources: [], cacheDir: 'icon-cache' });
    expect(readFileSync(join(root, 'icon-cache/mdi@latest/account.svg'), 'utf-8')).toContain('<svg');
  });

  it('fails the build for a listed name that is not an icon', async () => {
    await expect(buildApp({ icons: ['mdi-nope'], sources: [] })).rejects.toThrow('Icon "mdi-nope" does not exist');
  });

  it('fails the build for a listed name without a built-in prefix', async () => {
    await expect(buildApp({ icons: ['app-logo', 'mdi-account'], sources: [] })).rejects.toThrow('app-logo');
  });

  it('fails the build when a download fails, and caches nothing', async () => {
    cdn.mockResolvedValueOnce(new Response('busy', { status: 503 }));
    await expect(buildApp({ icons: ['mdi-account'], sources: [] })).rejects.toThrow('HTTP status 503');
    expect(existsSync(join(root, 'node_modules/.cache/vue-cached-icon/mdi@latest/account.svg'))).toBe(false);
  });

  it('fails the build when a response is not SVG', async () => {
    cdn.mockResolvedValueOnce(new Response('<html></html>', { status: 200 }));
    await expect(buildApp({ icons: ['mdi-account'], sources: [] })).rejects.toThrow('is not SVG');
  });
});
