import type { Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import { WAYS } from '../ways';
import { cell, drag, me, open, screen, settled, shop, unit, until, useBrowser } from './play';

useBrowser();

const small = { viewport: { width: 1200, height: 720 }, fast: 6 };
const act = (p: Page, a: string) => p.locator(`[data-act="${a}"]:visible`).first().click();

describe('special runs and codes', () => {
  it.concurrent("starts this week's run and a twist picked by hand", async (t) => {
    const p = await open(t, small);
    await act(p, 'special');
    await act(p, 'week');
    await shop(p);
    const week = await p.evaluate(() => ({ twist: window.autofocus.game.twist, seed: window.autofocus.game.seed }));
    expect(week.twist).toBeTruthy();
    // It is the same run for everybody, so a second try starts out the same.
    await p.evaluate(() => { window.autofocus.game = null; localStorage.removeItem('autofocus.run'); window.autofocus.toTitle(); });
    await screen(p, 'title');
    await p.evaluate(() => (document.querySelector('[data-act="special"]') as HTMLElement).click());
    await p.locator('[data-twist]').nth(2).click();
    if (await p.locator('[data-act="ask-now"]').isVisible()) await act(p, 'ask-now');
    await shop(p);
    const picked = await p.evaluate(() => ({ twist: window.autofocus.game.twist, seed: window.autofocus.game.seed }));
    expect(picked.twist).toBeTruthy();
    expect(picked.seed).not.toBe(week.seed);
  });

  it.concurrent('turns a battle into a code that shows somebody else the same battle', async (t) => {
    const p = await open(t, small);
    await p.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (s: string) => { (window as unknown as { copied: string }).copied = s; } } });
      return window.tool.to(9, { seed: 44 });
    });
    await shop(p);
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 0);
    await p.click('[data-act="skip"]');
    await screen(p, 'shop');
    await p.evaluate(() => { const a = window.autofocus; Object.assign(a.me, { kitOffers: [], perkOffers: [], copyOffers: [] }); a.game.market = a.game.assignmentOffer = null; a.shop.nextChoice(); });
    await shop(p);
    const last = await p.evaluate(() => { const b = window.autofocus.game.last; return { a: b.a.length, b: b.b.length, seed: b.seed }; });

    // How it was decided, with the chart, and the code from there.
    await p.click('[data-act="report"]');
    await p.locator('[data-act="story"]:visible').first().click();
    await p.waitForSelector('.battle-story svg[data-story]');
    const chart = (await p.locator('[data-story]').boundingBox())!;
    await p.mouse.move(chart.x + chart.width / 2, chart.y + chart.height / 2);
    await until(p, () => /You \d+%/.test(document.querySelector('.battle-story')!.textContent!));
    await act(p, 'copy-battle');
    await until(p, () => Boolean((window as unknown as { copied?: string }).copied));
    const code = await p.evaluate(() => (window as unknown as { copied: string }).copied);
    expect(code).toMatch(/^AB1\./);

    const q = await open(t, small);
    await act(q, 'special');
    await q.fill('#code', 'AB1.nonsense');
    await q.click('[data-form="friend"] button.primary');
    expect(await q.locator('.problem').textContent()).toContain("isn't a code");
    await q.fill('#code', code);
    await q.click('[data-form="friend"] button.primary');
    await screen(q, 'battle');
    await until(q, () => !window.autofocus.busy && window.autofocus.arena.battle?.steps > 0);
    expect(await q.evaluate(() => { const f = window.autofocus.arena.battle.combat.fighters; return [0, 1].map((x) => f.filter((y: { team: number; summoned?: boolean }) => y.team === x && !y.summoned).length); })).toEqual([last.a, last.b]);
    await act(q, 'end-replay');
    await screen(q, 'title');
  });
});

describe('puzzles', () => {
  it.concurrent('can be lost, set up better, and solved', async (t) => {
    const p = await open(t, small);
    await act(p, 'puzzles');
    await p.locator('[data-puzzle="door"], [data-puzzle="0"]').first().click();
    await until(p, () => window.autofocus.puzzles.canAct);
    /** Put the cameras where they should go: which one, its cell, its kit. */
    const set = (way: [string, number, string?][]) => p.evaluate((w) => {
      const a = window.autofocus;
      a.puzzles.reset();
      for (const [id, cell] of w) a.puzzles.move(a.me.units.find((u: { id: string }) => u.id === id).uid, { cell });
      for (const [id, , kit] of w) if (kit) window.tool.state.equip(a.me, a.me.kit.indexOf(kit), a.me.units.find((u: { id: string }) => u.id === id).uid);
      a.puzzles.changed();
    }, way);
    const fight = async () => {
      await act(p, 'puzzle-try');
      if (!await p.evaluate(() => window.autofocus.busy || window.autofocus.hud.screen === 'battle')) await act(p, 'puzzle-try');
      await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle?.steps > 0);
      await p.evaluate(() => { const b = window.autofocus.arena.battle; while (!b.combat.over) b.combat.step(); });
      await act(p, 'end-replay');
      await until(p, () => window.autofocus.puzzles.canAct);
    };
    await set([['rxhundo', 27]]);
    await fight();
    expect(await p.locator('.desk').textContent()).toContain('Not this time');
    await set([['rxhundo', 33], ['coolpicks', 0], ['tuff', 42, 'carbontripod']]);
    await fight();
    expect(await p.locator('.desk').textContent()).toContain('Solved');
    expect(await p.evaluate(() => [window.autofocus.profile.solved, Boolean(window.autofocus.profile.earned.puzzle)])).toEqual([['door'], true]);
  });
});

describe('puzzles by hand', () => {
  /** Half of them on each page, so that they run side by side. On a phone, the one with the most kit and the one that comes first. */
  const ids = Object.keys(WAYS);
  it.concurrent.for([['on a computer', ids.slice(0, 6), 1280, 720], ['on a computer too', ids.slice(6), 1280, 720], ['on a phone', ['door', 'alone'], 390, 844], ['on a tablet', ['house'], 820, 1180]] as const)('can be solved by dragging cameras and kit, %s', { timeout: 120_000 }, async ([, some, width, height], t) => {
    const p = await open(t, { ...small, viewport: { width, height } });
    const still = () => until(p, () => window.autofocus.puzzles.canAct && [...window.autofocus.views.values()].every((v) => !v.travel));
    for (const id of some) {
      await p.evaluate((x) => window.autofocus.puzzles.open(x), id);
      await until(p, () => window.autofocus.hud.screen === 'test' && window.autofocus.puzzles.canAct);
      await p.waitForTimeout(900);
      // Every camera in the case can be reached: no kit or panel lies on it.
      await still();
      expect(await p.evaluate(() => window.autofocus.me.units.filter((u: { uid: number }) => { const s = window.tool.unit(u.uid); return document.elementFromPoint(s.x, s.y)?.tagName !== 'CANVAS'; }).map((u: { id: string }) => u.id)), `${id}: covered in the case`).toEqual([]);
      const uid = (cam: string) => p.evaluate((x) => window.autofocus.me.units.find((u: { id: string }) => u.id === x).uid as number, cam);
      for (const [cam, to] of WAYS[id]) {
        await still();
        await drag(p, await unit(p, await uid(cam)), await cell(p, to));
        expect(await p.evaluate((x) => window.autofocus.me.units.find((u: { id: string }) => u.id === x).cell, cam), `${id}: ${cam}`).toBe(to);
      }
      for (const [cam, , ...kit] of WAYS[id]) for (const k of kit) {
        await still();
        const left = await p.evaluate(() => window.autofocus.me.kit.length as number);
        const from = await p.locator(`[data-kit="${await p.evaluate((x) => window.autofocus.me.kit.indexOf(x), k)}"]`).boundingBox();
        // Nothing may lie on it.
        expect(await p.evaluate(([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('[data-kit]')), [from!.x + from!.width / 2, from!.y + from!.height / 2] as const), `${id}: ${k} in reach`).toBe(true);
        await drag(p, { x: from!.x + from!.width / 2, y: from!.y + from!.height / 2 }, await unit(p, await uid(cam)));
        expect(await p.evaluate(() => window.autofocus.me.kit.length), `${id}: ${k} on ${cam}`).toBe(left - 1);
      }
      await act(p, 'puzzle-try');
      if (!await p.evaluate(() => window.autofocus.busy || window.autofocus.hud.screen === 'battle')) await act(p, 'puzzle-try');
      await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle?.steps > 0);
      await p.evaluate(() => { const b = window.autofocus.arena.battle; while (!b.combat.over) b.combat.step(); });
      await act(p, 'end-replay');
      await until(p, () => window.autofocus.puzzles.canAct);
      expect(await p.locator('.desk').textContent(), id).toContain('Solved');
    }
    expect(await p.evaluate(() => window.autofocus.profile.solved.length)).toBe(some.length);
  });
});

describe('keys', () => {
  it.concurrent('can be changed, work at once, are remembered, and go back to normal', async (t) => {
    const p = await open(t, small);
    await p.evaluate(() => window.tool.to(6, { seed: 5 }));
    await shop(p);
    await p.keyboard.press('Escape');
    await act(p, 'keys');
    await p.locator('[data-bind="reroll"]').click();
    await p.keyboard.press('Escape');
    expect(await p.evaluate(() => window.autofocus.settings.keys)).toEqual({});
    await p.locator('[data-bind="reroll"]').click();
    await p.keyboard.press('Enter');
    expect(await p.locator('.bind').textContent()).toContain('always does the same thing');
    await p.keyboard.press('g');
    expect(await p.locator('[data-bind="reroll"]').textContent()).toContain('G');
    await p.evaluate(() => window.autofocus.closeMenu());
    await p.evaluate(() => { window.autofocus.me.gold = 20; window.autofocus.shop.changed(); });
    const slides = () => me(p, (m) => JSON.stringify(m.shop) + m.gold);
    const before = await slides();
    await p.keyboard.press('d');
    expect(await slides()).toBe(before);
    await p.keyboard.press('g');
    await p.waitForFunction((b) => { const m = window.autofocus.me; return JSON.stringify(m.shop) + m.gold !== b; }, before);
    expect(await p.evaluate(() => JSON.parse(localStorage['autofocus.prefs']).keys)).not.toEqual({});
    await p.keyboard.press('Escape');
    await act(p, 'keys');
    await act(p, 'keys-reset');
    expect(await p.evaluate(() => window.autofocus.settings.keys)).toEqual({});
  });
});

describe('photo mode', () => {
  it.concurrent('walks round the table, changes the film, takes a picture and puts everything back', async (t) => {
    const p = await open(t, small);
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    const eye = () => p.evaluate(() => window.autofocus.stage.camera.position.toArray().map((n: number) => Math.round(n * 10) / 10));
    /** Where the camera comes to rest. */
    const rest = async () => {
      for (let was = '', now = ''; ; was = now) {
        now = JSON.stringify(await eye());
        if (now === was) return JSON.parse(now) as number[];
        await p.waitForTimeout(250);
      }
    };
    const before = await rest();
    await p.keyboard.press('Escape');
    await act(p, 'photo');
    await p.waitForSelector('[data-film]');
    await p.mouse.move(600, 300);
    await p.mouse.down();
    await p.mouse.move(820, 340, { steps: 5 });
    await p.mouse.up();
    await p.waitForTimeout(200);
    expect(await eye()).not.toEqual(before);
    await p.locator('[data-film]').nth(1).click();
    expect(await p.locator('[data-film]').nth(1).getAttribute('aria-checked')).toBe('true');
    const prints = () => p.evaluate(() => window.autofocus.prints.length);
    const had = await prints();
    await act(p, 'photo-take');
    await p.waitForFunction((n) => window.autofocus.prints.length > n, had);
    await p.keyboard.press('Escape');
    await until(p, () => !document.querySelector('[data-film]') || !(document.querySelector('[data-film]') as HTMLElement).checkVisibility());
    await until(p, () => window.autofocus.shop.canAct);
    (await rest()).forEach((n, i) => expect(Math.abs(n - before[i])).toBeLessThan(0.3));
  });
});

describe('when something breaks', () => {
  it.concurrent('offers a way back to the run, which goes on where the round began', async (t) => {
    const p = await open(t, small);
    await p.evaluate(() => window.tool.to(6, { seed: 5 }));
    await shop(p);
    const before = await me(p, (m) => JSON.stringify([m.gold, m.hp, m.units.length]));
    // Counted as an error in the page, which here is the point.
    p.removeAllListeners('pageerror');
    p.removeAllListeners('console');
    await p.evaluate(() => { setTimeout(() => { throw new Error('made up'); }, 0); });
    await p.waitForSelector('[data-act="start-over"]');
    expect(await p.locator('.toast').last().textContent()).toContain('Something went wrong');
    await settled(p);
    await act(p, 'start-over');
    await p.waitForFunction(() => window.autofocus?.ready && window.autofocus.game?.round === 6, null, { timeout: 45_000 });
    await shop(p);
    expect(await me(p, (m) => JSON.stringify([m.gold, m.hp, m.units.length]))).toBe(before);
  });
});
