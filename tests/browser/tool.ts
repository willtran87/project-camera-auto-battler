/** Loaded into the page by play.ts. Shares the game's own modules, so it can jump ahead in a run. */
import * as choices from '../../src/data/choices';
import * as items from '../../src/data/items';
import * as rivals from '../../src/data/rivals';
import * as traits from '../../src/data/traits';
import * as units from '../../src/data/units';
import * as ai from '../../src/game/ai';
import * as live from '../../src/game/live';
import * as round from '../../src/game/round';
import * as schedule from '../../src/game/schedule';
import * as state from '../../src/game/state';
import type { Game, Mode, RunOptions } from '../../src/game/state';
import { Vector3 } from 'three';
import { boardPos } from '../../src/render/stage';
import * as cards from '../../src/ui/cards';
import * as words from '../../src/ui/words';
import { UnitView } from '../../src/render/unitView';
import { Combat } from '../../src/sim/combat';
import type { FighterSpec } from '../../src/sim/combat';

interface Jump { seed?: number; mode?: Mode; opts?: RunOptions; hp?: number; clear?: boolean }

const tool = {
  state, ai, round, schedule, units, items, live, choices, rivals, traits, cards, words,

  /** Do a rival's shopping from the player's seat. */
  choose(g: Game) {
    const p = g.players.find((x) => x.human)!;
    while (g.market?.order.length) ai.pickMarket(g, p, g.market.items.findIndex((x) => x.by === null));
    g.market = null;
    if (g.fork) state.takeWay(g, 0);
    if (g.assignmentOffer) state.takeAssignment(g, 0);
    ai.chooseFor(g, p);
    p.human = false;
    ai.playShop(g, p);
    p.human = true;
  },

  /** Start a run that has already got to a round, played by the rivals' logic until then. */
  async to(target: number, { seed = 5, mode = 'program', opts = {}, hp = 100, clear = true }: Jump = {}) {
    const g = state.newGame(seed, mode, 'You', false, opts);
    while (g.phase !== 'over' && g.round < target) {
      tool.choose(g);
      if (hp) g.players[0].hp = hp;
      round.resolveRound(g, round.beginBattles(g));
    }
    if (clear) {
      if (g.fork) state.takeWay(g, 0);
      Object.assign(g.players[0], { kitOffers: [], perkOffers: [], copyOffers: [] });
      Object.assign(g, { market: null, assignmentOffer: null });
    }
    await window.autofocus.startRun(g);
    // Nobody is hurrying here, so Space may start the battle straight away.
    window.autofocus.shop.opened = -1e6;
  },

  /** Where a cell or a camera is on the screen. */
  cell: (c: number): { x: number; y: number } => window.autofocus.stage.toScreen(boardPos(c)),
  unit: (uid: number): { x: number; y: number } => window.autofocus.stage.toScreen(window.autofocus.views.get(uid).centre()),

  /** Put a battle between any two teams on the table, in the middle of a run. The clock is the caller's from here on. */
  battle(a: FighterSpec[], b: FighterSpec[], seed = 1): Combat {
    const app = window.autofocus;
    const { stage, arena, hud } = app;
    stage.renderer.setAnimationLoop(null);
    app.clearTable();
    const combat = new Combat(a, b, seed);
    arena.list = [{ pair: { home: app.me.id, away: 1, ghost: false }, combat }];
    hud.setScreen('battle');
    stage.setGrid(true, true);
    stage.frame(hud.insets(), 'battle', true);
    arena.show(0);
    return combat;
  },

  /** Set cameras out in rows for a group picture, with nothing in front of them. `turn` is how far they look away from us. */
  parade(ids: string[], gap = 1.55, turn = 0) {
    const perRow = Math.min(9, ids.length);
    const app = window.autofocus;
    app.toTitle();
    app.title.clear();
    app.title.lineup = ids.map((id, i) => {
      const v = new UnitView(id, app.stage.cameras, 1);
      v.put(new Vector3((i % perRow - (perRow - 1) / 2) * gap, 0, Math.floor(i / perRow) * 2.3 - 2.6));
      v.face(turn, true);
      return v;
    });
    app.title.stuntIn = 1e9;
    app.stage.frame({ left: 0, right: 0, top: 0, bottom: 0 }, 'shop', true);
    app.hud.root.style.visibility = 'hidden';
  },

  /** Have one camera use its ability on three others, with two friends beside it, and stop `after` seconds later. */
  cast(id: string, after = 0.3): { shown: number; peak: number } {
    const app = window.autofocus;
    const mine = [{ id, cell: 18 }, { id: 'kay1000', cell: 9 }, { id: 'aewon', cell: 33 }];
    const theirs = [{ id: 'tuff', cell: 27 }, { id: 'instacks', cell: 34 }, { id: 'zero12', cell: 19 }];
    const spec = (u: { id: string; cell: number }, i: number): FighterSpec => ({ uid: 9000 + i, star: 1, items: [], ...u });
    const c = tool.battle(mine.map(spec), theirs.map((u, i) => spec(u, i + 5)));
    for (const f of c.fighters) Object.assign(f, { hp: f.maxHp * 0.6, maxMana: 9999, atk: 1 });
    const f = c.fighters[0];
    f.maxMana = f.mana = f.def.mana;
    app.stage.shows.clear();
    let peak = 0;
    for (let i = 0; i < 160 && f.mana >= f.maxMana; i++) tool.run(0.05);
    f.maxMana = 9999;
    for (let t = 0; t < after; t += 0.05) {
      tool.run(0.05);
      peak = Math.max(peak, app.stage.shows.count);
    }
    return { shown: app.stage.shows.count, peak };
  },

  /** Let the game run on without waiting for the clock. Only the last moment is drawn. */
  run(seconds: number) {
    const { renderer } = window.autofocus.stage;
    const draw = renderer.render;
    renderer.render = () => {};
    for (let t = 0.05; t < seconds; t += 0.05) window.autofocus.frame(0.05);
    renderer.render = draw;
    window.autofocus.frame(0.05);
  },
};

export type Tool = typeof tool;

declare global {
  interface Window {
    // The game itself, private parts included.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    autofocus: any;
    tool: Tool;
    /** Start the dice from a known point. Only there for visitors opened with `same`. */
    reseed: (n: number) => void;
  }
}

window.tool = tool;
