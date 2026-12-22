import { describe, expect, it } from 'vitest';
import { open, screen, useBrowser } from './play';

useBrowser();

describe('whole runs, played through the interface', () => {
  it.concurrent.for(['auto', 'program', 'manual'])('gets to the end on %s without getting stuck', { timeout: 120_000 }, async (mode, t) => {
    const p = await open(t, { viewport: { width: 1000, height: 600 }, fast: 60, prefs: { mode, speed: 4, coached: mode !== 'auto', muted: false } });
    await p.click('[data-act="new"]');
    await screen(p, 'shop');
    // Nobody is watching, so time only passes when the test says so.
    await p.evaluate(() => window.autofocus.stage.renderer.setAnimationLoop(null));
    const seen = new Set<string>();
    let [round, since] = [0, Date.now()];
    for (;;) {
      const s = await p.evaluate(() => {
        const a = window.autofocus;
        return { screen: document.getElementById('hud')!.dataset.screen!, sheet: a.hud.sheetKind as string | null, round: a.game?.round as number, busy: a.busy as boolean, set: a.game?.assignment as string };
      });
      if (s.screen === 'over') break;
      if (s.screen === 'shop') await p.evaluate(() => window.tool.run(0.2));
      if (s.round !== round) [round, since] = [s.round, Date.now()];
      expect(Date.now() - since, `time spent in round ${round}, on ${s.screen} with ${s.sheet}`).toBeLessThan(15_000);
      if (s.set) seen.add(s.set);
      if (s.sheet?.startsWith('choice')) {
        // Different choices each time, but the same ones on every run of the test.
        const c = p.locator('.offers button, .stall button:not([disabled]), [data-act="leave-market"]');
        const n = await c.count();
        if (n) await c.nth((round * 7) % n).click({ timeout: 2000 }).catch(() => {});
      } else if (s.screen === 'shop' && !s.busy) {
        await p.keyboard.press(String(1 + (round % 5)));
        await p.evaluate(() => { const a = window.autofocus; if (a.shop.canAct) { window.tool.choose(a.game); a.shop.changed(); } });
        await p.keyboard.press(' ');
        await p.waitForTimeout(25);
      } else if (s.screen === 'battle') {
        await p.evaluate(() => window.tool.run(8));
        if (round % 4 === 0) await p.keyboard.press(' ');
      }
      await p.waitForTimeout(5);
    }
    expect(round).toBeGreaterThan(6);
    expect(seen.size).toBeGreaterThan(0);
    await p.waitForSelector('.results h2');
    expect(await p.locator('.results h2').textContent()).toMatch(/You (won|finished)|Album|You/);
  });
});
