import { describe, expect, it } from 'vitest';
import type { Page } from 'playwright-core';
import { HEROES, LENGTH, SHOTS } from '../../src/data/opening';
import { frames, load, open, screen, until, useBrowser } from './play';

useBrowser();

const film = { film: true };
const small = { viewport: { width: 640, height: 360 } };
/** Take the clock away from the browser, so that the test decides when time passes. */
const hold = (p: Page) => p.evaluate(async () => {
  const { opening, stage } = window.autofocus;
  await opening.lit;
  stage.renderer.setAnimationLoop(null);
});
const at = (p: Page) => p.evaluate(() => window.autofocus.opening.t as number | null);
const seek = (p: Page, t: number) => p.evaluate((s) => {
  const { opening, stage } = window.autofocus;
  opening.layer.gate(false);
  opening.film.crop(opening.layer.frame());
  opening.seek(s);
  stage.render(0);
}, t);

describe('the opening film', () => {
  it.concurrent('waits for a key, plays, can be skipped, and is there again the next time', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    expect(await p.evaluate(() => document.activeElement?.closest('.film-gate')?.className)).toBe('film-gate');
    expect(await p.isVisible('#hud')).toBe(false);
    expect(await at(p)).toBeNull();
    await p.keyboard.press('Enter');
    await until(p, () => window.autofocus.opening.t > 0.2);
    expect(await p.isVisible('.film-gate')).toBe(false);
    // Nothing of the game listens while it plays.
    await p.keyboard.press('d');
    await p.keyboard.press('Escape');
    await screen(p, 'title');
    expect(await p.isVisible('[data-act="new"]')).toBe(true);
    // The cast stands behind the title.
    expect(await p.evaluate(() => window.autofocus.title.lineup.map((v: { id: string }) => v.id))).toEqual([...HEROES]);
    await until(p, () => !document.querySelector('.film'));
    await until(p, () => window.autofocus.ready);
    await load(p);
    expect(await p.isVisible('.film-gate')).toBe(true);
    // Not when it is the game itself that loads the page again.
    await p.click('.film-skip');
    await screen(p, 'title');
    await until(p, () => !document.querySelector('.film') && window.autofocus.ready);
    await p.evaluate(() => { window.autofocus.openMenu(); });
    await p.click('[data-language="de"]');
    await p.waitForFunction(() => document.documentElement.lang === 'de' && window.autofocus?.ready, null, { timeout: 45_000 });
    expect(await p.evaluate(() => window.autofocus.opening.on)).toBe(false);
    // Nor for somebody who has turned it off.
    await p.evaluate(() => window.autofocus.openMenu());
    await p.click('[data-toggle="film"]');
    await load(p);
    expect(await p.evaluate(() => window.autofocus.opening.on)).toBe(false);
    await screen(p, 'title');
  });

  it.concurrent('can be skipped with its button before it begins', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    // From one to the other and back, and to the other again.
    const chosen = () => p.evaluate(() => (document.activeElement as HTMLElement).dataset.of);
    for (const [key, to] of [['ArrowRight', 'skip'], ['ArrowLeft', 'start'], ['ArrowRight', 'skip']] as const) {
      await p.keyboard.press(key);
      expect(await chosen()).toBe(to);
    }
    await p.keyboard.press('Enter');
    await screen(p, 'title');
    expect(await p.evaluate(() => window.autofocus.opening.on)).toBe(false);
  });

  it.concurrent('is made ready without the page waiting for the graphics card, and can be skipped halfway', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    await p.click('.film-skip');
    await screen(p, 'title');
    await until(p, () => !document.querySelector('.film') && window.autofocus.ready);
    // These still come in while the title is on, and would be counted.
    await until(p, () => window.autofocus.assets.portraits.size === window.autofocus.assets.ids.length);
    await frames(p, 4);
    // Drawing with shaders that aren't ready holds up everything else until they are. The reflections come last.
    const watch = (skip: boolean) => p.evaluate(async (early) => {
      const { opening, stage, title } = window.autofocus;
      const gl = stage.renderer.getContext();
      const drawn = { before: 0, after: 0 };
      const { render } = stage;
      stage.render = (dt: number) => {
        if (opening.film) drawn[opening.film.mirrors ? 'after' : 'before']++;
        render.call(stage, dt);
      };
      await opening.load();
      const over = opening.play(true);
      const { lit, film: it } = opening;
      if (early) opening.finish();
      await lit;
      const shapes = it.solids.size;
      if (!early) opening.finish();
      await over;
      stage.render = render;
      title.clear();
      const { geometries, textures } = stage.renderer.info.memory;
      return { ...drawn, shapes, geometries, textures, wrong: gl.getError() };
    }, skip);
    const whole = await watch(false);
    expect(whole).toMatchObject({ before: 0, shapes: HEROES.length, wrong: 0 });
    expect(whole.after).toBeGreaterThanOrEqual(SHOTS.length);
    const half = await watch(true);
    expect(half).toMatchObject({ before: 0, after: 0, shapes: 0, wrong: 0 });
    // Nothing stays behind on the graphics card.
    expect([half.geometries, half.textures]).toEqual([whole.geometries, whole.textures]);
  });

  // As the guidelines for the web define it: a flash is a tenth more light and back again, or strong red coming and going,
  // in a quarter of any part of the screen that is a third as wide and as high. Three in a second are the most there may be.
  // Reads back 2000 pictures, which takes 15 seconds alone and over a minute when other tests want the graphics card too.
  for (const [name, prefs] of [['as it is', {}], ['with fewer flashes', { gentle: true }]] as const) it.concurrent(`plays from start to end and is safe to look at, ${name}`, { timeout: 180_000 }, async (t) => {
    const p = await open(t, { viewport: { width: 480, height: 270 }, prefs: { ...film, ...prefs } });
    await hold(p);
    const got = await p.evaluate(async (long) => {
      const { opening, stage } = window.autofocus;
      await opening.start();
      const [W, H, w, h, FPS] = [48, 27, 16, 9, 30];
      const g = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true })!;
      // Points, not averages: fine lines that flicker would cancel each other out.
      g.imageSmoothingEnabled = false;
      const linear = Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
      const watch = (step: number, dark: number) => {
        const [low, high, up] = [new Float32Array(W * H).fill(1e9), new Float32Array(W * H).fill(-1e9), new Int8Array(W * H)];
        const turns: [up: Set<number>, down: Set<number>][] = [];
        return {
          turns,
          see(k: number, v: number) {
            const now = turns.at(-1)!;
            low[k] = Math.min(low[k], v);
            high[k] = Math.max(high[k], v);
            if (up[k] <= 0 && v - low[k] >= step && low[k] < dark) now[0].add(k), up[k] = 1, high[k] = v;
            else if (up[k] >= 0 && high[k] - v >= step && v < dark) now[1].add(k), up[k] = -1, low[k] = v;
            if (up[k] > 0) low[k] = v;
            else if (up[k] < 0) high[k] = v;
          },
        };
      };
      const [light, red] = [watch(0.1, 0.8), watch(20, 1e9)];
      const spread: number[] = [];
      let n = 0;
      for (; n < (long + 2) * FPS; n++) {
        window.autofocus.frame(1 / FPS);
        if (!opening.on) break;
        g.drawImage(stage.renderer.domElement, 0, 0, W, H);
        const d = g.getImageData(0, 0, W, H).data;
        for (const m of [light, red]) m.turns.push([new Set(), new Set()]);
        let [least, most] = [1, 0];
        for (let k = 0; k < W * H; k++) {
          const [r, v, b] = [linear[d[k * 4]], linear[d[k * 4 + 1]], linear[d[k * 4 + 2]]];
          const l = 0.2126 * r + 0.7152 * v + 0.0722 * b;
          [least, most] = [Math.min(least, l), Math.max(most, l)];
          light.see(k, l);
          red.see(k, r / (r + v + b + 1e-6) >= 0.8 ? Math.max(0, r - v - b) * 320 : 0);
        }
        spread.push(most - least);
        if (n % 60 === 0) await new Promise((r) => setTimeout(r));
      }
      const worst = (m: typeof light) => {
        let top = { flashes: 0, at: 0 };
        for (let y = 0; y <= H - h; y += 3) for (let x = 0; x <= W - w; x += 4) {
          const count = (s: Set<number>) => [...s].filter((k) => k % W >= x && k % W < x + w && k >= y * W && k < (y + h) * W).length;
          const sums = m.turns.map((s) => s.map(count));
          const turns: number[] = [];
          let last = 0;
          for (let i = 1; i < sums.length; i++) {
            // What turns within two pictures of each other turns at once.
            const [up, down] = [0, 1].map((j) => sums[i][j] + sums[i - 1][j] >= (w * h) / 4);
            if (up && last <= 0) turns.push(i), last = 1;
            else if (down && last >= 0) turns.push(i), last = -1;
          }
          for (const i of turns) {
            const flashes = turns.filter((j) => j >= i && j < i + FPS).length / 2;
            if (flashes > top.flashes) top = { flashes, at: i / FPS };
          }
        }
        return top;
      };
      return { long: n / FPS, spread, light: worst(light), red: worst(red) };
    }, LENGTH);
    expect(got.long).toBeCloseTo(LENGTH, 0);
    expect(got.light.flashes, `light, at ${got.light.at}`).toBeLessThanOrEqual(3);
    expect(got.red.flashes, `red, at ${got.red.at}`).toBeLessThanOrEqual(3);
    // It does notice them.
    expect(got.light.flashes).toBeGreaterThan(1);
    // Something to see in every shot. The first comes up slowly, and the shortest are over in 0.8 seconds.
    for (const [at, id] of SHOTS) expect(got.spread[Math.round((at + (id === 'dawn' ? 2 : 0.75)) * 30)], id).toBeGreaterThan(0.05);
    await screen(p, 'title');
  });

  it.concurrent('can be watched again, and gives everything back', async (t) => {
    const p = await open(t, small);
    await until(p, () => window.autofocus.ready);
    const watch = async () => {
      await p.evaluate(() => window.autofocus.openMenu());
      await p.click('[data-act="opening"]');
      await until(p, () => window.autofocus.opening.t > 0.05);
      for (const s of [2, 6.5, 12.3, 19, 22, 29, 33, 38.05, 48, 51, 56, 60, 64.4]) {
        await seek(p, s);
        await frames(p, 2);
      }
      await p.keyboard.press('Escape');
      await screen(p, 'title');
      await until(p, () => !document.querySelector('.film'));
      await frames(p, 4);
      return p.evaluate(() => {
        const { stage, title } = window.autofocus;
        title.clear();
        const { geometries, textures } = stage.renderer.info.memory;
        return { shown: stage.cameras.instances, home: stage.cameras.group.parent === stage.scene && stage.fx.group.parent === stage.scene, geometries, textures };
      });
    };
    const once = await watch();
    expect(once.home).toBe(true);
    const twice = await watch();
    expect(twice).toEqual(once);
  });

  it.concurrent('shows the last ray of the sun, and no more of it once it is gone', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    await hold(p);
    await seek(p, 6.2);
    // On from there, as when it plays: whatever nobody turns off stays on.
    const rays = await p.evaluate(() => [0, 40].map((more) => {
      for (let k = 0; k < more; k++) window.autofocus.frame(1 / 60);
      return window.autofocus.opening.film['glints'][15].visible;
    }));
    expect(rays).toEqual([true, false]);
  });

  it.concurrent('cuts the picture in two, and lets one part slide off the other', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    await hold(p);
    const at = async (s: number) => (await seek(p, s), p.evaluate(() => window.autofocus.opening.film.look.parts));
    const [before, during, after, late] = [await at(50.4), await at(50.47), await at(50.7), await at(51.6)];
    expect(before).toEqual([0, 0]);
    expect(during[0]).toBeGreaterThan(0.2);
    expect(during[0]).toBeLessThan(0.8);
    expect(after[0]).toBe(1);
    expect(after[1]).toBeLessThan(0.02);
    expect(late[1]).toBeGreaterThan(0.05);
  });

  it.concurrent('shows where feet have been, and sparks where light hits hard', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    await hold(p);
    const now = () => p.evaluate(() => {
      const { film, cast } = window.autofocus.opening;
      const { mesh } = film.tracks;
      const prints = Array.from({ length: mesh.count }, (_, i) => [mesh.instanceMatrix.array[i * 16 + 12], mesh.instanceMatrix.array[i * 16 + 14]]);
      return {
        prints: mesh.visible ? prints.length : 0,
        // How far each of them is from the last print it left.
        behind: cast.map((a: { at: { x: number; z: number } }) => Math.min(...prints.map(([x, z]) => Math.hypot(x - a.at.x, z - a.at.z)))) as number[],
        sparks: film.sparks.flying.map((b: { at: { y: number } }) => b.at.y) as number[],
        dust: film.dust.all.filter((d: { age: number; life: number }) => d.age < d.life).length as number,
      };
    });
    await seek(p, 35.25);
    const first = await now();
    expect(first.dust).toBeGreaterThan(40);
    await seek(p, 37.2);
    const last = await now();
    // Eight of them, six steps a second.
    expect(last.prints - first.prints).toBeGreaterThan(60);
    expect(Math.max(...last.behind)).toBeLessThan(1.6);
    expect(last.sparks).toEqual([]);
    for (const s of [40.85, 41.5, 48]) {
      await seek(p, s);
      const { sparks, prints } = await now();
      expect(sparks.length, `${s}`).toBeGreaterThan(30);
      expect(Math.min(...sparks)).toBeGreaterThan(0);
      expect(prints).toBeGreaterThan(80);
    }
    // Before anybody has run there are none.
    await seek(p, 2);
    expect(await now()).toMatchObject({ prints: 0, sparks: [] });
  });

  it.concurrent('goes easy on whoever asked for it', async (t) => {
    const p = await open(t, { ...small, prefs: { ...film, gentle: true, shake: false }, reducedMotion: 'reduce' });
    await hold(p);
    const look = async (s: number) => (await seek(p, s), p.evaluate(() => structuredClone(window.autofocus.opening.film.look)));
    // Never all white at once, and nothing smeared by speed.
    for (const s of [50.02, 50.1, 50.2]) expect((await look(s)).white, `${s}`).toBeLessThanOrEqual(0.4);
    for (const s of [36, 42.5]) expect((await look(s)).shutter, `${s}`).toBe(0);
    for (const s of [39.22, 39.95, 40.82]) expect((await look(s)).smear, `${s}`).toEqual([0, 0]);
    // The picture is cut, but doesn't slide apart.
    expect((await look(51.6)).parts).toEqual([1, 0]);
    // The camera stands still.
    const eye = async (s: number) => (await seek(p, s), p.evaluate(() => window.autofocus.opening.film.camera.position.toArray() as number[]));
    expect(await eye(12)).toEqual(await eye(15.5));
  });
});

describe('the signs of the film', () => {
  for (const [name, viewport, prefs, label] of [
    ['on an upright phone in German', { width: 390, height: 844 }, { language: 'de', text: 1.3 }, 'Film überspringen'],
    ['on a phone on its side in French', { width: 740, height: 360 }, { language: 'fr', text: 1.3 }, 'Passer le film'],
    ['in a small window in Spanish', { width: 1024, height: 700 }, { language: 'es', text: 1 }, 'Saltar la película'],
  ] as const) it.concurrent(`fit, and there is nothing to read, ${name}`, async (t) => {
    const p = await open(t, { viewport, prefs: { ...film, ...prefs } });
    await hold(p);
    const box = (of: string) => p.locator(of).evaluate((e) => {
      const { left, right, top, bottom, width, height } = e.getBoundingClientRect();
      return { left, right, top, bottom, width, height };
    });
    const written = () => p.evaluate(() => document.querySelector<HTMLElement>('.film')!.textContent!.trim());
    for (const of of ['.film-gate button', '.film-skip']) {
      const b = await box(of);
      expect(b.left >= 0 && b.top >= 0 && b.right <= viewport.width && b.bottom <= viewport.height, of).toBe(true);
      // Big enough for a thumb.
      expect(Math.min(b.width, b.height), of).toBeGreaterThanOrEqual(40);
    }
    // Side by side, as two of a kind.
    const [start, skip] = [await box('.film-gate button'), await box('.film-skip')];
    expect(skip.left - start.right).toBeGreaterThan(4);
    expect(Math.abs(start.top + start.bottom - skip.top - skip.bottom) / 2).toBeLessThan(3);
    // Whoever has the page read to them hears what the signs mean, in their own language.
    expect(await p.getAttribute('.film-skip', 'aria-label')).toBe(label);
    expect(await p.getAttribute('.film-gate button', 'aria-label')).toBeTruthy();
    expect(await written()).toBe('');
    // The brackets stay inside the picture, and turn green when they have found something.
    const picture = await p.evaluate(() => window.autofocus.opening.layer.frame() as number);
    for (const s of [62.7, 63.3, 63.8, 64.5]) {
      await seek(p, s);
      const b = await box('.film-focus.on i');
      expect(b.left >= -0.5 && b.right <= viewport.width + 0.5, `${s}: ${b.left} to ${b.right}`).toBe(true);
      expect(b.top, `${s}`).toBeGreaterThanOrEqual((viewport.height * (1 - picture)) / 2 - 1);
      expect(await p.locator('.film-focus.found').count()).toBe(s > 64 ? 1 : 0);
      expect(await written()).toBe('');
    }
  });
});

describe("the hero's strap", () => {
  it.concurrent('stays in its lugs and out of every camera, in every shot', async (t) => {
    const p = await open(t, { ...small, prefs: film });
    await hold(p);
    const seen = await p.evaluate((shots) => {
      const { opening: o } = window.autofocus;
      const found: { id: string; loose: number; inside: number; under: number }[] = [];
      o.layer.gate(false);
      for (const [i, [from, id]] of shots.entries()) {
        const long = (shots[i + 1]?.[0] ?? 65.4) - from;
        o.seek(from + 1e-4);
        if (!o.trail) continue;
        const r = { id, loose: 0, inside: 0, under: 0 };
        const hero = o.cast.find((a: { view: { id: string } }) => a.view.id === 'kay1000').view.figure.nodes.Body;
        const near = o.cast.filter((a: { view: { root: { scale: { x: number } } } }) => a.view.root.scale.x === 1);
        for (let s = 1 / 30; s < long - 0.01; s += 1 / 30) {
          o.move(s, 1 / 30);
          o.film.straps.forEach((strap: { p: Float64Array; middle: { clone(): { y: number; distanceTo(v: unknown): number; set(x: number, y: number, z: number): unknown } }[] }, n: number) => {
            const v = strap.middle[0].clone();
            v.set(n ? 0.668 : -0.668, 0.58, 0);
            r.loose = Math.max(r.loose, strap.middle[0].clone().distanceTo(hero.localToWorld(v)));
            for (let k = 6; k < strap.p.length; k += 3) {
              r.under = Math.min(r.under, strap.p[k + 1]);
              for (const { view } of near) {
                const q = hero.position.clone().set(strap.p[k], strap.p[k + 1], strap.p[k + 2]);
                view.figure.nodes.Body.worldToLocal(q);
                r.inside = Math.max(r.inside, -o.film.solid(view.id).distance(q.x, q.y, q.z));
              }
            }
          });
        }
        found.push(r);
      }
      return found;
    }, SHOTS.map((s) => [...s] as [number, string]));
    expect(seen.length).toBe(12);
    for (const { id, loose, inside, under } of seen) {
      expect(loose, id).toBeLessThan(1e-6);
      expect(inside, id).toBeLessThan(0.01);
      expect(under, id).toBeGreaterThanOrEqual(0);
    }
  });
});
