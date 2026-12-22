/** How often the special rounds are won, by round. Run with: npx vite-node scripts/bossfight.ts [lobbies] */
import { beginBattles, resolveRound } from '../src/game/round';
import { WILD_SCALE, newGame } from '../src/game/state';

declare const process: { argv: string[] };
const [a, b, c, d] = (process.argv[3] ?? '').split(',').map(Number);
if (a) Object.assign(WILD_SCALE, { 7: a, 10: b, 16: c, 20: d });
const tally = new Map<number, { n: number; won: number; time: number }>();
for (let s = 0; s < Number(process.argv[2] ?? 30); s++) {
  const g = newGame(5000 + s * 17, 'program', 'x', true);
  while (g.phase !== 'over' && g.round <= 20) {
    const { round } = g;
    const battles = beginBattles(g);
    resolveRound(g, battles);
    for (const { pair, combat } of battles) {
      if (!pair.wild) continue;
      const t = tally.get(round) ?? { n: 0, won: 0, time: 0 };
      t.n++;
      t.won += Number(combat.winner === 0);
      t.time += combat.time;
      tally.set(round, t);
    }
  }
}
for (const [r, t] of tally) console.log(`round ${r}: won ${((t.won / t.n) * 100).toFixed(0)}% of ${t.n}, ${(t.time / t.n).toFixed(1)}s each`);
