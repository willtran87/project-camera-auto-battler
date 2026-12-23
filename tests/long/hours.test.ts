import type { Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { load, open, screen, useBrowser } from '../browser/play';

/**
 * Hours of play without closing the game, at many times the speed: run after run through the interface, with the
 * pages and battles that belong to it. What it is after is anything that piles up: memory, models left on the
 * table, forgotten parts of the interface, pictures on the graphics card.
 *
 * Takes minutes, so it isn't part of `npm test`: run it with `npm run test:long`.
 */
const RUNS = 12;
useBrowser();

const act = (p: Page, a: string) => p.evaluate((x) => document.querySelector<HTMLElement>(`[data-act="${x}"]`)?.click(), a);

/** Play on until the results, and return how many seconds of the game that took. */
async function playOut(p: Page): Promise<number> {
  let [round, since, played] = [0, Date.now(), 0];
  const pass = async (s: number) => { played += s; await p.evaluate((x) => window.tool.run(x), s); };
  for (;;) {
    const s = await p.evaluate(() => {
      const a = window.autofocus;
      return { screen: a.hud.screen as string, sheet: a.hud.sheetKind as string | null, round: (a.game?.round ?? 0) as number, busy: a.busy as boolean, says: (document.querySelector('.toast')?.textContent ?? '') as string };
    });
    if (s.screen === 'over') return played;
    if (s.round !== round) [round, since] = [s.round, Date.now()];
    expect(Date.now() - since, `time spent in round ${round}, on ${s.screen} with ${s.sheet}, saying "${s.says}"`).toBeLessThan(20_000);
    if (s.sheet?.startsWith('choice')) {
      const c = p.locator('.offers button, .stall button:not([disabled]), [data-act="leave-market"]');
      const n = await c.count();
      if (n) await c.nth((round * 5) % n).click({ timeout: 2000 }).catch(() => {});
    } else if (s.screen === 'shop' && !s.busy) {
      // About as long as people take to choose.
      await pass(12);
      await p.evaluate(() => { const a = window.autofocus; if (a.shop.canAct) { window.tool.choose(a.game); a.shop.changed(); } });
      await p.keyboard.press(' ');
      await p.waitForTimeout(25);
    } else if (s.screen === 'battle') await pass(8);
    await p.waitForTimeout(5);
  }
}

/** What there is of everything that could pile up, with the rubbish collected first. */
async function count(p: Page) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = await cdp.send('Runtime.getHeapUsage');
  const dom = await cdp.send('Memory.getDOMCounters');
  await cdp.detach();
  return {
    memory: Math.round(usedSize / 1e5) / 10,
    nodes: dom.nodes,
    listeners: dom.jsEventListeners,
    ...await p.evaluate(() => {
      const { stage, views, overlay } = window.autofocus;
      const { geometries, textures } = stage.renderer.info.memory;
      return {
        geometries: geometries as number, textures: textures as number, shaders: stage.renderer.info.programs.length as number,
        cameras: stage.cameras.instances as number, people: stage.side.instances as number, weather: stage.airborne.instances as number,
        views: views.size as number, plates: overlay.plates.size as number, effects: stage.shows.count as number,
        stored: Math.round(Object.values(localStorage).join('').length / 1024),
      };
    }),
  };
}
type Count = Awaited<ReturnType<typeof count>>;

describe('hours of play in one sitting', () => {
  it(`stays the same size over ${RUNS} runs`, { timeout: 20 * 60_000 }, async (t) => {
    const p = await open(t, { viewport: { width: 1000, height: 600 }, fast: 60, prefs: { mode: 'program', speed: 4, muted: false } });
    await p.evaluate(async () => { await window.autofocus.loading; window.autofocus.stage.renderer.setAnimationLoop(null); });
    // Every place keeps its scenery from the first time it is seen, and which of them a run leads to is down to luck.
    for (const place of ['street', 'beach', 'moon', 'concert', 'safari', 'studio']) {
      await p.evaluate((x) => window.autofocus.stage.goTo(x, window.autofocus.assets), place);
      await p.waitForFunction((x) => window.autofocus.stage.mirrors.has(x), place);
      await p.evaluate(() => window.tool.run(1));
    }
    const seen: Count[] = [];
    let played = 0;
    for (let i = 0; i < RUNS; i++) {
      // Every other thing there is to do from the title, in turn.
      for (const page of ['album', 'special', 'puzzles', 'howto', 'guide']) {
        await act(p, page);
        await p.evaluate(() => window.tool.run(1));
        await act(p, 'close-page');
      }
      await p.evaluate((n) => {
        const a = window.autofocus;
        Object.assign(a.settings, { mode: ['auto', 'program', 'manual'][n % 3], quick: n % 4 === 3 });
        a.toTitle();
        document.querySelector<HTMLElement>('[data-act="new"]')!.click();
      }, i);
      // It asks first when there is a run to lose, and here there never is.
      await screen(p, 'shop');
      played += await playOut(p);
      await p.waitForSelector('.results h2');
      await p.evaluate(() => { window.tool.run(6); window.autofocus.toTitle(); window.tool.run(3); });
      seen.push(await count(p));
    }
    console.log(`${(played / 3600).toFixed(1)} hours of play`);
    console.table(seen);
    // The first runs fill caches and unlock things. After that nothing may grow with time.
    const [settled, last] = [seen[Math.floor(RUNS / 3)], seen.at(-1)!];
    expect(last.memory, 'memory in MB').toBeLessThan(settled.memory * 1.08 + 4);
    expect(last.nodes, 'parts of the interface').toBeLessThan(settled.nodes * 1.15 + 200);
    expect(last.listeners, 'event listeners').toBeLessThanOrEqual(settled.listeners + 20);
    expect(last.textures, 'pictures on the graphics card').toBeLessThanOrEqual(settled.textures + 4);
    expect(last.geometries, 'shapes on the graphics card').toBeLessThanOrEqual(settled.geometries + 6);
    expect(last.shaders, 'shaders').toBeLessThanOrEqual(settled.shaders);
    expect([last.views, last.plates, last.effects]).toEqual([0, 0, 0]);
    // The cast of the title differs in what it is made of, but it is always nine cameras.
    expect(last.cameras, 'models on the table').toBeLessThan(settled.cameras + 60);
    expect(last.stored, 'KB stored by the browser').toBeLessThan(4000);
    // And after all that it still starts again.
    await load(p);
    await screen(p, 'title');
  });
});
