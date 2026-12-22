/**
 * Plays rival-only lobbies and reports how cameras and traits place.
 *   npm run balance            as many lobbies as fit in 25 seconds
 *   npm run balance -- 60      a longer run
 */
import { TRAITS } from '../src/data/traits';
import { UNITS } from '../src/data/units';
import { beginBattles, resolveRound } from '../src/game/round';
import { alivePlayers, boardUnits, newGame, playerTraits } from '../src/game/state';
import type { Mode } from '../src/game/state';

declare const process: { argv: string[] };

const budget = Number(process.argv[2] ?? 25) * 1000;
const mode = (process.argv[3] ?? 'program') as Mode;
const start = Date.now();
type Tally = { n: number; place: number; top: number };
const units = new Map<string, Tally>();
const traits = new Map<string, Tally>();
const perks = new Map<string, Tally>();
const kit = new Map<string, Tally>();
const rivals = new Map<string, Tally>();
/** How often the wild rounds are won, by round. */
const wild = new Map<number, { n: number; won: number }>();
const add = (m: Map<string, Tally>, k: string, place: number) => {
  const t = m.get(k) ?? { n: 0, place: 0, top: 0 };
  t.n++;
  t.place += place;
  if (place === 1) t.top++;
  m.set(k, t);
};
let games = 0;
let rounds = 0;
let time = 0;
let fights = 0;
let timeouts = 0;
const firstOut: number[] = [];

while (Date.now() - start < budget) {
  const g = newGame(Number(process.argv[4] ?? 1000) + games * 31, mode, 'x', true);
  const last = new Map<number, { ids: string[]; traits: string[]; kit: string[] }>();
  let out = 0;
  while (g.phase !== 'over') {
    const battles = beginBattles(g);
    for (const p of alivePlayers(g)) {
      last.set(p.id, {
        ids: [...new Set(boardUnits(p).map((u) => u.id))],
        kit: [...new Set(boardUnits(p).flatMap((u) => u.items))],
        traits: playerTraits(p).filter((t) => t.level).map((t) => `${t.id}${TRAITS[t.id].levels[t.level - 1].need}`),
      });
    }
    const { round } = g;
    resolveRound(g, battles);
    for (const b of battles) {
      if (b.pair.wild) {
        const w = wild.get(round) ?? { n: 0, won: 0 };
        w.n++;
        w.won += Number(b.combat.winner === 0);
        wild.set(round, w);
      }
      time += b.combat.time;
      fights++;
      if (b.combat.time >= 50) timeouts++;
    }
    if (!out && alivePlayers(g).length < 8) out = g.round;
  }
  firstOut.push(out);
  rounds += g.round;
  games++;
  for (const p of g.players) {
    const l = last.get(p.id)!;
    for (const id of l.ids) add(units, id, p.place!);
    for (const t of l.traits) add(traits, t, p.place!);
    for (const i of l.kit) add(kit, i, p.place!);
    for (const id of p.perks) add(perks, id, p.place!);
    if (p.rival) add(rivals, p.rival, p.place!);
  }
}

const table = (m: Map<string, Tally>, label: (k: string) => string) =>
  [...m].sort((a, b) => a[1].place / a[1].n - b[1].place / b[1].n)
    .map(([k, t]) => `${label(k).padEnd(16)} avg ${(t.place / t.n).toFixed(2)}  win ${((t.top / t.n) * 100).toFixed(0).padStart(3)}%  seen ${t.n}`)
    .join('\n');
console.log(`${games} lobbies, ${(rounds / games).toFixed(1)} rounds each, first knockout round ${(firstOut.reduce((a, b) => a + b, 0) / games).toFixed(1)}`);
console.log(`battles last ${(time / fights).toFixed(1)}s on average, ${((timeouts / fights) * 100).toFixed(1)}% hit the time cap\n`);
console.log(table(units, (k) => `${UNITS.find((u) => u.id === k)!.cost} ${k}`));
for (const m of [traits, kit, perks, rivals]) console.log('\n' + table(m, (k) => k));
console.log('\nwild rounds won: ' + [...wild].sort((a, b) => a[0] - b[0]).map(([r, w]) => `round ${r} ${((w.won / w.n) * 100).toFixed(0)}%`).join(', '));
