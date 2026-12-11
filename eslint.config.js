import config from 'eslint-config-velis';

config.forEach((conf) => {
  if (conf.languageOptions?.parserOptions) {
    conf.languageOptions.parserOptions.project = './tsconfig.eslint.json';
  }
});

export default [
  { ignores: ['.claude/', 'dist/', 'demo/dist/', 'coverage/'] },
  ...config,
  {
    // Node scripts run outside the browser bundle.
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { process: 'readonly' } },
  },
  {
    // the Vite plugin runs in Node at build time
    files: ['src/vite/**/*.ts'],
    languageOptions: { globals: { process: 'readonly', fetch: 'readonly' } },
  },
];
