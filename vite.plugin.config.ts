import { readFileSync } from 'fs';
import { resolve } from 'path';

import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

// builds the Vite plugin (vue-cached-icon/vite), which runs in Node, after the library build
export default defineConfig({
  plugins: [
    dts({
      tsconfigPath: './tsconfig.build.json',
      entryRoot: 'src',
      include: ['src/vite/plugin.ts', 'src/vite/collect.ts', 'src/cdn.ts'],
      insertTypesEntry: false,
      compilerOptions: { declarationMap: false },
    }),
    {
      name: 'vite-client-types',
      generateBundle() {
        const source = readFileSync(resolve(__dirname, 'src/vite/client.d.ts'), 'utf-8');
        this.emitFile({ type: 'asset', fileName: 'vite/client.d.ts', source });
      },
    },
  ],
  build: {
    emptyOutDir: false,
    target: 'node18',
    ssr: true,
    lib: {
      entry: { vite: resolve(__dirname, 'src/vite/plugin.ts') },
      formats: ['es', 'cjs'],
    },
    rollupOptions: { external: [/^node:/, 'vite'] },
  },
});
