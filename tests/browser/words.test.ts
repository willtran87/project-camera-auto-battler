import type { Page } from 'playwright-core';
import { expect, it } from 'vitest';
import { TRAITS } from '../../src/data/traits';
import { RIVALS } from '../../src/data/rivals';
import { UNITS, WILD } from '../../src/data/units';
import { open, screen, shop, useBrowser } from './play';

/**
 * Goes everywhere in the game in German and collects every bit of English that had no translation. The other
 * languages have the same list of words (tests/words.test.ts), so what holds for one holds for all.
 */
useBrowser();

const NAMES = new Set([...UNITS, ...WILD, ...RIVALS, ...Object.values(TRAITS).filter((x) => x.kind === 'brand')].flatMap((x) => [x.name, x.name.replace(/^\w+ /, '')]).concat('Autofocus', 'Blender', 'Three.js', 'DSEG', 'Barlow Semi Condensed', 'Barlow Condensed', 'Kaushan Script', 'Zilla Slab', 'Krona One', 'npm run serve -- --host 0.0.0.0'));

const act = (p: Page, a: string) => p.evaluate((x) => document.querySelector<HTMLElement>(`[data-act="${x}"]`)?.click(), a);
const home = (p: Page) => p.evaluate(() => window.autofocus.toTitle());
/** What had no translation since the last time, apart from names. */
const left = (p: Page) => p.evaluate(() => {
  const { missed } = window.tool.words;
  const list = [...missed];
  missed.clear();
  return list;
});

it.concurrent.for(['de', 'es', 'fr'])('says everything in the language that was chosen: %s', { timeout: 200_000 }, async (language, t) => {
  const p = await open(t, { fast: 20, prefs: { language, mode: 'program' } });
  const found = new Map<string, string>();
  const note = async (where: string) => {
    // Dates come from the browser, and long names may be cut short.
    for (const s of await left(p)) if (!NAMES.has(s) && !/^(\d+\.? )?(\p{L}{3,4}\.|Dezember)( \d+)?$|^\d+\.? (de )?\p{L}+\.?( \d+)?$|…$|^AF1/u.test(s) && !/^[^\p{L}]*\p{L}?[^\p{L}]*$|^(RB|LB|RT|LT|ABCDE)$/u.test(s) && !found.has(s)) found.set(s, where);
  };
  await p.evaluate(async () => { await window.autofocus.loading; window.autofocus.stage.renderer.setAnimationLoop(null); });
  await screen(p, 'title');
  await note('title');
  for (const page of ['special', 'puzzles', 'howto', 'credits', 'live', 'board', 'menu', 'keys']) {
    if (page !== 'keys') await home(p);
    await act(p, page);
    await p.waitForTimeout(120);
    await note(page);
  }
  // An album with everything in it.
  await p.evaluate(() => {
    const { profile, hud } = window.autofocus;
    void hud;
    profile.pairs = ['rivals', 'legends'];
    profile.runs = [{ at: Date.now(), mode: 'manual', push: 2, place: 1, round: 21, wave: 4, star: 'eff3', daily: null, quick: true, twist: null, won: 14, lost: 6, team: [['eff3', 2]] }, { at: Date.now(), mode: 'auto', push: 0, place: 3, round: 14, wave: 0, star: null, daily: '2026-12-20', won: 8, lost: 6 }];
  });
  await home(p);
  await act(p, 'album');
  for (const tab of ['prints', 'runs', 'awards', 'mastery', 'looks', 'rivals', 'pairs']) {
    await p.evaluate((x) => document.querySelector<HTMLElement>(`[data-tab="${x}"]`)!.click(), tab);
    await note(`album, ${tab}`);
  }
  await home(p);
  await act(p, 'guide');
  for (const u of UNITS) await p.evaluate((id) => window.autofocus.catalogue.look(id), u.id);
  await note('guide');
  await home(p);

  // A run, with every kind of choice there is.
  await p.evaluate(() => window.tool.to(9, { seed: 5 }));
  await shop(p);
  await note('shop');
  await act(p, 'goals');
  await p.waitForSelector('.goals .trait-line li');
  // The names of traits, each on its own, so that they can be translated.
  expect(await p.evaluate(() => [...document.querySelectorAll('.goals .trait-line li')].filter((e) => !e.querySelector('span:not(.mark)')?.textContent?.trim()).length)).toBe(0);
  await note('teams to build');
  await act(p, 'close-page');
  await p.evaluate(() => {
    const a = window.autofocus;
    const { units, items, cards, traits: { TRAITS }, choices: { PERKS, ASSIGNMENTS } } = window.tool;
    const at = { x: 400, y: 300 };
    for (const u of units.UNITS) for (const star of [1, 2, 3] as const) a.hud.showCard(cards.unitCard({ id: u.id, star, items: ['grip'] }), at);
    for (const id of Object.keys(TRAITS) as (keyof typeof TRAITS)[]) a.hud.showCard(cards.traitCard(id, 1, 2, new Set(), []), at);
    for (const i of [...items.ITEMS]) a.hud.showCard(cards.itemCard(i.id, new Set(['grip', 'strap'])), at);
    for (const x of PERKS) a.hud.showCard(cards.choiceCard(`perk:${x.id}`), at);
    for (const x of ASSIGNMENTS) a.hud.showCard(cards.choiceCard(`assignment:${x.id}`, 'round 12'), at);
    for (const k of ['light', 'shade', 'box'] as const) a.hud.showCard(cards.featureCard(k), at);
    a.hud.hideCard();
    for (let i = 0; i < PERKS.length; i += 3) { a.me.perkOffers = [PERKS.slice(i, i + 3).map((x) => x.id)]; a.shop.nextChoice(); }
    a.me.perkOffers = [];
    for (let i = 0; i + 3 <= items.ITEMS.length; i += 3) { a.me.kitOffers = [items.ITEMS.slice(i, i + 3).map((x) => x.id)]; a.shop.nextChoice(); }
    a.me.kitOffers = [];
    a.me.copyOffers = [['eff3', 'aewon']];
    a.shop.nextChoice();
    a.me.copyOffers = [];
    a.hud.closeSheet();
  });
  await note('cards and choices');
  // Things that are said when something can't be done.
  await p.evaluate(() => {
    const a = window.autofocus;
    a.shop.reroll(); a.shop.xp(); a.shop.buy(0); a.shop.buy(1);
    a.me.gold = 0; a.shop.reroll(); a.shop.xp(); a.shop.buy(2);
    const u = a.me.units[0]; a.shop.sell(u.uid); a.shop.undo();
    a.shop.changed();
  });
  await note('shopping');

  // On to the end, with a look at everything after each battle.
  for (let i = 0; i < 40; i++) {
    const s = await p.evaluate(() => ({ screen: window.autofocus.hud.screen as string, sheet: window.autofocus.hud.sheetKind as string | null, round: window.autofocus.game?.round as number, busy: window.autofocus.busy as boolean }));
    if (s.screen === 'over') break;
    if (s.screen === 'battle') { await p.evaluate(() => window.tool.run(6)); i--; await p.waitForTimeout(5); continue; }
    if (s.busy || s.screen !== 'shop') { i--; await p.waitForTimeout(20); continue; }
    await p.evaluate(() => {
      const a = window.autofocus;
      if (!a.shop.canAct && !a.hud.sheetKind) return;
      a.shop.report?.();
      document.querySelector<HTMLElement>('[data-act="report"]')?.click();
      if (a.shop.kept?.story) a.shop.story();
      a.hud.closeSheet();
      a.shop.nextChoice();
      window.tool.choose(a.game);
      if (a.game.round > 17) for (const x of a.game.players) if (!x.human) x.hp = 1;
      a.shop.changed();
      a.hud.closeSheet();
      a.arena.nudged = a.game.round;
      void a.arena.fight();
    });
    await p.waitForTimeout(40);
    await note(`round ${s.round}`);
  }
  await p.waitForTimeout(100);
  await note('results');
  await p.evaluate(() => {
    const a = window.autofocus;
    const { RIVALS: all } = window.tool.rivals;
    a.toTitle();
    a.hud.setScreen('shop');
    for (const r of all) for (const line of [...r.meet, ...r.win, ...r.lose, r.out, r.habit]) a.hud.quip(r.avatar, r.name, line);
    a.toTitle();
  });
  await note('rivals');
  await act(p, 'test');
  await p.waitForTimeout(100);
  await act(p, 'test-kit');
  await note('test table');
  expect([...found].map(([s, where]) => `${where}: ${s}`)).toEqual([]);
});
