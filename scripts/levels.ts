/**
 * Does each trait level beat the one below it, with the same cameras in the same places?
 *   npm run levels            about ten seconds
 */
import { spawn } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { TRAITS } from '../src/data/traits';
import { UNITS } from '../src/data/units';
import { autoFill, boardUnits, newGame } from '../src/game/state';
import type { Player } from '../src/game/state';
import { Combat } from '../src/sim/combat';
import type { FighterSpec } from '../src/sim/combat';
import { Rng } from '../src/sim/rng';
import { traitsOfUnit } from '../src/ui/catalogue';

const BATTLES = 500;
const [part, parts] = process.argv.slice(2).map(Number);

/** Eight cameras, each where a camera like it belongs. */
function team(ids: string[], from: number): FighterSpec[] {
  const units = ids.map((id, i) => ({ uid: from + i, id, star: UNITS.find((u) => u.id === id)!.cost < 3 ? 2 as const : 1 as const, items: [], cell: null, bench: i }));
  const p: Player = { ...newGame(1, 'program').players[0], level: 10, extra: 0, units };
  autoFill(p);
  return boardUnits(p).map((u) => ({ uid: u.uid, id: u.id, star: u.star, items: [], cell: u.cell! }));
}

function share(a: FighterSpec[], b: FighterSpec[], seed: number) {
  const c = new Combat(a, b, seed);
  while (!c.over) c.step();
  return c.winner === 0 ? 1 : c.winner === null ? 0.5 : 0;
}

if (part === undefined) {
  const n = Math.max(1, Math.floor(availableParallelism() / 2));
  const lines: string[] = [];
  await Promise.all(Array.from({ length: n }, (_, i) => new Promise<void>((done) => {
    const p = spawn(process.execPath, ['node_modules/vite-node/dist/cli.mjs', 'scripts/levels.ts', String(i), String(n)], { stdio: ['ignore', 'pipe', 'inherit'] });
    p.stdout.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean)));
    p.on('close', () => done());
  })));
  console.log(lines.sort().join('\n'));
} else {
  const steps = Object.values(TRAITS).flatMap((t) => t.levels.slice(1).map((_, i) => ({ t, at: i + 1 })));
  for (const { t, at } of steps.filter((_, i) => i % parts === part)) {
    const has = UNITS.filter((u) => traitsOfUnit(u).includes(t.id));
    const others = UNITS.filter((u) => !has.includes(u));
    const { need } = t.levels[at];
    const upper = t.levels.slice(at);
    const needs = upper.map((l) => l.need);
    let [low, high] = [0, 0];
    for (let i = 1; i <= BATTLES; i++) {
      const r = new Rng(i * 7919);
      const mine = team([...r.shuffle(has).slice(0, need), ...r.shuffle(others).slice(0, Math.max(0, 8 - need))].map((u) => u.id), 1);
      const theirs = team(r.shuffle(UNITS).slice(0, 8).map((u) => u.id), 100);
      high += share(mine, theirs, i);
      // The same battle, with this level out of reach.
      upper.forEach((l) => (l.need = 99));
      low += share(mine, theirs, i);
      upper.forEach((l, j) => (l.need = needs[j]));
    }
    const pc = (x: number) => `${((x / BATTLES) * 100).toFixed(1)}%`.padStart(6);
    console.log(`${t.id.padEnd(12)} ${t.levels[at - 1].need} to ${need}   wins ${pc(low)} then ${pc(high)}${high <= low ? '   WORSE' : ''}`);
  }
}
// Vite would otherwise wait for changes.
process.exit(0);
