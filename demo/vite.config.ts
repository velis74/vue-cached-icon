/// <reference types="vitest" />
import vue from '@vitejs/plugin-vue';
import { defineConfig } from 'vite';
import eslint from 'vite-plugin-eslint';

import { cachedIcons } from '../src/vite/plugin';

export default defineConfig({
  plugins: [
    vue(),
    // the icons of the "Bundled icons" section, part of the demo bundle; icons/*.svg are the icons myicons-*
    cachedIcons({
      icons: ['mdi-magnify', 'ion-cloud-offline-outline', 'fa-star'],
      sources: [],
      local: { myicons: 'icons' },
    }),
    {
      // do not fail on serve (i.e. local development)
      ...eslint({
        failOnWarning: false,
        failOnError: false,
      }),
      apply: 'serve',
      enforce: 'post',
    },
  ],
  server: { port: 8080 },
});
