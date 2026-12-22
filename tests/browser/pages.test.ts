import { describe, expect, it } from 'vitest';
import { cell, drag, frames, load, me, open, screen, settled, shop, unit, until, useBrowser } from './play';

useBrowser();

/** What is on show besides the title's own cameras, which are different ones every time, and how many shader programs there are. */
const state = () => (window.autofocus.title.clear(), { shown: window.autofocus.stage.cameras.instances as number, programs: window.autofocus.stage.renderer.info.programs.length as number });

describe('starting up', () => {
  it.concurrent('never goes back in time, however long the first picture takes', async (t) => {
    const p = await open(t, { viewport: { width: 700, height: 450 } });
    // The time of every picture lies seconds before the moment it is drawn, as on a very busy computer.
    await p.addInitScript(() => {
      const next = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = (f) => next((now) => f(now - 4000));
    });
    await load(p);
    const seen = await p.evaluate(() => ({ grid: window.autofocus.stage.homeMat.opacity as number, soft: window.autofocus.stage.soft.amount as number }));
    expect(seen.grid).toBeGreaterThanOrEqual(0);
    expect(seen.grid).toBeLessThanOrEqual(0.2);
    expect(seen.soft).toBeGreaterThanOrEqual(0);
  });
});

describe('meet the cameras', () => {
  it.concurrent('filters, sorts, turns and shows off every camera, and tidies up after itself', async (t) => {
    const p = await open(t, { viewport: { width: 1200, height: 750 } });
    // The effects compile while the title is up.
    await until(p, () => window.autofocus.ready);
    const before = await p.evaluate(state);
    await p.click('[data-act="guide"]');
    await until(p, () => window.autofocus.catalogue.stand.on);
    const names = () => p.locator('.shelf button span').allTextContents();
    const total = await p.evaluate(() => window.tool.units.UNITS.length);
    expect((await names()).length).toBe(total);
    await p.click('.sift [data-cost="5"]');
    expect((await names()).length).toBeLessThan(total);
    expect(await p.locator('.specimen header p').textContent()).toBe('5 gold');
    await p.selectOption('[data-sift="sort"]', 'hp');
    const hp = (await p.locator('.shelf small').allTextContents()).map(Number);
    expect(hp).toEqual([...hp].sort((a, b) => b - a));
    // Look for a trait that nothing at this price has.
    const none = await p.evaluate(() => {
      const of = (u: { brand: string | null; classes: readonly string[] }) => [u.brand, ...u.classes];
      const list = window.tool.units.UNITS;
      return [...new Set(list.flatMap(of))].find((x) => x && !list.some((u) => u.cost === 5 && of(u).includes(x)))!;
    });
    await p.selectOption('[data-sift="trait"]', none);
    await p.click('[data-act="sift-all"]');
    expect((await names()).length).toBe(total);
    await p.click('[data-guide="aewon"]');
    await p.click('.specimen [data-star="3"]');
    expect(await p.evaluate(() => { const c = window.autofocus.catalogue; return [c.stand.id, c.stand.star]; })).toEqual(['aewon', 3]);
    const yaw = await p.evaluate(() => window.autofocus.catalogue.stand.yaw);
    for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight');
    expect(Math.abs(await p.evaluate(() => window.autofocus.catalogue.stand.yaw) - yaw)).toBeGreaterThan(0.2);
    // Every camera does both of its tricks, with time run on by hand.
    const dull = await p.evaluate(() => {
      const { catalogue: c, stage } = window.autofocus;
      const { tool } = window;
      stage.renderer.setAnimationLoop(null);
      return tool.units.UNITS.map((u) => u.id).filter((id) => {
        c.look(id, 1);
        c.stand.attack();
        tool.run(1.5);
        c.stand.ability();
        let peak = 0;
        for (let i = 0; i < 25; i++) { tool.run(0.1); peak = Math.max(peak, stage.shows.count); }
        return !peak;
      });
    });
    expect(dull).toEqual([]);
    await p.keyboard.press('Escape');
    await p.evaluate(() => window.tool.run(3));
    expect(await p.evaluate(state)).toEqual(before);
    expect(await p.evaluate(() => window.autofocus.catalogue.stand.on)).toBe(false);
  });
});

describe('the test table', () => {
  it.concurrent('sets two teams up, counts, fights, and remembers them', async (t) => {
    const p = await open(t, { fast: 6 });
    await p.click('[data-act="test"]');
    await until(p, () => window.autofocus.test.canAct);
    await settled(p);
    const sizes = () => p.evaluate(() => [0, 1].map((s) => window.autofocus.test.team(s).length));
    expect(await sizes()).toEqual([7, 7]);
    await p.click('[data-add="1"]');
    await p.click('.shelf [data-guide="zero12"]');
    await p.click('[data-act="test-back"]');
    expect(await sizes()).toEqual([7, 8]);
    await p.click('[data-everyone="12"]');
    expect(await p.evaluate(() => window.autofocus.test.team(1).every((u: { star: number }) => u.star === 2))).toBe(true);

    // One camera gets kit, a star, and another place.
    const uid = await p.evaluate(() => window.autofocus.test.team(0)[0].uid as number);
    const find = () => p.evaluate((id) => ({ ...window.autofocus.test.unit(id) }), uid);
    await p.waitForTimeout(500);
    const at = await unit(p, uid);
    await p.mouse.click(at.x, at.y);
    await p.click('.card [data-star="3"]');
    await p.click('.card [data-act="test-kit"]');
    for (let i = 0; i < 4; i++) await p.locator('[data-wear][aria-pressed="false"]').nth(i).click();
    expect((await find()).items.length).toBe(3);
    await p.click('[data-act="test-back"]');
    await p.keyboard.press('Escape');
    const free = await p.evaluate(() => Array.from({ length: 48 }, (_, c) => c).find((c) => c % 8 < 4 && !window.autofocus.test.unitAt({ cell: c }))!);
    await p.waitForTimeout(300);
    await drag(p, await unit(p, uid), await cell(p, free));
    expect(await find()).toMatchObject({ cell: free, star: 3 });

    await p.selectOption('[data-team="1"]', 'copy');
    expect(await sizes()).toEqual([7, 7]);
    // Exactly the same team, turned round.
    expect(await p.evaluate(() => { const [a, b] = [0, 1].map((s) => window.autofocus.test.specs(s).map((u: { id: string; star: number; cell: number; items: string[] }) => [u.id, u.star, u.cell, u.items.join()].join()).sort()); return a.join(';') === b.join(';'); })).toBe(true);

    await p.click('[data-act="test-many"]');
    await p.waitForFunction(() => /The left team wins \d+ of 40/.test(document.querySelector('.desk [role="status"]')!.textContent!), null, { timeout: 40_000 });
    const [, left, right] = (await p.locator('.desk [role="status"]').textContent())!.match(/wins (\d+) of 40, the right team (\d+)/)!;
    expect(+left + +right).toBeLessThanOrEqual(40);
    // The same teams, so neither may win nearly every time.
    expect(Math.min(+left, +right)).toBeGreaterThan(6);

    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle?.steps > 0);
    await p.evaluate(() => { while (!window.autofocus.arena.battle?.combat.over) window.tool.run(1); });
    await p.waitForFunction(() => document.getElementById('hud')!.dataset.screen === 'test' || document.querySelector('[data-act="end-replay"]'), null, { timeout: 15_000 });
    if (await p.evaluate(() => document.getElementById('hud')!.dataset.screen) !== 'test') await p.click('[data-act="end-replay"]');
    await screen(p, 'test');
    await until(p, () => window.autofocus.test.canAct);
    expect(await p.locator('.desk [role="status"]').textContent()).toMatch(/team won in \d+ seconds|left standing/);
    await p.click('[data-act="title"]');
    await screen(p, 'title');

    await load(p);
    await p.click('[data-act="test"]');
    await until(p, () => window.autofocus.test.canAct);
    expect(await sizes()).toEqual([7, 7]);
    expect(await p.evaluate((c) => window.autofocus.test.unitAt({ cell: c }).items.length, free)).toBe(3);
  });
});

describe('the table without a mouse', () => {
  it.concurrent('buys, places, swaps, equips, sells and starts a battle with the keyboard alone', async (t) => {
    const p = await open(t);
    await p.locator('[data-act="new"]').focus();
    await p.keyboard.press('Enter');
    await shop(p);
    await settled(p);
    const said = async () => (await p.locator('.aloud[role="log"] span').last().textContent())!.trim();
    await p.keyboard.press('1');
    await p.keyboard.press('2');
    const uids = await me(p, (m) => m.units.map((u: { uid: number }) => u.uid));
    expect(uids.length).toBe(2);
    await p.waitForTimeout(300);
    // The frame starts on a camera, here the first one in the case.
    await p.keyboard.press('ArrowUp');
    expect(await said()).toMatch(/^Case, place 1\. .+, 1 star\.$/);
    await p.keyboard.press('Enter');
    expect(await said()).toMatch(/^Picked up the /);
    await p.keyboard.press('ArrowUp');
    await p.keyboard.press('ArrowUp');
    await frames(p, 20);
    // It is carried along above the table.
    expect(await p.evaluate((u) => window.autofocus.views.get(u).root.position.y, uids[0])).toBeGreaterThan(0.3);
    await p.keyboard.press('Enter');
    expect(await said()).toMatch(/^Put the .+ down\. Row \d, column \d\.$/);
    const placed = await me(p, (m) => m.units[0].cell);
    expect(placed).not.toBe(null);
    // Pick it up again, but think better of it.
    await p.keyboard.press('Enter');
    await p.keyboard.press('ArrowLeft');
    await p.keyboard.press('Escape');
    expect(await me(p, (m) => m.units[0].cell)).toBe(placed);

    await p.evaluate(() => { Object.assign(window.autofocus.me, { kit: [window.tool.items.PRO_ITEMS[0].from![0]] }); window.autofocus.shop.changed(); });
    await p.locator('[data-kit="0"]').focus();
    await p.keyboard.press('Enter');
    await p.keyboard.press('Enter');
    expect(await me(p, (m) => m.units.map((u: { items: string[] }) => u.items.length))).toEqual([1, 0]);

    await p.evaluate((c) => { window.autofocus.cursor.at = { cell: c }; }, placed as number);
    await p.keyboard.press('e');
    expect(await me(p, (m) => m.units.length)).toBe(1);
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await until(p, () => window.autofocus.cursor.frame === null);
  });
});
