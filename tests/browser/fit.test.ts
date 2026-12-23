import { expect, it } from 'vitest';
import { open, screen, settled, shop, useBrowser } from './play';

useBrowser();

const SCREENS = { desktop: [1366, 768], 'small desktop': [1024, 700], 'phone upright': [390, 844], 'small phone upright': [360, 740], 'phone sideways': [844, 390] } as const;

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
