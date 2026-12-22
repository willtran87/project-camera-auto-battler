import { describe, expect, it } from 'vitest';
import { frames, load, me, open, screen, settled, shop, until, useBrowser } from './play';

useBrowser();

describe('picture quality', () => {
  it.concurrent('gets lighter without losing smooth edges, soft shadows, outlines or reflections', async (t) => {
    const p = await open(t, { viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    const now = () => p.evaluate(() => {
      const { stage } = window.autofocus;
      const { renderer: r, key, scene, xray } = stage;
      const gl = r.getContext() as WebGL2RenderingContext;
      return { width: gl.drawingBufferWidth, smooth: gl.getContextAttributes()!.antialias, shadows: r.shadowMap.type, map: key.shadow.mapSize.x, shine: scene.environment !== null, rim: xray !== undefined, programs: r.info.programs!.length, life: stage.life.place };
    });
    const best = await now();
    expect(best).toMatchObject({ width: 2000, smooth: true, map: 4096, shine: true });
    await p.keyboard.press('Escape');
    await p.click('[data-quality="light"]');
    await p.keyboard.press('Escape');
    await frames(p, 5);
    expect(await now()).toEqual({ ...best, width: 1280, map: 2048, life: null });
    await p.keyboard.press('Escape');
    await p.click('[data-quality="best"]');
    await p.keyboard.press('Escape');
    await frames(p, 5);
    expect(await now()).toEqual(best);
  });

  it.concurrent('steps down by itself only after a long slow spell, and says so', async (t) => {
    const p = await open(t, { viewport: { width: 700, height: 450 } });
    await p.evaluate(() => window.tool.to(4, { seed: 44 }));
    await shop(p);
    const level = () => p.evaluate(() => window.autofocus.settings.eased.level);
    // Half a minute at 25 pictures a second, reported by hand.
    const report = (ms: number, seconds: number) => p.evaluate(([gap, s]) => { const a = window.autofocus; a.stage.renderer.setAnimationLoop(null); for (let i = 0; i < (s * 1000) / gap; i++) a.keepUp(gap); }, [ms, seconds]);
    await report(40, 20);
    expect(await level()).toBe(0);
    await report(40, 6);
    expect(await level()).toBe(1);
    await report(17, 9);
    expect(await level()).toBe(1);
    expect(await p.locator('.toast.show').textContent()).toMatch(/lighter/);
    await load(p);
    expect(await p.evaluate(() => window.autofocus.stage.eased)).toBe(1);
  });
});

describe('a graphics reset', () => {
  it.concurrent('is survived in the middle of a battle', async (t) => {
    const p = await open(t, { viewport: { width: 900, height: 560 } });
    await p.evaluate(() => window.tool.to(9, { seed: 44 }));
    await shop(p);
    await p.keyboard.press(' ');
    await screen(p, 'battle');
    await until(p, () => !window.autofocus.busy && window.autofocus.arena.battle.steps > 0);
    /** How colourful a small copy of the picture is: nothing for a blank one. */
    const colours = () => p.evaluate(() => {
      const { stage } = window.autofocus;
      stage.render(0.016);
      const c = Object.assign(document.createElement('canvas'), { width: 60, height: 36 }).getContext('2d')!;
      c.drawImage(stage.renderer.domElement, 0, 0, 60, 36);
      const d = c.getImageData(0, 0, 60, 36).data;
      return new Set(Array.from({ length: 2160 }, (_, i) => `${d[i * 4] >> 4},${d[i * 4 + 1] >> 4},${d[i * 4 + 2] >> 4}`)).size;
    });
    const before = await colours();
    await p.evaluate(() => { const x = window.autofocus.stage.renderer.getContext().getExtension('WEBGL_lose_context'); Object.assign(window, { gpu: x }); x.loseContext(); });
    await p.waitForSelector('.notice.show');
    const steps = await p.evaluate(() => window.autofocus.arena.battle.steps);
    await p.waitForTimeout(300);
    expect(await p.evaluate(() => window.autofocus.arena.battle.steps)).toBe(steps);
    await p.evaluate(() => (window as unknown as { gpu: { restoreContext(): void } }).gpu.restoreContext());
    await p.waitForFunction(() => !document.querySelector('.notice.show'), null, { timeout: 20_000 });
    await p.waitForFunction((n) => window.autofocus.arena.battle.steps > n + 10, steps, { timeout: 15_000 });
    expect(await colours()).toBeGreaterThan(before * 0.7);
  });
});

describe('two tabs', () => {
  it.concurrent('only one plays, and either can take over', async (t) => {
    const a = await open(t, { viewport: { width: 700, height: 450 } });
    const b = await a.context().newPage();
    await b.goto(a.url());
    await b.waitForSelector('.notice.show');
    expect(await b.locator('.notice').textContent()).toMatch(/already open in another tab/);
    await b.click('.notice button');
    await a.waitForSelector('.notice.show');
    expect(await a.locator('.notice').textContent()).toMatch(/another tab now/);
    await b.waitForFunction(() => window.autofocus?.ready && !document.querySelector('.notice.show'), null, { timeout: 45_000 });
    // The first tab no longer writes anything.
    await b.evaluate(() => localStorage.setItem('autofocus.prefs', '{"text":1.3}'));
    await a.evaluate(() => window.autofocus.applySettings());
    expect(await b.evaluate(() => localStorage.getItem('autofocus.prefs'))).toBe('{"text":1.3}');
  });
});

describe('taking progress along', () => {
  it.concurrent('saves a file, and brings it back after asking', async (t) => {
    const p = await open(t, { viewport: { width: 1000, height: 700 } });
    await p.evaluate(() => window.tool.to(6, { seed: 44 }));
    await shop(p);
    await p.evaluate(() => window.autofocus.act('leave'));
    await screen(p, 'title');
    await p.click('.sheet [data-act="menu"]');
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('[data-act="copy-save"]')]);
    expect(file.suggestedFilename()).toMatch(/^autofocus-\d{4}-\d\d-\d\d\.json$/);
    const parts: Buffer[] = [];
    for await (const part of await file.createReadStream()) parts.push(part as Buffer);
    const buffer = Buffer.concat(parts);
    await p.evaluate(() => { localStorage.removeItem('autofocus.run'); });
    const give = (name: string, content: Buffer) => p.setInputFiles('[data-copy-file]', { name, mimeType: 'application/json', buffer: content });
    await give('other.json', Buffer.from('{"game":"chess"}'));
    await p.waitForSelector('.toast.show');
    expect(await p.locator('.toast').textContent()).toMatch(/isn't a copy/);
    await give('mine.json', buffer);
    await p.waitForSelector('[data-act="copy-use"]');
    await p.click('[data-act="copy-drop"]');
    expect(await p.evaluate(() => localStorage.getItem('autofocus.run'))).toBe(null);
    await give('mine.json', buffer);
    await Promise.all([p.waitForNavigation(), p.click('[data-act="copy-use"]')]);
    await p.waitForFunction(() => window.autofocus?.saved?.()?.round === 6, null, { timeout: 45_000 });
  });
});

describe('controllers and phones', () => {
  it.concurrent('name the right buttons, and are felt', async (t) => {
    const p = await open(t);
    await p.evaluate(() => {
      const felt: number[] = [];
      const pad = { id: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', connected: true, mapping: 'standard', axes: [0.6, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
        vibrationActuator: { playEffect: (_: string, o: { duration: number }) => { felt.push(o.duration); return Promise.resolve('complete'); } } };
      Object.assign(window, { pad, felt });
      navigator.getGamepads = () => [pad] as unknown as Gamepad[];
    });
    await until(p, () => document.body.classList.contains('ps'));
    await p.evaluate(() => { (window as unknown as { pad: { axes: number[] } }).pad.axes = [0, 0, 0, 0]; });
    await p.click('[data-act="menu"]');
    // A real mouse has just been used, so the controller has to speak up again.
    await p.evaluate(() => { (window as unknown as { pad: { axes: number[] } }).pad.axes = [0.3, 0, 0, 0]; });
    await until(p, () => document.body.classList.contains('pad'));
    const hints = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.keys div')].filter((d) => d.offsetParent).map((d) => `${getComputedStyle(d.querySelector('kbd')!, '::after').content} ${d.querySelector('dd')!.textContent}`));
    expect(hints).toContain('"Options" Start battle');
    expect(hints.join()).toMatch(/Cross.*Press/);
    expect(hints.join()).not.toMatch(/Buy a slide/);
    const felt = () => p.evaluate(() => (window as unknown as { felt: number[] }).felt.length);
    await p.evaluate(() => window.autofocus.setting({ toggle: 'shake' }));
    expect(await felt()).toBe(1);
    await p.evaluate(() => { window.autofocus.setting({ toggle: 'buzz' }); window.autofocus.stage.onJolt(1); });
    expect(await felt()).toBe(1);
  });

  it.concurrent('vibrates on a phone when a camera is put down', async (t) => {
    const p = await open(t, { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
    await p.evaluate(() => { const felt: unknown[] = []; Object.assign(window, { felt }); navigator.vibrate = (x) => { felt.push(x); return true; }; });
    await p.tap('[data-act="new"]');
    await shop(p);
    await settled(p);
    await p.tap('.slide[data-buy]');
    const uid = await me(p, (m) => m.units[0].uid as number);
    await p.waitForTimeout(400);
    const [from, to] = await p.evaluate((u) => [window.tool.unit(u), window.tool.cell(27)], uid);
    const cdp = await p.context().newCDPSession(p);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [from]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [{ x: from.x + ((to.x - from.x) * i) / 6, y: from.y + ((to.y - from.y) * i) / 6 }]);
    await touch('touchEnd', []);
    await until(p, () => window.autofocus.me.units[0].cell === 27);
    expect(await p.evaluate(() => (window as unknown as { felt: unknown[] }).felt.length)).toBeGreaterThan(0);
  });
});
