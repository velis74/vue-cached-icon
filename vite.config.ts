/// <reference types="vitest" />
import { readdirSync, readFileSync } from 'fs';
import { resolve } from 'path';

import vue from '@vitejs/plugin-vue';
import { visualizer } from 'rollup-plugin-visualizer';
import ts from 'typescript';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';
import eslint from 'vite-plugin-eslint';

export default defineConfig({
  plugins: [
    vue(),
    {
      // do not fail on serve (i.e. local development)
      ...eslint({
        failOnWarning: false,
        failOnError: false,
      }),
      apply: 'serve',
      enforce: 'post',
    },
    dts({
      tsconfigPath: './tsconfig.build.json',
      rollupTypes: true,
      // fails the build when the generated declarations import or reference a node_modules path,
      // which does not resolve in a consumer's installation
      afterBuild: () => {
        const dist = resolve(__dirname, 'dist');
        const paths = readdirSync(dist, { recursive: true, encoding: 'utf-8' })
          .filter((file) => /\.d\.[cm]?ts$/.test(file))
          .flatMap((file) => {
            const { importedFiles, referencedFiles } = ts.preProcessFile(readFileSync(resolve(dist, file), 'utf-8'));
            return [...importedFiles, ...referencedFiles].map((ref) => ref.fileName);
          })
          .filter((path) => path.includes('node_modules'));
        if (paths.length) throw new Error(`declarations import or reference node_modules paths: ${paths.join(', ')}`);
      },
    }),
    visualizer({
      open: false,
      filename: 'coverage/stats.html',
      gzipSize: true,
      brotliSize: true,
    }),
  ],
  build: {
    target: 'es2015',
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      formats: ['umd', 'es'],
      fileName: 'vue-cached-icon',
      name: 'VueCachedIcon',
    },
    rollupOptions: {
      external: ['vue', 'axios', 'isomorphic-dompurify'],
      output: {
        globals: { vue: 'Vue', axios: 'axios', 'isomorphic-dompurify': 'DOMPurify' },
      },
    },
  },
  test: {
    globals: true,
    coverage: { provider: 'v8', include: ['src/**'], exclude: ['src/**/*.spec.*', 'src/index.ts'] },
    projects: [
      {
        extends: true,
        test: {
          name: 'jsdom',
          environment: 'jsdom',
          include: ['./src/**/*.spec.*'],
          exclude: ['./src/**/*.browser.spec.*'],
        },
      },
      {
        // layout and the cascade (layers, custom properties) need a browser engine
        extends: true,
        test: {
          name: 'browser',
          include: ['./src/**/*.browser.spec.*'],
          browser: { enabled: true, provider: 'playwright', headless: true, instances: [{ browser: 'chromium' }] },
        },
      },
    ],
  },
});
