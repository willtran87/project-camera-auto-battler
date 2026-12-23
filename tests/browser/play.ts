import { chromium } from 'playwright-core';
import type { Browser, BrowserContextOptions, Page } from 'playwright-core';
import { afterAll, beforeAll, expect, inject } from 'vitest';
import type { TestContext } from 'vitest';
import type {} from './tool';

let browser: Browser;
/** Call once in a test file. */
export function useBrowser() {
  beforeAll(async () => { browser = await chromium.connect(inject('browser')); });
  afterAll(() => browser?.close());
}

interface Options extends BrowserContextOptions {
  /** Settings to start with. The first-run guide and the opening are off unless asked for. */
  prefs?: Record<string, unknown>;
  /** Run timers and animations this many times faster. */
  fast?: number;
  /** The same dice and the same date every time, so that the same scene gives the same picture. */
  same?: boolean;
  /** Things in the browser's storage beforehand. */
  stored?: Record<string, unknown>;
}

/** A fresh visitor with the game loaded. The test fails if anything is logged as an error or warning. */
export async function open(t: TestContext, { prefs = {}, fast = 1, stored = {}, same = false, ...options }: Options = {}): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, ...options });
  const wrong: string[] = [];
  t.onTestFinished(async () => {
    await ctx.close();
    expect(wrong, 'errors and warnings in the browser').toEqual([]);
  });
  await ctx.addInitScript(({ keep, k }) => {
    // Only on the first visit, so a reload keeps what the game wrote.
    if (!sessionStorage.seen) for (const [key, v] of Object.entries(keep)) localStorage[key] = JSON.stringify(v);
    sessionStorage.seen = '1';
    if (k === 1) return;
    const later = window.setTimeout.bind(window);
    window.setTimeout = ((f: () => void, ms = 0, ...a: unknown[]) => later(f, ms / k, ...a)) as typeof window.setTimeout;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, o) {
      return animate.call(this, frames, typeof o === 'number' ? o / k : { ...o, duration: Number(o?.duration ?? 0) / k, delay: Number(o?.delay ?? 0) / k });
    };
  }, { keep: { 'autofocus.prefs': { coached: true, film: false, muted: true, ...prefs }, ...stored }, k: fast });
  if (same) await ctx.addInitScript(() => {
    let s = 1;
    window.reseed = (n) => { s = n; };
    Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const day = Date.UTC(2026, 11, 21, 12);
    Date.now = () => day;
  });
  const page = await ctx.newPage();
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && wrong.push(m.text().slice(0, 400)));
  page.on('pageerror', (e) => wrong.push(e.stack?.slice(0, 600) ?? e.message));
  await load(page);
  return page;
}

/** Load or reload the game and wait until it can be played, or until the opening is waiting for a click. */
export async function load(page: Page) {
  await page.goto(inject('game'));
  await page.addScriptTag({ type: 'module', url: '/tests/browser/tool.ts' });
  await page.waitForFunction(() => (window.autofocus?.ready || window.autofocus?.opening.film) && window.tool, null, { timeout: 45_000 }).catch(async (e: Error) => {
    e.message += `\nIt got this far: ${await page.evaluate(far).catch((x: Error) => x.message)}`;
    throw e;
  });
}

/** How far the game has got with loading, for when it takes too long. */
const far = () => {
  const { autofocus: a, tool } = window;
  const files = performance.getEntriesByType('resource');
  return JSON.stringify({
    tool: !!tool, page: document.readyState, screen: document.getElementById('hud')?.dataset.screen, unpacked: a?.assets?.share, compiled: a?.stage?.compiled, lost: a?.stage?.lost,
    waiting: a?.stage?.renderer.info.programs?.filter((x: { isReady(): boolean }) => !x.isReady()).length, files: files.length, last: Math.round(Math.max(...files.map((f) => (f as PerformanceResourceTiming).responseEnd))), now: Math.round(performance.now()),
  });
};

export const screen = (page: Page, name: string) => page.waitForFunction((s) => document.getElementById('hud')?.dataset.screen === s, name, { timeout: 20_000 });

/** Wait until the player can do things in the shop, and sees it: on a busy computer the iris stays shut for up to two seconds. */
export async function shop(page: Page) {
  await screen(page, 'shop');
  await until(page, () => window.autofocus.shop.canAct && !document.querySelector('#hud > .iris:is(.closing, .closed)'));
}

/** Wait until nothing in the interface is moving any more. */
export const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().endTime === Infinity), null, { timeout: 10_000 });

/** Wait until the view of the table has come to rest, however long that takes on a busy computer. */
export const viewSettled = (page: Page) => until(page, () => {
  const s = window.autofocus.stage;
  return s.eye.distanceTo(s.eyeGoal) + s.look.distanceTo(s.lookGoal) + Math.abs(s.camera.fov - s.fovGoal) < 0.02;
});

/** Something about the player. */
export const me = <T>(page: Page, f: (m: any) => T): Promise<T> => page.evaluate(`(${f})(window.autofocus.game.players[0])`);

export interface Spot { x: number; y: number }
export const unit = (p: Page, uid: number): Promise<Spot> => p.evaluate((u) => window.tool.unit(u), uid);
export const cell = (p: Page, c: number): Promise<Spot> => p.evaluate((n) => window.tool.cell(n), c);

export async function drag(page: Page, a: Spot, b: Spot) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 3 });
  await page.mouse.up();
}

/** Let the game draw a few times, however long that takes. */
export const frames = (page: Page, n = 3) => page.evaluate((k) => new Promise<void>((done) => {
  const next = () => (k-- > 0 ? requestAnimationFrame(next) : done());
  next();
}), n);

/** Wait for the interface to catch up with the rules. The limit is generous, for computers that are busy with something else as well. */
export const until = (page: Page, f: () => unknown) => page.waitForFunction(f, null, { timeout: 30_000 });
