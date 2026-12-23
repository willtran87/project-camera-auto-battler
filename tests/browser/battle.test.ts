import { describe, expect, it } from 'vitest';
import { frames, me, open, screen, shop, until, useBrowser } from './play';

useBrowser();

describe('places', () => {
  it.concurrent('go from the title to every set and the podium without compiling anything on the way', async (t) => {
    const p = await open(t, { viewport: { width: 900, height: 560 } });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    const names = () => p.evaluate(() => window.autofocus.stage.renderer.info.programs.map((x: { cacheKey: string }) => x.cacheKey) as string[]);
    const before = await names();
    for (const set of ['street', 'beach', 'moon', 'studio']) {
      await p.evaluate((s) => window.autofocus.stage.goTo(s, window.autofocus.assets), set);
      await p.waitForFunction((s) => window.autofocus.stage.life.place === s && window.autofocus.stage.mirrors.has(s), set);
      await frames(p);
    }
    await p.evaluate(() => { const a = window.autofocus; a.me.place = 1; a.game.phase = 'over'; a.finishRun(); });
    await until(p, () => window.autofocus.winners.landed);
    await p.waitForTimeout(700);
    await p.click('[data-act="title"]');
    await screen(p, 'title');
    await frames(p, 10);
    expect((await names()).filter((n) => !before.includes(n)).length).toBe(0);
    expect(await p.evaluate(() => window.autofocus.winners.on)).toBe(false);
  });
});

describe('battles', () => {
  it.concurrent.for([0, 1, 2])('shows a prop for every ability without compiling anything on the way (part %i)', async (part, t) => {
    const p = await open(t, { viewport: { width: 900, height: 560 } });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    const r = await p.evaluate((n) => {
      const { units } = window.tool;
      const ids = [...units.UNITS, ...units.WILD].map((u) => u.id).filter((_, i) => i % 3 === n);
      const { programs } = window.autofocus.stage.renderer.info;
      const before = programs.length;
      const none = ids.filter((id) => !window.tool.cast(id, 1.1).peak);
      return { none, compiled: programs.slice(before).map((x: { name: string }) => x.name), shown: ids.length };
    }, part);
    expect(r.shown).toBeGreaterThan(12);
    expect(r.none).toEqual([]);
    expect(r.compiled).toEqual([]);
  });

  it.concurrent('shows a camera\'s numbers, says why you lost, and plays the battle again', async (t) => {
    const p = await open(t, { fast: 6 });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    // Two cameras against a full team.
    await p.evaluate(() => { const a = window.autofocus; for (const u of a.me.units.filter((x: { cell: number | null }) => x.cell !== null).slice(2)) a.me.units.splice(a.me.units.indexOf(u), 1); a.me.units = a.me.units.filter((x: { cell: number | null }) => x.cell !== null); a.shop.changed(); });
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 0);
    expect(await p.evaluate(() => window.autofocus.views.size)).toBe(2);
    const at = await p.evaluate(() => { const b = window.autofocus.arena.battle; return window.autofocus.stage.toScreen(b.views.get(b.combat.fighters.find((f: { team: number; alive: boolean }) => f.team === 1 && f.alive).uid).centre()); });
    await p.mouse.click(at.x, at.y);
    await p.waitForSelector('.card.live .bars');
    expect(await p.locator('.card.live').textContent()).toMatch(/Health.*Exposure.*Dealt/s);
    await p.keyboard.press('Escape');
    expect(await p.locator('.card').isVisible()).toBe(false);
    await p.click('[data-act="skip"]');
    await p.waitForSelector('.banner.show .why');
    const why = await p.locator('.banner .why').textContent();
    await screen(p, 'shop');
    await p.evaluate(() => { const a = window.autofocus; Object.assign(a.me, { kitOffers: [], perkOffers: [], copyOffers: [] }); a.game.market = a.game.assignmentOffer = null; a.shop.nextChoice(); });
    await shop(p);
    await p.click('[data-act="report"]');
    expect(await p.locator('.lobby .why').textContent()).toBe(why);
    const before = await me(p, (m) => JSON.stringify([m.gold, m.hp, m.units]));

    await p.click('[data-act="replay"]');
    await screen(p, 'battle');
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 5);
    await p.keyboard.press(' ');
    const steps = await p.evaluate(() => window.autofocus.arena.battle.steps);
    await p.waitForTimeout(200);
    expect(await p.evaluate(() => window.autofocus.arena.battle.steps)).toBe(steps);
    await p.click('[data-tempo="0.25"]');
    await until(p, () => !window.autofocus.arena.battle.paused);
    // To the end: it stops there instead of settling the round again.
    await p.evaluate(() => { const b = window.autofocus.arena.battle; b.speed = 4; window.tool.run(30); });
    await until(p, () => window.autofocus.arena.battle.paused && window.autofocus.arena.battle.finished);
    expect(await p.evaluate(() => window.autofocus.arena.battle.combat.winner)).toBe(1);
    await p.click('[data-act="end-replay"]');
    await shop(p);
    expect(await me(p, (m) => JSON.stringify([m.gold, m.hp, m.units]))).toBe(before);
  });

  it.concurrent('get ready to be drawn behind the closed shutter once, and leave nothing behind', async (t) => {
    const p = await open(t, { viewport: { width: 900, height: 560 } });
    await p.evaluate(() => {
      const seen: { shut: boolean; pieces: number; loose: number; pictures: number }[] = [];
      Object.assign(window, { seen });
      new MutationObserver((list) => {
        for (const { addedNodes } of list) for (const n of addedNodes) if (n instanceof HTMLElement && n.matches('.rehearsal')) seen.push({
          shut: document.querySelector('.iris')!.classList.contains('closed') && n.inert,
          pieces: n.querySelectorAll('.sheet, .card, .banner, .plate, .float').length,
          // Nothing in it may be mistaken for the real thing by the game or by a key.
          loose: [...n.querySelectorAll('*')].filter((e) => e.id || [...e.attributes].some((a) => a.name.startsWith('data-'))).length,
          pictures: new Set([...n.querySelectorAll('img')].map((i) => i.src)).size,
        });
      }).observe(document.getElementById('hud')!, { childList: true, subtree: true });
    });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    for (let i = 0; i < 2; i++) {
      await p.evaluate(() => void window.autofocus.arena.fight(true));
      await screen(p, 'battle');
      await until(p, () => !window.autofocus.busy);
      expect(await p.locator('.rehearsal').count()).toBe(0);
      if (i) break;
      await p.evaluate(() => window.tool.to(10, { seed: 44 }));
      await shop(p);
    }
    const seen = await p.evaluate(() => (window as unknown as { seen: { shut: boolean; pieces: number; loose: number; pictures: number }[] }).seen);
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ shut: true, loose: 0, pictures: 1 });
    expect(seen[0].pieces).toBeGreaterThan(7);
  });
});
