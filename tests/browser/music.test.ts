import type { Page } from 'playwright-core';
import { describe, expect, it } from 'vitest';
import type { sound } from '../../src/audio';
import type { music } from '../../src/music';
import { open, screen, shop, until, useBrowser } from './play';

useBrowser();

type Heard = Window & { band: { music: typeof music; sound: typeof sound } };

/** The game, and a hand on its own copy of the music. */
async function listen(...[t, o]: Parameters<typeof open>): Promise<Page> {
  const p = await open(t, { viewport: { width: 1200, height: 720 }, ...o });
  await p.addScriptTag({ type: 'module', content: "import { music } from '/src/music.ts'; import { sound } from '/src/audio.ts'; window.band = { music, sound };" });
  await p.waitForFunction(() => 'band' in window);
  await screen(p, 'title');
  return p;
}
const playing = (p: Page) => p.evaluate(() => (window as unknown as Heard).band.music.playing);
const kind = async (p: Page) => (await playing(p))?.kind;

describe('the music', () => {
  it('plays at the title, changes for a battle, and calms down after it', async (t) => {
    const p = await listen(t, { prefs: { muted: false } });
    await p.mouse.click(4, 4);
    await expect.poll(() => playing(p), { timeout: 20_000 }).toMatchObject({ set: 'studio', kind: 'calm' });

    await p.evaluate(() => window.tool.to(5, { seed: 44 }));
    await shop(p);
    await p.evaluate(() => (window as unknown as Heard).band.music.ready());
    await expect.poll(() => kind(p), { timeout: 20_000 }).toBe('calm');
    const { set } = (await playing(p))!;
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await expect.poll(() => playing(p), { timeout: 20_000 }).toMatchObject({ set, kind: 'battle' });
    expect((await playing(p))!.bar).toBeLessThan(4);

    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 0);
    await p.click('[data-act="skip"]');
    await expect.poll(() => kind(p), { timeout: 20_000 }).toBe('calm');
  });

  it('keeps quiet when sound is off, and while a film plays', async (t) => {
    const p = await listen(t);
    await p.mouse.click(4, 4);
    await p.waitForTimeout(500);
    expect(await playing(p)).toBeNull();
    const heard = await p.evaluate(async () => {
      const { music, sound } = (window as unknown as Heard).band;
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      sound.muted = false;
      await music.ready();
      await wait(600);
      const on = music.playing;
      music.hush(true);
      const during = [music.playing];
      await wait(500);
      during.push(music.playing);
      music.hush(false);
      await wait(600);
      const after = music.playing;
      // Somewhere else: the old piece stays whole until the new one takes over.
      music.place('safari');
      let whole = true;
      for (const until = performance.now() + 15_000; music.playing?.set !== 'safari' && performance.now() < until; await wait(5)) whole &&= music.complete;
      return { on, during, after, whole, then: music.playing };
    });
    expect(heard.on).toMatchObject({ set: 'studio', kind: 'calm' });
    expect(heard.during).toEqual([null, null]);
    expect(heard.after).toMatchObject({ set: 'studio', kind: 'calm', bar: 0 });
    expect(heard.whole).toBe(true);
    expect(heard.then).toMatchObject({ set: 'safari', kind: 'calm' });
  });
});
