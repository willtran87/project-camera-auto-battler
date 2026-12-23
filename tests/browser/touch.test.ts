import type { Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { open, screen, settled, shop, until, useBrowser } from './play';

useBrowser();

/** How far a finger can be off, up and down and to the sides, and still get the button it was aimed at. */
const taps = (p: Page) => p.evaluate(() => {
  const list: { what: string; wide: number; high: number; taken: number }[] = [];
  for (const e of document.querySelectorAll<HTMLElement>('#hud button, #hud select')) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const b = e.getBoundingClientRect();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    const at = (px: number, py: number) => document.elementFromPoint(px, py)?.closest('button, select') ?? null;
    if (b.width < 2 || x < 0 || y < 0 || x > innerWidth || y > innerHeight || at(x, y) !== e) continue;
    const reach = (dx: number, dy: number) => { let n = 0; while (n < 120 && at(x + dx * (n + 1), y + dy * (n + 1)) === e) n++; return n; };
    // A neighbour that reaches further than it looks must not take anything from what can be seen of this one.
    let taken = 0;
    for (let i = 1; i < 10; i++) for (let j = 1; j < 6; j++) { const o = at(b.x + (b.width * i) / 10, b.y + (b.height * j) / 6); if (o && o !== e) taken++; }
    list.push({ what: e.dataset.act ?? e.className.split(' ')[0] ?? '', wide: reach(1, 0) + reach(-1, 0) + 1, high: reach(0, 1) + reach(0, -1) + 1, taken });
  }
  return list;
});

const PHONES = [['upright', 390, 844, 1, 38, 32, 26], ['upright, small', 360, 740, 1, 34, 30, 24], ['upright, largest text', 390, 844, 1.3, 38, 32, 24], ['sideways', 844, 390, 1, 30, 24, 18]] as const;

it.concurrent.for(PHONES)('can be played with a finger on a phone: %s', { timeout: 90_000 }, async ([, width, height, text, main, often, all], t) => {
  const p = await open(t, { fast: 20, viewport: { width, height }, hasTouch: true, isMobile: true, prefs: { text } });
  const check = async (where: string, needed: Record<string, number>) => {
    await settled(p);
    // Not while the shutter is still in front of it.
    await until(p, () => { const e = document.querySelector('.menu-button, .start [data-act="menu"]'); const b = e?.getBoundingClientRect(); return b && e!.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); });
    const list = await taps(p);
    expect(list.filter((x) => x.taken), `${where}: taken by a neighbour`).toEqual([]);
    expect(list.filter((x) => x.high < all || x.wide < 24), `${where}: too small`).toEqual([]);
    for (const [what, least] of Object.entries(needed)) {
      const these = list.filter((x) => x.what === what);
      expect(these.length, `${where}: ${what}`).toBeGreaterThan(0);
      expect(these.filter((x) => x.high < least), `${where}: ${what}`).toEqual([]);
    }
  };
  await screen(p, 'title');
  await check('title', { new: main, daily: main, special: often, menu: often });
  await p.evaluate(() => window.tool.to(9, { seed: 5 }));
  await shop(p);
  await check('shop', { menu: main, xp: main, reroll: main, lock: often, tape: often - 2 });
  await p.evaluate(() => document.querySelector<HTMLElement>('[data-act="fight"]')!.click());
  await screen(p, 'battle');
  await until(p, () => window.autofocus.arena.battle?.steps > 0);
  await check('battle', { menu: main, skip: main });
  await p.evaluate(() => window.autofocus.toTitle());
  await p.evaluate(() => document.querySelector<HTMLElement>('[data-act="test"]')!.click());
  await screen(p, 'test');
  await check('test table', { menu: main, title: often - 2, 'test-many': often - 2, tape: often - 2 });
});

const WORDS = [['en', 'Tap', 'Click'], ['de', 'Tipp', 'Klick'], ['es', 'Toca', 'Haz clic'], ['fr', 'Appuie', 'Clique']] as const;

it.concurrent.for(WORDS)('has a finger tap where a mouse clicks, and brings up no keyboard unasked: %s', async ([language, tap, click], t) => {
  for (const touch of [true, false]) {
    const p = await open(t, { fast: 20, prefs: { language }, ...(touch ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : {}) });
    await screen(p, 'title');
    await p.evaluate(() => document.querySelector<HTMLElement>('[data-act="howto"]')!.click());
    await p.waitForSelector('#find');
    const said = await p.evaluate(() => document.querySelector<HTMLElement>('.answers')!.innerText);
    expect(said, language).toContain(touch ? tap : click);
    expect(said, language).not.toContain(touch ? click : tap);
    expect(await p.evaluate(() => document.activeElement?.id === 'find'), language).toBe(!touch);
    await p.context().close();
  }
});
