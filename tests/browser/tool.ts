/** Loaded into the page by play.ts. Shares the game's own modules, so it can jump ahead in a run. */
import * as items from '../../src/data/items';
import * as units from '../../src/data/units';
import * as ai from '../../src/game/ai';
import * as round from '../../src/game/round';
import * as schedule from '../../src/game/schedule';
import * as state from '../../src/game/state';
import type { Game, Mode, RunOptions } from '../../src/game/state';
import { boardPos } from '../../src/render/stage';

interface Jump { seed?: number; mode?: Mode; opts?: RunOptions; hp?: number; clear?: boolean }

const tool = {
  state, ai, round, schedule, units, items,

  /** Do a rival's shopping from the player's seat. */
  choose(g: Game) {
    const p = g.players[0];
    while (g.market?.order.length) ai.pickMarket(g, p, g.market.items.findIndex((x) => x.by === null));
    g.market = null;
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
      Object.assign(g.players[0], { kitOffers: [], perkOffers: [], copyOffers: [] });
      Object.assign(g, { market: null, assignmentOffer: null });
    }
    await window.autofocus.startRun(g);
  },

  /** Where a cell or a camera is on the screen. */
  cell: (c: number): { x: number; y: number } => window.autofocus.stage.toScreen(boardPos(c)),
  unit: (uid: number): { x: number; y: number } => window.autofocus.stage.toScreen(window.autofocus.views.get(uid).centre()),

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
  }
}

window.tool = tool;
