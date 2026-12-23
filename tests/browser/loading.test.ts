import { describe, expect, it } from 'vitest';
import { load, open, screen, useBrowser } from './play';

useBrowser();

describe('the loading screen', () => {
  it.concurrent('is on show before the title is laid out behind it, which is gone once the title itself is there', async (t) => {
    const p = await open(t);
    await p.addInitScript(() => {
      const seen: Record<string, number> = {};
      Object.assign(window, { seen });
      let drawn = 0;
      const next = () => { drawn++; requestAnimationFrame(next); };
      requestAnimationFrame(next);
      new MutationObserver(() => {
        if (document.querySelector('#hud[data-screen="loading"] progress')) seen.bar ??= drawn;
        const title = document.querySelector<HTMLElement>('.rehearsal.title');
        if (!title) return;
        seen.title ??= drawn;
        seen.inert = +title.inert;
        seen.words = title.textContent!.length;
      }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-screen'] });
    });
    await load(p);
    await screen(p, 'title');
    const seen = await p.evaluate(() => (window as unknown as { seen: Record<string, number> }).seen);
    expect(seen.title - seen.bar).toBeGreaterThanOrEqual(1);
    expect(seen.inert).toBe(1);
    expect(seen.words).toBeGreaterThan(50);
    expect(await p.locator('.rehearsal').count()).toBe(0);
  });
});
