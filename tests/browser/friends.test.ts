import type { Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { load, open, screen, until, useBrowser } from './play';

useBrowser();

const act = (p: Page, name: string) => p.click(`[data-act="${name}"]`);
const small = { viewport: { width: 1000, height: 600 }, fast: 60 };

/** Get up to a table: start one, or join with the link somebody sent. */
async function sit(p: Page, name: string, code?: string) {
  if (code) await p.goto(`${p.url().split('?')[0]}?table=${code}`).then(() => load2(p));
  else await act(p, 'live');
  await p.fill('#who', name);
  await p.click(`[name="go"][value="${code ? 'join' : 'new'}"]`);
  await p.waitForSelector('.gather');
  return p.textContent('.gather .code');
}
async function load2(p: Page) {
  await p.addScriptTag({ type: 'module', url: '/tests/browser/tool.ts' });
  await p.waitForFunction(() => window.autofocus?.ready && window.tool, null, { timeout: 45_000 });
}

/** Do whatever comes next in a game. Returns what the game looked like as each round's shop opened. */
async function step(p: Page, seen: Map<number, number>): Promise<string> {
  const s = await p.evaluate(() => {
    const a = window.autofocus;
    const g = a.game;
    if (!g) return { screen: 'title' };
    const at = document.getElementById('hud')!.dataset.screen!;
    if (at === 'battle' && !a.busy) window.tool.run(8);
    if (at !== 'shop' || a.busy) return { screen: at };
    window.tool.run(0.1);
    const mark = window.tool.live.fingerprint(g);
    const { round } = g;
    window.tool.choose(g);
    a.hud.closeSheet();
    a.shop.changed();
    void a.arena.fight();
    if (!a.busy) void a.arena.fight();
    return { screen: at, round, mark };
  });
  if ('round' in s && s.round !== undefined && !seen.has(s.round)) seen.set(s.round, s.mark!);
  return s.screen;
}

describe('a table with friends', () => {
  it('two people play a whole run together, one of whom reloads the page halfway', { timeout: 120_000 }, async (t) => {
    const [a, b] = await Promise.all([open(t, small), open(t, small)]);
    const code = (await sit(a, 'Ansel'))!;
    expect(code).toMatch(/^[A-Z]{5}$/);
    expect(await a.isDisabled('[data-act="live-start"]')).toBe(true);
    await sit(b, 'Berenice', code);
    expect(await b.locator('.seated li').first().textContent()).toContain('Ansel');
    expect(await b.locator('[data-act="live-start"]').count()).toBe(0);
    await act(a, 'live-quick');
    await act(a, 'live-start');
    await Promise.all([screen(a, 'shop'), screen(b, 'shop')]);
    expect(await a.textContent('.friends')).toContain('Berenice');
    // The run on your own that was saved stays what it was.
    expect(await a.evaluate(() => localStorage.getItem('autofocus.run'))).toBeNull();

    // Ready, and then not quite.
    await until(a, () => window.autofocus.shop.canAct);
    await a.keyboard.press('1');
    await act(a, 'fight');
    await b.waitForFunction(() => document.querySelector('.friends .ready')?.textContent?.includes('Ansel'));
    await act(a, 'live-back');
    await until(a, () => window.autofocus.shop.canAct);
    await b.waitForFunction(() => !document.querySelector('.friends .ready'));

    for (const p of [a, b]) await p.evaluate(() => window.autofocus.stage.renderer.setAnimationLoop(null));
    const marks = [new Map<number, number>(), new Map<number, number>()];
    let reloaded = false;
    const over = [false, false];
    for (const until = Date.now() + 90_000; !(over[0] && over[1]);) {
      expect(Date.now(), `rounds seen: ${[...marks[0].keys()]} and ${[...marks[1].keys()]}`).toBeLessThan(until);
      await Promise.all([a, b].map(async (p, i) => { if (!over[i]) over[i] = await step(p, marks[i]) === 'over'; }));
      if (!reloaded && marks[1].size === 4) {
        reloaded = true;
        await load(b);
        await screen(b, 'shop');
        await b.evaluate(() => window.autofocus.stage.renderer.setAnimationLoop(null));
      }
      await a.waitForTimeout(10);
    }
    expect(reloaded).toBe(true);
    // In round 1 Ansel has bought something before anybody looked.
    const both = [...marks[0].keys()].filter((r) => r > 1 && marks[1].has(r));
    // How long it takes until the first of them is out is up to the dice. Neither may miss a round before that, and the page was loaded again in the fourth.
    const end = Math.min(...marks.map((m) => Math.max(...m.keys())));
    expect(both).toEqual(Array.from({ length: end - 1 }, (_, i) => i + 2));
    expect(end).toBeGreaterThan(4);
    for (const r of both) expect(marks[1].get(r), `round ${r}`).toBe(marks[0].get(r));
    const places = await Promise.all([a, b].map((p) => p.evaluate(() => window.autofocus.me.place)));
    expect(places[0]).not.toBe(places[1]);

    // And once more.
    await Promise.all([act(a, 'live'), act(b, 'live')]);
    await a.waitForSelector('.gather [data-act="live-start"]:not([disabled])');
    await act(b, 'live-leave');
    await b.waitForSelector('.title');
    await a.waitForFunction(() => document.querySelectorAll('.seated li:not(.free)').length === 1);
  });
});

describe('the daily board', () => {
  it('takes a result and shows it', async (t) => {
    const p = await open(t, small);
    await act(p, 'special');
    await act(p, 'board');
    await p.waitForSelector('.daily-board .lead:has-text("Nobody"), .board');
    await act(p, 'close-page');
    await p.evaluate(() => {
      const a = window.autofocus;
      const g = window.tool.state.newGame(1, 'program', 'You', false, { daily: new Date().toISOString().slice(0, 10) });
      window.tool.choose(g);
      window.tool.round.resolveRound(g, window.tool.round.beginBattles(g));
      Object.assign(g.players[0], { place: 2, hp: 0 });
      Object.assign(g, { phase: 'over', round: 17 });
      a.game = g;
      a.showResults();
    });
    await p.fill('#name', 'Vivian');
    await act(p, 'board-send');
    await p.waitForSelector('.board .me');
    expect(await p.textContent('.board .me')).toMatch(/Vivian.*2nd, out in round 17/);
    await act(p, 'close-page');
    await p.waitForSelector('.results');
    expect(await p.inputValue('#name')).toBe('Vivian');
  });
});
