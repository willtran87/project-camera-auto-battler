import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright-core';
import type { Browser } from 'playwright-core';
import { preview } from 'vite';
import type { PreviewServer } from 'vite';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';

let out: string;
let server: PreviewServer | undefined;
let browser: Browser | undefined;

/** The finished game, as it would be put on the web, in a folder of its own that is thrown away afterwards. */
beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), 'autofocus-'));
  await promisify(execFile)(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', out, '--emptyOutDir', '--logLevel', 'error'], { env: { ...process.env, NODE_ENV: 'production' } });
  server = await preview({ logLevel: 'error', build: { outDir: out }, preview: { port: 0, host: 'localhost' } });
  browser = await chromium.connect(inject('browser'));
}, 90_000);

afterAll(async () => {
  await browser?.close();
  await server?.close();
  await rm(out, { recursive: true, force: true });
});

describe('the finished game', () => {
  it('can be installed, starts without a connection, and offers a new version', async () => {
    const ctx = await browser!.newContext({ viewport: { width: 800, height: 500 } });
    try {
      const p = await ctx.newPage();
      const wrong: string[] = [];
      p.on('pageerror', (e) => wrong.push(e.message));
      const { port } = server!.httpServer.address() as { port: number };
      await p.goto(`http://localhost:${port}/`);
      // Every visit begins with the opening film, without a connection as well.
      const title = async () => {
        await p.click('.film-skip', { timeout: 45_000 });
        await p.waitForSelector('[data-act="new"]', { timeout: 45_000 });
      };
      await title();
      const manifest = await p.evaluate(async () => { const m = await (await fetch(document.querySelector<HTMLLinkElement>('link[rel=manifest]')!.href)).json(); return { name: m.name, icons: await Promise.all(m.icons.map(async (i: { src: string }) => (await fetch(i.src)).headers.get('content-type'))) }; });
      expect(manifest).toEqual({ name: 'Autofocus', icons: ['image/png', 'image/png', 'image/png'] });
      await p.evaluate(() => navigator.serviceWorker.ready);

      await ctx.setOffline(true);
      await p.reload();
      await title();
      await p.click('[data-act="new"]');
      await p.waitForFunction(() => document.getElementById('hud')!.dataset.screen === 'shop', null, { timeout: 30_000 });
      // Every place the game can go to is there as well.
      expect(await p.evaluate(async () => Promise.all(['models/set_moon.bin', 'models/open_mirror.bin', 'film/dawn.webp', 'sets/moon-around.webp', 'icons/icon-192.png'].map(async (f) => (await fetch(f)).ok)))).toEqual([true, true, true, true, true]);
      await ctx.setOffline(false);

      // Somebody puts a new version up.
      const [page, worker] = [join(out, 'index.html'), join(out, 'sw.js')];
      await writeFile(page, (await readFile(page, 'utf8')).replace('<title>Autofocus</title>', '<title>Autofocus 2</title>'));
      await writeFile(worker, (await readFile(worker, 'utf8')).replace(/"index\.html":"\w+"/, '"index.html":"new"'));
      await p.reload();
      await title();
      await p.waitForSelector('[data-act="update"]', { timeout: 45_000 });
      expect(await p.title()).toBe('Autofocus');
      await p.click('[data-act="update"]');
      // A slow switch starts the old version once more before the new one takes over (renew, src/app/offline.ts).
      await p.waitForFunction(() => document.title === 'Autofocus 2', null, { timeout: 45_000 });
      await title();
      expect(await p.evaluate(async () => (await (await caches.open('autofocus-files')).keys()).filter((r) => r.url.includes('index.html')).length)).toBe(1);
      expect(wrong).toEqual([]);
    } finally {
      await ctx.close();
    }
  });
});
