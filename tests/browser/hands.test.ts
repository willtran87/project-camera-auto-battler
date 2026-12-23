import { describe, expect, it } from 'vitest';
import { cell, drag, frames, load, me, open, screen, settled, shop, unit, until, useBrowser } from './play';
import type { Spot } from './play';

useBrowser();

describe('mouse and keyboard', () => {
  it.concurrent('buys, places, equips, combines kit, sells and takes it back', async (t) => {
    const p = await open(t);
    await p.click('[data-act="new"]');
    await shop(p);
    await settled(p);
    await p.locator('.slide[data-buy]').first().click();
    await p.keyboard.press('2');
    const [first] = await me(p, (m) => m.units.map((u: { uid: number }) => u.uid));
    expect(await me(p, (m) => m.units.length)).toBe(2);
    await p.waitForTimeout(300);
    await drag(p, await unit(p, first), await cell(p, 19));
    expect(await me(p, (m) => m.units[0].cell)).toBe(19);
    await p.waitForTimeout(400);

    const pro = await p.evaluate(() => { const i = window.tool.items.PRO_ITEMS[0]; Object.assign(window.autofocus.me, { kit: [...i.from!], gold: 30 }); window.autofocus.shop.changed(); return i.id as string; });
    // The table makes room for the hint about it.
    await p.waitForTimeout(700);
    const kit = async () => { const b = (await p.locator('[data-kit="0"]').boundingBox())!; return { x: b.x + 20, y: b.y + 20 }; };
    await drag(p, await kit(), await unit(p, first));
    expect(await me(p, (m) => m.units[0].items.length)).toBe(1);
    const [a, b] = [await kit(), await unit(p, first)];
    await p.mouse.move(a.x, a.y);
    await p.mouse.down();
    await p.mouse.move(b.x, b.y, { steps: 5 });
    expect(await p.locator('.ghost span').textContent()).toMatch(/^Makes an? /);
    await p.mouse.up();
    expect(await me(p, (m) => m.units[0].items.join())).toBe(pro);

    // The hint is gone, but the table stays where the hand is.
    await p.waitForTimeout(700);
    const now = await unit(p, first);
    expect(Math.hypot(now.x - b.x, now.y - b.y)).toBeLessThan(6);
    const before = await me(p, (m) => JSON.stringify([m.gold, m.units]));
    await p.mouse.move(b.x, b.y);
    await p.keyboard.press('e');
    expect(await me(p, (m) => m.units.length)).toBe(1);
    await p.keyboard.press('z');
    expect(await me(p, (m) => JSON.stringify([m.gold, m.units]))).toBe(before);
  });

  it.concurrent('starts with Space whatever has focus, pauses, resumes, and picks up where it left off', async (t) => {
    const p = await open(t);
    await p.evaluate(() => window.tool.to(5, { seed: 44 }));
    await until(p, () => window.autofocus.shop.canAct);
    const gold = await me(p, (m) => m.gold);
    await p.focus('[data-act="reroll"]');
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    expect(await me(p, (m) => m.gold)).toBe(gold);
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 0);
    await p.keyboard.press('Escape');
    const steps = await p.evaluate(() => window.autofocus.arena.battle.steps);
    await p.waitForTimeout(300);
    expect(await p.evaluate(() => window.autofocus.arena.battle.steps)).toBe(steps);
    await p.keyboard.press('Escape');
    await p.waitForFunction((n) => window.autofocus.arena.battle.steps > n, steps, { timeout: 10_000 });
    await p.click('[data-act="skip"]');
    await p.waitForTimeout(300);
    for (let i = 0; i < 20 && await p.evaluate(() => document.getElementById('hud')!.dataset.screen) === 'battle'; i++) {
      // Not Space, which would start the next battle if the shop appeared just now.
      await p.keyboard.press('Enter');
      await p.waitForTimeout(200);
    }
    await screen(p, 'shop');
    const round = await p.evaluate(() => window.autofocus.game.round);
    await load(p);
    await p.click('[data-act="continue"]');
    await screen(p, 'shop');
    expect(await p.evaluate(() => window.autofocus.game.round)).toBe(round);
  });
});

describe('controller', () => {
  it.concurrent('buys, drags and starts the battle', async (t) => {
    const p = await open(t);
    await p.evaluate(() => {
      const pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      Object.assign(window, { fake: pad });
      navigator.getGamepads = () => [pad] as unknown as Gamepad[];
    });
    const go = (x: number, y: number) => p.waitForFunction(([tx, ty]) => {
      const { pad } = window.autofocus;
      const [dx, dy] = [tx - pad.x, ty - pad.y];
      const r = Math.hypot(dx, dy);
      const s = r < 9 ? 0 : Math.min(1, 0.32 + r / 500) / r;
      (window as any).fake.axes = [dx * s, dy * s];
      return r < 9;
    }, [x, y], { polling: 'raf', timeout: 15_000 });
    const hold = (n: number, on: boolean) => p.evaluate(([i, v]) => { (window as any).fake.buttons[i as number].pressed = v; }, [n, on] as const);
    const press = async (n: number) => { await hold(n, true); await frames(p); await hold(n, false); await frames(p); };
    const over = async (s: string) => { const b = (await p.locator(s).first().boundingBox())!; await go(b.x + b.width / 2, b.y + b.height / 2); };
    await over('[data-act="new"]');
    await press(0);
    await shop(p);
    await settled(p);
    await over('.slide[data-buy]');
    await press(0);
    await until(p, () => window.autofocus.me.units.length > 0);
    const [uid] = await me(p, (m) => m.units.map((u: { uid: number }) => u.uid));
    expect(uid).toBeDefined();
    await p.waitForTimeout(400);
    const from = await unit(p, uid);
    await go(from.x, from.y);
    await hold(0, true);
    await frames(p);
    const to = await cell(p, 11);
    await go(to.x, to.y);
    await hold(0, false);
    await until(p, () => window.autofocus.me.units[0].cell === 11);
    await press(9);
    await screen(p, 'battle');
  });
});

describe('touch', () => {
  it.concurrent('shows details on a long press, buys on a tap and drags', async (t) => {
    const p = await open(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await p.tap('[data-act="new"]');
    await shop(p);
    await settled(p);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: Spot[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const b = (await p.locator('.slide[data-buy]').first().boundingBox())!;
    await touch('touchStart', [{ x: b.x + b.width / 2, y: b.y + 40 }]);
    await p.waitForSelector('.card:not([hidden])');
    await touch('touchEnd', []);
    await p.waitForTimeout(150);
    expect(await me(p, (m) => m.units.length)).toBe(0);
    await p.tap('.slide[data-buy]');
    const [uid] = await me(p, (m) => m.units.map((u: { uid: number }) => u.uid));
    expect(uid).toBeDefined();
    await p.waitForTimeout(400);
    const [from, to] = [await unit(p, uid), await cell(p, 27)];
    await touch('touchStart', [from]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 }]);
    await touch('touchEnd', []);
    await until(p, () => window.autofocus.me.units[0].cell === 27);
  });

  it.concurrent('never buys after a long press, not even a slide that is still being dealt', async (t) => {
    const p = await open(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await p.tap('[data-act="new"]');
    await shop(p);
    await settled(p);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type: 'touchStart' | 'touchEnd', touchPoints: Spot[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    const b = (await p.locator('.slide[data-buy]').last().boundingBox())!;
    for (const [wait, cards] of [[600, 0], [2500, 1]] as const) {
      // Dealt ten times as slowly, so that the finger is there before the slide is.
      await p.evaluate(() => {
        const a = window.autofocus;
        a.me.gold = 50;
        a.act('reroll');
        for (const s of document.querySelectorAll('.slide')) for (const x of s.getAnimations()) x.updatePlaybackRate(0.25);
      });
      await touch('touchStart', [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }]);
      await p.waitForTimeout(wait);
      expect(await p.locator('.card:not([hidden])').count(), `card after ${wait} ms`).toBe(cards);
      await touch('touchEnd', []);
      await p.waitForTimeout(150);
      expect(await me(p, (m) => m.units.length), `bought after ${wait} ms`).toBe(0);
      await settled(p);
    }
  });
});
