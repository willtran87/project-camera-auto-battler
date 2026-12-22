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
  await p.setViewportSize({ width: 1366, height: 768 });
  // As full as it gets: all five prices, a goal, perks, and too little gold for some of it.
  await p.evaluate(() => window.tool.to(17, { seed: 5 }));
  await shop(p);
  await p.evaluate(() => { const a = window.autofocus; Object.assign(a.me, { level: 9, gold: 25 }); a.shop.changed(); });
  await everywhere('shop');
  expect(found).toEqual([]);
});
