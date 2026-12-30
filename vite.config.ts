import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ command, isPreview }) => ({
  // Keep development/source-module tests at /; build and preview use Pages' path.
  base: command === 'build' || isPreview ? '/Math-Art-Lab/' : '/',
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        ukiyoe: fileURLToPath(new URL('./research/ukiyoe/index.html', import.meta.url)),
      },
    },
  },
}));
