/**
 * Plays whole lobbies and reports how cameras, traits, perks and ways of playing do.
 *   npm run balance                     25 seconds on half of this computer's cores
 *   npm run balance -- 60               a longer run
 *   npm run balance -- 25 manual        at another difficulty
 *   npm run balance -- 25 program teams     only people who follow a suggested team
 *   RUN='{"quick":true}' npm run balance  a quick run, or one with a twist: '{"twist":"crowd"}'
 *   npm run balance -- 45 program perks what each perk is worth: everyone gets a turn with it from the start
 * One seat in every lobby is played the way a person might (see players.ts); the rest are rivals.
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { PERKS } from '../src/data/choices';
import { TRAITS } from '../src/data/traits';
import { UNITS } from '../src/data/units';
import { SKILL } from '../src/game/ai';
import { beginBattles, resolveRound } from '../src/game/round';
import { alivePlayers, boardUnits, newGame, playerTraits } from '../src/game/state';
import type { Mode, RunOptions } from '../src/game/state';
import { PLAYERS, takeTurn } from './players';

const args = process.argv.slice(2);
const budget = Number(args[0] ?? 25);
const mode = (args[1] ?? 'program') as Mode;
const what = args[2] ?? 'all';
/** Only set in the copies this script starts of itself. */
const part = args[3] === undefined ? null : Number(args[3]);
/** For trying other numbers without editing the game. */
const tune = JSON.parse(process.env.TUNE ?? '{}') as Partial<Record<Mode, object>>;
for (const m of Object.keys(tune) as Mode[]) Object.assign(SKILL[m], tune[m]);

const run = JSON.parse(process.env.RUN ?? '{}') as RunOptions;

const alone = [...PERKS.map((p) => p.id), 'none'];

type Tally = { n: number; place: number; top: number };
type Table = Record<string, Tally>;
const TABLES = ['players', 'units', 'traits', 'kit', 'perks', 'rivals'] as const;
const blank = () => ({
  games: 0, rounds: 0, time: 0, fights: 0, timeouts: 0, firstOut: 0, half: 0,
  wild: {} as Record<string, { n: number; won: number }>,
  tables: Object.fromEntries(TABLES.map((t) => [t, {}])) as Record<(typeof TABLES)[number], Table>,
});
type Report = ReturnType<typeof blank>;

function play(seconds: number, from: number): Report {
  const r = blank();
  const add = (t: Table, k: string, place: number) => {
    const x = (t[k] ??= { n: 0, place: 0, top: 0 });
    x.n++;
    x.place += place;
    if (place === 1) x.top++;
  };
  const seats = what === 'teams' ? PLAYERS.filter((x) => x.team) : PLAYERS;
  const start = Date.now();
  while (Date.now() - start < seconds * 1000) {
    const seed = from + r.games * 31;
    const g = newGame(seed, mode, 'x', false, run);
    const me = g.players[0];
    const as = what === 'perks' ? PLAYERS.find((x) => x.rival)! : seats[r.games % seats.length];
    const gift = what === 'perks' ? alone[r.games % alone.length] : null;
    const last = new Map<number, { ids: string[]; traits: string[]; kit: string[] }>();
    let out = 0;
    let half = 0;
    while (g.phase !== 'over') {
      if (gift && g.round === 3) {
        // The offers after this one are thrown away, so that only this perk counts.
        me.perkOffers = gift === 'none' ? [] : [[gift]];
      } else if (gift) me.perkOffers = [];
      takeTurn(g, me, as);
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
      for (const { pair, combat } of battles) {
        if (pair.wild) {
          const w = (r.wild[`${round} ${pair.wild}`] ??= { n: 0, won: 0 });
          w.n++;
          w.won += Number(combat.winner === 0);
        }
        r.time += combat.time;
        r.fights++;
        if (combat.time >= 50) r.timeouts++;
      }
      if (!out && alivePlayers(g).length < 8) out = round;
      if (!half && alivePlayers(g).length < 5) half = round;
    }
    r.firstOut += out;
    r.half += half || g.round;
    r.rounds += g.round;
    r.games++;
    add(r.tables.players, gift ? `with ${gift}` : as.name, me.place!);
    for (const p of g.players) {
      // The lobby stops when the person is out, so whoever is left shares the places above.
      const place = p.place ?? (1 + alivePlayers(g).length) / 2;
      const l = last.get(p.id);
      if (!l) continue;
      for (const id of l.ids) add(r.tables.units, id, place);
      for (const t of l.traits) add(r.tables.traits, t, place);
      for (const i of l.kit) add(r.tables.kit, i, place);
      for (const id of p.perks) add(r.tables.perks, id, place);
      if (p.rival) add(r.tables.rivals, p.rival, place);
    }
  }
  return r;
}

function merge(into: Report, r: Report) {
  for (const k of ['games', 'rounds', 'time', 'fights', 'timeouts', 'firstOut', 'half'] as const) into[k] += r[k];
  for (const [k, w] of Object.entries(r.wild)) {
    const x = (into.wild[k] ??= { n: 0, won: 0 });
    x.n += w.n;
    x.won += w.won;
  }
  for (const t of TABLES) {
    for (const [k, v] of Object.entries(r.tables[t])) {
      const x = (into.tables[t][k] ??= { n: 0, place: 0, top: 0 });
      x.n += v.n;
      x.place += v.place;
      x.top += v.top;
    }
  }
}

function print(r: Report) {
  const cost = new Map(UNITS.map((u) => [u.id, `${u.cost} ${u.id}`]));
  const table = (t: Table) => Object.entries(t).sort((a, b) => a[1].place / a[1].n - b[1].place / b[1].n)
    .map(([k, x]) => `${(cost.get(k) ?? k).padEnd(24)} avg ${(x.place / x.n).toFixed(2)}  win ${((x.top / x.n) * 100).toFixed(0).padStart(3)}%  seen ${x.n}`).join('\n');
  console.log(`${r.games} lobbies on ${mode}, ${(r.rounds / r.games).toFixed(1)} rounds each, first knockout round ${(r.firstOut / r.games).toFixed(1)}, half gone by ${(r.half / r.games).toFixed(1)}`);
  console.log(`battles last ${(r.time / r.fights).toFixed(1)}s on average, ${((r.timeouts / r.fights) * 100).toFixed(1)}% hit the time cap`);
  for (const t of what === 'perks' ? (['players'] as const) : TABLES) console.log(`\n${t}\n${table(r.tables[t])}`);
  console.log(`\nwild rounds won: ${Object.entries(r.wild).sort((a, b) => parseInt(a[0]) - parseInt(b[0])).map(([k, w]) => `${k} ${((w.won / w.n) * 100).toFixed(0)}% of ${w.n}`).join(', ')}`);
}

if (part !== null) console.log(JSON.stringify(play(budget, 1000 + part * 10_000_019)));
else {
  const copies = Number(process.env.COPIES ?? Math.max(1, Math.floor(availableParallelism() / 2)));
  const total = blank();
  await Promise.all(Array.from({ length: copies }, (_, i) => new Promise<void>((done, fail) => {
    const child = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'scripts/balance.ts', String(budget), mode, what, String(i)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let text = '';
    child.stdout.on('data', (d) => (text += d));
    child.on('exit', (code) => {
      if (code) return fail(new Error(`A copy stopped with code ${code}`));
      merge(total, JSON.parse(text));
      done();
    });
  })));
  print(total);
}
