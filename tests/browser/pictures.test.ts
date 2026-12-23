import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { afterAll, describe, expect, inject, test } from 'vitest';
import { UNITS, WILD } from '../../src/data/units';
import { open, settled, useBrowser } from './play';

/**
 * Compares what the game looks like with stored pictures, to catch what no other test notices: a lamp that is off,
 * a colour that has shifted, an outline or a label that is gone. After a change that is meant to be seen, take new
 * pictures with `npm run pictures:new` and look at them before keeping them.
 */
const KEPT = 'tests/pictures';
const NEW = `${KEPT}/new`;
/** Graphics cards round differently and edges may shift by a pixel, so pictures are compared at a quarter of their size. */
const SHRINK = 4;
/** How far a colour may be off, from 0 to 255, and which share of the picture may be further off than that. */
const OFF = 26;
const SHARE = 0.004;

/** Close-ups are compared at nearly full size, and down to small differences. */
const FINE = { shrink: 2, off: 11, most: 0.0008 };
const CLOSE = ['aewon', 'sxseventea', 'emm6', 'seeem500'];

useBrowser();
rmSync(NEW, { recursive: true, force: true });

/** Stop the clock. From here on the game only moves when a scene says so. */
async function still(page: Page) {
  await page.evaluate(async () => {
    const app = window.autofocus;
    await app.loading;
    app.stage.renderer.setAnimationLoop(null);
    app.time = 0;
    // Pieces of light and floating numbers come and go by the real clock.
    const style = document.createElement('style');
    style.textContent = '.float, .toast { visibility: hidden !important; }';
    document.head.append(style);
  });
  // Rivals, weather and medals come last, and nobody waits for them in the game either.
  await page.waitForFunction(() => window.autofocus.assets.portraits.size >= 40, null, { timeout: 30_000 });
}

/** How many of the small squares differ, and a picture of where. */
async function compare(page: Page, a: string, b: string, shrink: number, off: number) {
  return page.evaluate(async ([was, is, k, off]) => {
    const load = async (src: string) => {
      const bitmap = await createImageBitmap(await (await fetch(src)).blob());
      const c = new OffscreenCanvas(Math.round(bitmap.width / k), Math.round(bitmap.height / k));
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.imageSmoothingQuality = 'high';
      g.drawImage(bitmap, 0, 0, c.width, c.height);
      return { c, g, d: g.getImageData(0, 0, c.width, c.height) };
    };
    const [p, q] = [await load(was), await load(is)];
    if (p.c.width !== q.c.width || p.c.height !== q.c.height) return { share: 1, worst: 255, where: null };
    let n = 0;
    let worst = 0;
    const { data } = q.d;
    for (let i = 0; i < data.length; i += 4) {
      const by = Math.max(Math.abs(data[i] - p.d.data[i]), Math.abs(data[i + 1] - p.d.data[i + 1]), Math.abs(data[i + 2] - p.d.data[i + 2]));
      worst = Math.max(worst, by);
      const hit = by > off;
      if (hit) n++;
      for (let j = 0; j < 3; j++) data[i + j] = hit ? [255, 0, 80][j] : 160 + data[i + j] * 0.35;
    }
    q.g.putImageData(q.d, 0, 0);
    const bytes = new Uint8Array(await (await q.c.convertToBlob({ type: 'image/png' })).arrayBuffer());
    let text = '';
    for (const x of bytes) text += String.fromCharCode(x);
    return { share: n / (data.length / 4), worst, where: btoa(text) };
  }, [a, b, shrink, off] as const);
}

const found: string[] = [];
afterAll(() => {
  if (!found.length) return;
  mkdirSync(NEW, { recursive: true });
  writeFileSync(`${NEW}/measured.txt`, `${found.join('\n')}\n`);
});

/** Compare what is on the screen now with the picture of that name. */
async function check(page: Page, name: string, { shrink = SHRINK, off = OFF, most = SHARE } = {}) {
  await settled(page);
  // Those that wait until they are scrolled to only matter if they can be seen.
  await page.waitForFunction(() => [...document.images].every((i) => {
    const { top, bottom, left, right } = i.getBoundingClientRect();
    return i.complete || (i.loading === 'lazy' && !(i.checkVisibility() && bottom > 0 && right > 0 && top < innerHeight && left < innerWidth));
  }), null, { timeout: 20_000 });
  // The browser throws away what was drawn once it has shown it, so draw again as part of its own round. Twice: after a
  // standstill it doesn't always show the first one, and the picture would have no table in it.
  await page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => {
    window.autofocus.frame(0);
    requestAnimationFrame(() => {
      window.autofocus.frame(0);
      requestAnimationFrame(() => requestAnimationFrame(() => done()));
    });
  })));
  const shot = await page.screenshot({ type: 'jpeg', quality: shrink < SHRINK ? 96 : 92, animations: 'disabled' });
  const file = `${KEPT}/${name}.jpg`;
  if (inject('retake')) {
    mkdirSync(KEPT, { recursive: true });
    writeFileSync(file, shot);
    return;
  }
  expect(existsSync(file), `there is no picture of ${name} yet: npm run pictures:new`).toBe(true);
  const url = (b: Buffer) => `data:image/jpeg;base64,${b.toString('base64')}`;
  const { share, worst, where } = await compare(page, url(readFileSync(file)), url(shot), shrink, off);
  found.push(`${name}: ${(share * 100).toFixed(2)}% differs, at most by ${worst}`);
  if (share > most) {
    mkdirSync(NEW, { recursive: true });
    writeFileSync(`${NEW}/${name}.jpg`, shot);
    if (where) writeFileSync(`${NEW}/${name}-where.png`, Buffer.from(where, 'base64'));
  }
  expect.soft(share, `${name} looks different: see ${NEW}/${name}.jpg, and ${name}-where.png for the places`).toBeLessThanOrEqual(most);
}

const act = (page: Page, a: string) => page.evaluate((x) => document.querySelector<HTMLElement>(`[data-act="${x}"]`)!.click(), a);
const run = (page: Page, seconds: number) => page.evaluate((s) => window.tool.run(s), seconds);
const visitor = { same: true, reducedMotion: 'reduce', viewport: { width: 1280, height: 720 }, prefs: { quality: 'best', shake: false } } as const;

describe('looks the same as before', () => {
  test('the title and its pages', async (t) => {
    const page = await open(t, visitor);
    await still(page);
    await page.evaluate(() => { window.reseed(7); window.autofocus.toTitle(); window.autofocus.title.stuntIn = 1e9; });
    await run(page, 1);
    await check(page, 'title');
    for (const name of ['special', 'puzzles', 'howto', 'album']) {
      await act(page, name);
      await run(page, 0.2);
      await check(page, name);
      await act(page, 'close-page');
    }
  });

  test('a run', async (t) => {
    const page = await open(t, visitor);
    await still(page);
    await page.evaluate(async () => { window.reseed(7); await window.tool.to(9, { seed: 5 }); });
    await run(page, 3);
    await check(page, 'shop');
    await page.evaluate(() => { const a = window.autofocus; a.me.kitOffers = [['grip', 'strap', 'uvfilter']]; a.shop.nextChoice(); });
    await run(page, 0.5);
    await check(page, 'choice');
    // The rest of the run at once, from the player's seat as well.
    await page.evaluate(() => {
      const app = window.autofocus;
      const { round } = window.tool;
      window.reseed(7);
      app.me.kitOffers = [];
      app.hud.closeSheet();
      while (app.game.phase !== 'over') {
        window.tool.choose(app.game);
        for (const p of app.game.players) if (p.human && p.hp > 0 && app.game.round > 14) p.hp = 1;
        round.resolveRound(app.game, round.beginBattles(app.game));
      }
      app.showResults();
    });
    await run(page, 1);
    await check(page, 'results');
  });

  test('every camera, and an ability', async (t) => {
    const page = await open(t, visitor);
    await still(page);
    const all = [...UNITS, ...WILD];
    // Bosses are far bigger and would hide the others.
    const small = all.filter((u) => u.hp < 3000).map((u) => u.id);
    const groups = [small.slice(0, 27), small.slice(27), all.map((u) => u.id).filter((id) => !small.includes(id))];
    for (const [i, group] of groups.entries()) {
      await page.evaluate((list) => {
        window.reseed(7);
        window.tool.parade(list, list.length < 9 ? 3.4 : 1.55);
        window.tool.run(0.5);
      }, group);
      await check(page, `cameras-${i + 1}`);
    }
    // Your own team is seen from behind.
    for (const [i, group] of [small.slice(0, 18), small.slice(18, 36), small.slice(36), groups[2]].entries()) {
      await page.evaluate((list) => {
        window.reseed(7);
        window.tool.parade(list, list.length < 9 ? 3.4 : 1.55, Math.PI + 0.25);
        window.tool.run(0.5);
      }, group);
      await check(page, `backs-${i + 1}`);
    }
    await page.evaluate(async () => {
      const app = window.autofocus;
      app.hud.root.style.visibility = '';
      window.reseed(7);
      await window.tool.to(9, { seed: 5 });
      window.tool.cast('eff3', 0.35);
    });
    await check(page, 'ability');
  });

  // The grain of the leather, engraved names and the edges of outlines only show from nearby.
  test('cameras close up', async (t) => {
    const page = await open(t, visitor);
    await still(page);
    await page.evaluate(() => { window.autofocus.toTitle(); return window.autofocus.catalogue.open(); });
    for (const id of CLOSE) {
      await page.evaluate((x) => {
        const app = window.autofocus;
        window.reseed(7);
        app.catalogue.stand.close();
        app.catalogue.look(x);
        app.stage.frame({ left: 0, right: 0, top: 0, bottom: 0 }, 'stand', true);
        // Through a long lens.
        app.stage.camera.fov = app.stage.fovGoal = 8;
        app.stage.lookGoal.y = app.stage.look.y = 1;
        app.hud.root.style.visibility = 'hidden';
      }, id);
      await run(page, 1);
      await check(page, `close-${id}`, FINE);
    }
  });

  test('every place', async (t) => {
    const page = await open(t, visitor);
    await still(page);
    await page.evaluate(async () => { window.reseed(7); await window.tool.to(5, { seed: 5 }); });
    for (const place of ['street', 'beach', 'moon', 'concert', 'safari']) {
      await page.evaluate((id) => { const { stage, assets } = window.autofocus; stage.goTo(id, assets); }, place);
      await page.waitForFunction((id) => window.autofocus.stage.places.has(id), place, { timeout: 20_000 });
      await page.evaluate(() => { window.reseed(7); window.tool.battle([{ uid: 1, id: 'eff3', star: 3, items: [], cell: 17 }], [{ uid: 2, id: 'aewon', star: 2, items: [], cell: 17 }]); window.tool.run(1); });
      await check(page, `place-${place}`);
    }
  });

  test('on a phone', async (t) => {
    const page = await open(t, { ...visitor, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await still(page);
    await page.evaluate(() => { window.reseed(7); window.autofocus.toTitle(); window.autofocus.title.stuntIn = 1e9; });
    await run(page, 1);
    await check(page, 'phone-title');
    await page.evaluate(async () => { window.reseed(7); await window.tool.to(9, { seed: 5 }); });
    await run(page, 3);
    await check(page, 'phone-shop');
  });
});
