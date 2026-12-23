import type { Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { open, screen, settled, shop, until, useBrowser } from './play';

useBrowser();

const SCREENS = { desktop: [1366, 768], 'small desktop': [1024, 700], 'phone upright': [390, 844], 'small phone upright': [360, 740], 'phone sideways': [844, 390], 'tablet upright': [820, 1180] } as const;

/** Text that hangs over the edge of the screen or of its button, and buttons that lie on top of each other. */
const wrong = () => {
  const bad = new Set<string>();
  const shown = (e: Element) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !e.closest('script, style, .aloud, [aria-hidden="true"], .rehearsal');
  const scrolls = (e: Element | null, way: 'overflowX' | 'overflowY' = 'overflowX'): boolean => Boolean(e) && (/auto|scroll/.test(getComputedStyle(e!)[way]) || scrolls(e!.parentElement, way));
  const walk = document.createTreeWalker(document.getElementById('hud')!, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const n = walk.currentNode as Text;
    const e = n.parentElement!;
    if (!n.data.trim() || !shown(e)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const b = range.getBoundingClientRect();
    if (b.width < 2 || b.height < 2) continue;
    if ((b.right > innerWidth + 1 || b.left < -1) && !scrolls(e)) bad.add(`off the screen: ${n.data.trim()}`);
    // The line of a headline is taller than its letters.
    if ((b.bottom > innerHeight + 2 || b.top < -2) && !e.closest('h1') && !scrolls(e, 'overflowY')) bad.add(`below or above the screen: ${n.data.trim()}`);
    const q = e.closest('button')?.getBoundingClientRect();
    if (q && (b.right > q.right + 2 || b.left < q.left - 2 || b.bottom > q.bottom + 3 || b.top < q.top - 3)) bad.add(`outside its button: ${n.data.trim()}`);
  }
  const buttons = [...document.querySelectorAll('.light-table button, .start button')].filter(shown).map((e) => ({ e, b: e.getBoundingClientRect() }));
  // Slides are a little askew, so their corners may touch.
  for (const [i, x] of buttons.entries()) for (const y of buttons.slice(i + 1)) if (Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 5 && Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 5) bad.add(`on top of each other: ${x.e.textContent!.trim()} / ${y.e.textContent!.trim()}`);
  return [...bad];
};

it.concurrent.for(['en', 'de', 'es', 'fr'])('fits on every screen, whatever the size of the text: %s', { timeout: 120_000 }, async (language, t) => {
  const p = await open(t, { fast: 20, prefs: { language } });
  const found: string[] = [];
  const everywhere = async (what: string) => {
    for (const [name, [width, height]] of Object.entries(SCREENS)) for (const text of [1, 1.15, 1.3] as const) {
      await p.setViewportSize({ width, height });
      await p.evaluate((n) => { const a = window.autofocus; a.settings.text = n; a.applySettings(); }, text);
      // Phones have no keys to name.
      await p.evaluate((phone) => document.body.classList.toggle('no-keys', phone), name.startsWith('phone') || name.startsWith('small phone'));
      await p.waitForTimeout(60);
      await settled(p);
      found.push(...(await p.evaluate(wrong)).map((x) => `${what}, ${name}, text ${text}: ${x}`));
    }
  };
  await p.addStyleTag({ content: '.no-keys :is(kbd, .keys, .with-key) { display: none; }' });
  await screen(p, 'title');
  await everywhere('title');
  for (const page of ['special', 'puzzles', 'menu']) {
    await p.evaluate((x) => document.querySelector<HTMLElement>(`[data-act="${x}"]`)!.click(), page);
    await everywhere(page);
    if (page === 'menu') {
      // On a computer, all the settings can be seen at once.
      await p.setViewportSize({ width: 1366, height: 768 });
      await p.evaluate(() => { const a = window.autofocus; a.settings.text = 1; a.applySettings(); });
      expect(await p.evaluate(() => { const s = document.querySelector('.sheet.menu')!; return s.scrollHeight - s.clientHeight; })).toBeLessThanOrEqual(0);
    }
    await p.evaluate(() => window.autofocus.toTitle());
  }
  await p.setViewportSize({ width: 1366, height: 768 });
  // As full as it gets: all five prices, a goal, perks, and too little gold for some of it.
  await p.evaluate(() => window.tool.to(17, { seed: 5 }));
  await shop(p);
  await p.evaluate(() => { const a = window.autofocus; Object.assign(a.me, { level: 9, gold: 25 }); a.shop.changed(); });
  await everywhere('shop');
  expect(found).toEqual([]);
});

it.concurrent('shows the whole camera on every slide, and both teams side by side on a phone', async (t) => {
  const p = await open(t);
  await p.evaluate(() => window.tool.to(9, { seed: 4 }));
  await shop(p);
  for (const [name, [width, height]] of Object.entries(SCREENS)) {
    await p.setViewportSize({ width, height });
    await settled(p);
    // A camera fills about four fifths of its picture, in the middle.
    const cut = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.light-table .slide:not(.gone)')].map((s) => {
      const [box, img] = [s.querySelector('.window')!, s.querySelector('.window > img')!].map((e) => e.getBoundingClientRect());
      const side = Math.min(img.width, img.height);
      return Math.max(side * 0.81 - box.width, side * 0.77 - box.height, Math.abs(img.x + img.width / 2 - box.x - box.width / 2) - 1);
    }));
    expect(Math.max(...cut), name).toBeLessThanOrEqual(0);
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await settled(p);
  await p.keyboard.press(' ');
  await screen(p, 'battle');
  await p.waitForSelector('.report.team1 li');
  const at = await p.evaluate(() => ['.measures', '.report.team0', '.report.team1'].map((q) => { const { x, y, width } = document.querySelector(`.lobby ${q}`)!.getBoundingClientRect(); return { x, y, width }; }));
  const [measures, ours, theirs] = at;
  expect(ours.y).toBeCloseTo(theirs.y, 0);
  expect(ours.width).toBeCloseTo(theirs.width, 0);
  expect(measures.y).toBeLessThan(ours.y);
  expect(measures.width).toBeGreaterThan(ours.width * 1.9);
});

it.concurrent('keeps the dot on every i, at every size and weight of small text', async (t) => {
  const p = await open(t);
  const sizes = Array.from({ length: 25 }, (_, i) => 10 + i * 0.25);
  const weights = [400, 500, 600, 700];
  await p.evaluate(async ([sizes, weights]) => {
    const page = document.createElement('div');
    page.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#fff;color:#000;font-family:"Barlow Semi Condensed"';
    page.innerHTML = weights.map((w, r) => sizes.map((s, c) => `<span style="position:absolute;line-height:1;font-weight:${w};font-size:${s}px;left:${c * 24}px;top:${r * 40 + 4}px">i</span>`).join('')).join('');
    document.body.append(page);
    await Promise.all(weights.map((w) => document.fonts.load(`${w} 13px "Barlow Semi Condensed"`)));
  }, [sizes, weights] as const);
  const png = (await p.screenshot({ clip: { x: 0, y: 0, width: sizes.length * 24, height: weights.length * 40 } })).toString('base64');
  // How light the gap between dot and stem is: 0 is as dark as the letter, 1 is white.
  const gaps = await p.evaluate(async ([png, sizes, weights]) => {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    const g = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d', { willReadFrequently: true })!;
    g.drawImage(image, 0, 0);
    return weights.flatMap((w, r) => sizes.map((s, c) => {
      const { data } = g.getImageData(c * 24, r * 40, 24, 40);
      const ink = Array.from({ length: 40 }, (_, y) => Array.from({ length: 24 }, (_, x) => 255 - data[(y * 24 + x) * 4 + 1]).reduce((a, b) => a + b));
      const most = Math.max(...ink);
      const top = ink.findIndex((v) => v > most * 0.35);
      const end = ink.findLastIndex((v) => v > most * 0.35);
      return { what: `${w} at ${s}px`, gap: 1 - Math.min(...ink.slice(top + 1, top + 1 + Math.ceil((end - top) / 2))) / most };
    }));
  }, [png, sizes, weights] as const);
  expect(gaps.length).toBe(sizes.length * weights.length);
  expect(gaps.filter((x) => x.gap < 0.3)).toEqual([]);
});

it.concurrent('keeps the parts of an upright phone out of each other\'s way, whatever the size of the text', async (t) => {
  const p = await open(t, { viewport: { width: 390, height: 844 } });
  await p.evaluate(() => window.tool.to(9, { seed: 5 }));
  await shop(p);
  for (const text of [1, 1.15, 1.3] as const) {
    await p.evaluate((n) => { const a = window.autofocus; a.settings.text = n; a.applySettings(); }, text);
    await settled(p);
    const found = await p.evaluate(() => {
      const box = (e: Element) => e.getBoundingClientRect();
      const clash = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      const losses = [...document.querySelectorAll('.lobby .who em')];
      return {
        losses: losses.length,
        over: losses.filter((e) => { const b = e.closest('button')!; return clash(box(e), box(b.querySelector('img')!)) || clash(box(e), box(b.querySelector('b')!)) || box(e).right > box(b).right + 1; }).length,
        flag: clash(box(document.querySelector('.lobby .flag')!), box(document.querySelector('.notes')!)),
        // The card above the table hides nothing that belongs to a camera.
        kit: [...document.querySelectorAll('.plate .top > *')].filter((e) => [...document.querySelectorAll('.notes > *')].some((n) => clash(box(e), box(n)))).length,
        room: innerHeight - box(document.querySelector('.goal')!).bottom,
      };
    });
    expect(found.losses, `text ${text}`).toBeGreaterThan(0);
    expect(found, `text ${text}`).toMatchObject({ over: 0, flag: false, kit: 0 });
    expect(found.room, `text ${text}`).toBeGreaterThan(5);
  }
  // In a battle, a health bar is narrower than the place of a camera.
  await p.evaluate(() => { const a = window.autofocus; a.settings.text = 1; a.applySettings(); });
  await p.keyboard.press(' ');
  await screen(p, 'battle');
  await p.waitForSelector('.plate.battle');
  // The places are only as wide as they will be once the table has come to rest.
  await still(p);
  const [bar, place] = await p.evaluate(() => [document.querySelector('.plate.battle .hp')!.getBoundingClientRect().width, Math.abs(window.tool.cell(1).x - window.tool.cell(0).x)]);
  expect(bar).toBeGreaterThan(20);
  expect(bar).toBeLessThan(place * 0.95);
});

it.concurrent.for(['en', 'de', 'es', 'fr'].flatMap((l) => [[l, 'lost'], [l, 'won']] as const))('has all buttons at the end of a run in one line: %s, %s', async ([language, how], t) => {
  const p = await open(t, { prefs: { language }, viewport: { width: 1280, height: 720 } });
  await p.evaluate(async (won) => {
    const { round } = window.tool;
    await window.tool.to(14, { seed: 5 });
    const app = window.autofocus;
    while (app.game!.phase !== 'over') {
      window.tool.choose(app.game!);
      for (const x of app.game!.players) x.hp = Math.min(x.hp, x.human === won ? 100 : 1);
      if (won) app.me.hp = 100;
      round.resolveRound(app.game!, round.beginBattles(app.game!));
    }
    app.showResults();
  }, how === 'won');
  await p.waitForSelector('.results .go button');
  await settled(p);
  const tops = await p.evaluate(() => [...document.querySelectorAll('.results .go button')].map((b) => Math.round(b.getBoundingClientRect().top)));
  // Keep shooting is only for who won.
  expect(tops.length).toBe(how === 'won' ? 5 : 4);
  expect(new Set(tops).size).toBe(1);
});

/** Which of these lie on top of which others, by more than a hair. */
const on = (p: Page, these: string, those: string) => p.evaluate(([a, b]) => {
  const all = (q: string) => [...document.querySelectorAll(q)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => ({ e, b: e.getBoundingClientRect() })).filter((x) => x.b.width > 2);
  const bad: string[] = [];
  for (const x of all(a)) for (const y of all(b)) if (Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left) > 2 && Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top) > 2) bad.push(`${x.e.className || x.e.textContent} on ${y.e.className || y.e.textContent}`);
  return bad;
}, [these, those] as const);

/** Until the table has come to rest, and the stars over the cameras with it. */
const still = async (p: Page) => {
  await until(p, () => { const { stage } = window.autofocus; return stage.eye.distanceTo(stage.eyeGoal) < 0.03 && stage.look.distanceTo(stage.lookGoal) < 0.03; });
  await p.waitForTimeout(1200);
};

const PLACES = [['phone', 390, 844, 1], ['small phone', 360, 740, 1], ['tablet', 820, 1180, 1], ['phone, largest text', 390, 844, 1.3], ['tablet, largest text', 820, 1180, 1.3], ['phone sideways', 844, 390, 1], ['desktop', 1366, 768, 1], ['desktop, largest text', 1366, 768, 1.3]] as const;

it.concurrent.for(PLACES)('covers no camera with hints or cards, and no result with what you earned: %s', async ([name, width, height, text], t) => {
  const p = await open(t, { viewport: { width, height }, prefs: { text } });
  await p.evaluate(() => window.tool.to(17, { seed: 5 }));
  await shop(p);
  // Late, with an assignment, perks and a camera with three pieces of kit in the last row.
  await p.evaluate(() => {
    const a = window.autofocus;
    const u = a.me.units.find((x: { cell: number | null }) => x.cell !== null);
    Object.assign(u, { items: ['grip', 'uvfilter', 'strap'], cell: 1 });
    a.shop.changed();
  });
  await still(p);
  expect(await on(p, '.notes > *, .tip, .lcd[data-el]', '.plate .top > *'), 'late').toEqual([]);
  // With kit to hand out there is a hint as well. The table makes room for it by itself.
  await p.evaluate(() => { const a = window.autofocus; a.game.round = 4; a.me.kit = ['grip', 'strap']; a.shop.changed(); });
  await still(p);
  // All of it on the screen, in a few lines at most.
  expect(await p.evaluate(() => { const e = document.querySelector('.tip')!; const b = e.getBoundingClientRect(); const line = parseFloat(getComputedStyle(e).lineHeight) || 20; return [e.textContent!.includes('kit'), b.left >= 0, b.right <= innerWidth, b.height < line * 4.5]; }), 'hint in sight').toEqual([true, true, true, true]);
  expect(await on(p, '.notes > *, .tip, .lcd[data-el], .kit > *', '.plate .top > *'), 'with a hint').toEqual([]);
  expect(await on(p, '.tip', '.notes > *, .kit > *'), 'hint').toEqual([]);
  expect(await on(p, '.tip, .kit > *', '.lcd[data-el], .traits > *, .light-table'), 'hint, kit and panels').toEqual([]);
  // Nothing runs off the bottom of the screen.
  expect(await p.evaluate(() => [...document.querySelectorAll('.light-table button, .light-table .lcd')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().bottom > innerHeight + 1).map((e) => e.textContent)), 'cut off').toEqual([]);
  // More kit in the same round, as when a camera is sold: still nothing on top of anything else.
  for (const kit of [['grip', 'strap', 'uvfilter'], ['grip', 'strap', 'uvfilter', 'nifty', 'cloth', 'tripod'], ['grip'], []]) {
    await p.evaluate((k) => { const a = window.autofocus; a.me.kit = k; a.shop.changed(); }, kit);
    await still(p);
    expect(await on(p, '.tip, .kit > *', '.lcd[data-el], .traits > *, .light-table'), `${kit.length} pieces and panels`).toEqual([]);
    expect(await on(p, '.tip', '.kit > *, .plate .top > *'), `hint and ${kit.length} pieces`).toEqual([]);
    // The first of the traits stands right beside the kit, or at the edge again.
    if (height > width && text > 1) expect(await p.evaluate(() => { const right = Math.max(0, ...[...document.querySelectorAll('.kit > *')].map((e) => e.getBoundingClientRect().right)); return document.querySelector('.traits > *')!.getBoundingClientRect().left - right; })).toBeLessThan(24);
  }
  // The end of a battle, with two achievements at once. Kit left over would be asked about first.
  await p.evaluate(() => { const a = window.autofocus; a.game.round = 17; a.me.kit = []; a.shop.changed(); });
  await p.keyboard.press(' ');
  await screen(p, 'battle');
  await until(p, () => window.autofocus.arena.battle?.steps > 0);
  // Everybody's damage is in sight at once.
  const hidden = await p.evaluate(() => [...document.querySelectorAll('.lobby .report')].map((r) => r.scrollHeight - r.clientHeight));
  expect(hidden.length).toBe(2);
  if (height > width) expect(Math.max(...hidden)).toBeLessThanOrEqual(1);
  await p.evaluate(() => {
    const { hud } = window.autofocus;
    hud.banner('Nailed it', 'You beat Darkroom Dot.', 'won', Object.assign(document.createElement('canvas'), { width: 480, height: 320 }));
    hud.award('First exposure', 'Win a battle. You can now use the tan leather strap.');
    hud.award('Better together', 'Combine two pieces of kit.');
  });
  await p.evaluate(() => Promise.all([...document.querySelectorAll('.banner, .awards li')].flatMap((e) => e.getAnimations({ subtree: true })).map((a) => a.finished.catch(() => null))));
  expect(await p.locator('.awards li').count()).toBe(2);
  expect(await on(p, '.awards li', '.banner'), name).toEqual([]);
});
