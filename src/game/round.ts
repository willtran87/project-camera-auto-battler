import type { Combat } from '../sim/combat';
import { chooseFor, lookAround, openMarket, playShop } from './ai';
import { markStart } from './live';
import { isPerson, alivePlayers, autoFill, boardOf, combatOf, fightOf, nextShop, sell, settleRound, surplus, trimTeam } from './state';
import type { Game, Pairing } from './state';

export interface Battle {
  pair: Pairing;
  combat: Combat;
}

/** Rivals take their shop turns, everyone is paired up and the battles are set. */
export function beginBattles(g: Game): Battle[] {
  for (const p of alivePlayers(g)) {
    if (isPerson(p)) {
      // Nobody fields more than they are allowed. The player is asked to sell first; this is for everyone else.
      if (!trimTeam(p)) for (const u of surplus(p)) sell(g, p, u.uid);
      autoFill(p);
      if (p.human) g.tape.push(boardOf(p));
    } else playShop(g, p);
  }
  g.phase = 'battle';
  return g.next.map((pair) => {
    const fight = fightOf(g, pair);
    if (g.players[pair.home].human) g.last = fight;
    return { pair, combat: combatOf(fight) };
  });
}

/** Everything that follows once a round's results are in: income, offers, and the next pairings. */
export function advance(g: Game) {
  const { market } = nextShop(g);
  for (const p of alivePlayers(g)) if (!isPerson(p)) chooseFor(g, p);
  if (market) openMarket(g);
  lookAround(g);
  markStart(g);
}

/** Run every battle to its end and settle the round. */
export function resolveRound(g: Game, battles: Battle[]) {
  for (const b of battles) b.combat.finish();
  settleRound(g, battles);
  if (g.phase !== 'over') advance(g);
}

/** You are out, but the lobby plays on. */
export function keepWatching(g: Game) {
  g.spectating = true;
  g.phase = 'shop';
  advance(g);
}

/** You beat everyone. Now they come back, wave after wave. */
export function startEndless(g: Game) {
  const me = g.players.find((p) => p.human)!;
  me.place = null;
  me.hp = Math.min(100, me.hp + 25);
  me.streak = 0;
  g.endless = 1;
  g.phase = 'shop';
  advance(g);
  // Setting up the next round counted it as survived.
  g.endless = 1;
}
