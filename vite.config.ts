import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Where the game is going to live, such as https://example.com/autofocus/. Link previews only work with a full address. */
const site = process.env.SITE ?? './';

/** Writes the service worker, with a list of everything the game needs to run without a connection. */
function offline(): Plugin {
  let out = 'dist';
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (c) => void (out = resolve(c.root, c.build.outDir)),
    transformIndexHtml: (html) => html.replaceAll('%SITE%', site),
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/'));
      const kept = Object.fromEntries(files.filter((f) => !/^(sw\.js|preview\.jpg)$|\.map$/.test(f)).sort().map((f) => [f, createHash('sha256').update(readFileSync(join(out, f))).digest('hex').slice(0, 10)]));
      writeFileSync(join(out, 'sw.js'), readFileSync('scripts/sw.js', 'utf8').replace('/* files */ {}', JSON.stringify(kept)));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  // The tests read models straight from disk.
  assetsInclude: ['**/*.glb', '**/*.bin'],
  build: { chunkSizeWarningLimit: 1200 },
});
