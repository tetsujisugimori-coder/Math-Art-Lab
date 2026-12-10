import { fileURLToPath } from 'node:url';
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';

const workshopDirectory = fileURLToPath(new URL('./research/ukiyoe-motion/', import.meta.url));

export default defineConfig(({ command, isPreview }) => ({
  // Keep development/source-module tests at /; build and preview use Pages' path.
  base: command === 'build' || isPreview ? '/Math-Art-Lab/' : '/',
  plugins: [{
    name: 'ukiyoe-motion-media',
    apply: 'build',
    writeBundle({ dir }) {
      if (!dir) return;
      const target = resolve(dir, 'research/ukiyoe-motion');
      const films = readdirSync(resolve(workshopDirectory, 'films'))
        .filter(name => /^film-\d{2}(?:-h264)?\.(jpg|webm|mp4)$/.test(name))
        .map(name => 'films/' + name);
      for (const name of [
        ...films, 'films/motion-comparison.jpg', 'films/README.md', 'README.md', 'ACCEPTANCE.md', 'STUDY.md', 'HANDOFF.md',
        'print/evidence/fuji-print-comparison.png', 'print/evidence/wave-print-comparison.png',
        'bench/evidence/render-comparison.md', 'bench/evidence/render-comparison.csv', 'bench/README.md', 'bench/TOOLS.md',
      ]) {
        const destination = resolve(target, name);
        mkdirSync(dirname(destination), { recursive: true });
        copyFileSync(resolve(workshopDirectory, name), destination);
      }
    },
  }],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        ukiyoe: fileURLToPath(new URL('./research/ukiyoe/index.html', import.meta.url)),
        ukiyoeMotion: fileURLToPath(new URL('./research/ukiyoe-motion/index.html', import.meta.url)),
        ukiyoePrint: fileURLToPath(new URL('./research/ukiyoe-motion/print/index.html', import.meta.url)),
        ukiyoeBench: fileURLToPath(new URL('./research/ukiyoe-motion/bench/index.html', import.meta.url)),
      },
    },
  },
}));
