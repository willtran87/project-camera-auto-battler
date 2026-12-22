import type { Combat, Fighter } from '../sim/combat';
import type { Team } from '../sim/combat';

const sum = (list: readonly Fighter[], of: (f: Fighter) => number) => list.reduce((n, f) => n + of(f), 0);
const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/** What went wrong in a battle that `team` lost, in a sentence or two: the thing that stands out most, and what would help. */
export function whyLost(c: Pick<Combat, 'fighters' | 'time'>, team: Team = 0): string {
  const mine = c.fighters.filter((f) => f.team === team);
  const theirs = c.fighters.filter((f) => f.team !== team);
  if (!mine.length || !theirs.length) return '';
  const why: [number, string][] = [];
  const say = (weight: number, text: string) => why.push([weight, text]);

  const fewer = theirs.length - mine.length;
  if (fewer > 0) say(0.5 + fewer * 0.5, `They had ${theirs.length} cameras on the table, you had ${mine.length}. Experience buys room for more.`);

  const starred = (l: readonly Fighter[]) => l.filter((f) => f.star > 1).length;
  const gap = starred(theirs) - starred(mine);
  if (gap > 1) say(0.35 + gap * 0.4, `${starred(mine) ? `${starred(theirs)} of theirs had two stars or more, against ${starred(mine)} of yours.` : `${starred(theirs)} of theirs had two stars or more, and none of yours did.`} Three of the same camera make a stronger one.`);

  const kit = (l: readonly Fighter[]) => sum(l, (f) => f.items.length);
  const bare = kit(theirs) - kit(mine);
  if (bare > 2) say(0.2 + bare * 0.22, kit(mine) ? `They carried ${kit(theirs)} pieces of kit and you carried ${kit(mine)}.` : `They carried ${kit(theirs)} pieces of kit and you carried none.`);

  const dealt = Math.max(1, sum(theirs, (f) => f.dealt));
  const top = theirs.reduce((a, b) => (b.dealt > a.dealt ? b : a));
  const share = top.dealt / dealt;
  if (share > 0.38 && theirs.length > 2) say(share * 2.4, `Their ${top.def.name.replace(/^The /, '')} did ${Math.round(share * 100)}% of the damage. ${top.range > 1 ? 'A Rangefinder jumps to the back and can reach it.' : 'Slow it or stun it, and it does far less.'}`);

  const taken = Math.max(1, sum(mine, (f) => f.taken));
  const flash = sum(mine, (f) => f.tookFlash) / taken;
  if (flash > 0.66) say(flash * 1.5, `${Math.round(flash * 100)}% of the damage you took was flash. Coating stops that.`);
  else if (flash < 0.25) say((1 - flash) * 1.2, `${Math.round((1 - flash) * 100)}% of the damage you took was shot damage. Armor stops that.`);

  // The hardest hitter has to live to be of any use.
  const star = mine.reduce((a, b) => (b.atk * b.speed * b.star > a.atk * a.speed * a.star ? b : a));
  if (!star.alive && star.fell !== null && star.range > 1 && star.fell < c.time * 0.45) {
    say(1.5 + (1 - star.fell / c.time), `Your ${star.def.name} was gone after ${count(Math.round(star.fell), 'second')}. Put something sturdier in front of it.`);
  }
  const silent = mine.filter((f) => !f.casts).length;
  if (mine.length > 2 && silent / mine.length > 0.55) say(0.5 + silent / mine.length, `${silent} of your ${mine.length} cameras never got to use their ability. Sturdier ones in front would buy them time.`);

  const left = theirs.filter((f) => f.alive);
  const health = sum(left, (f) => f.hp) / Math.max(1, sum(theirs, (f) => f.maxHp));
  if (left.length && health < 0.12) say(2.6, `That was close. ${left.length === 1 ? `Their last camera had ${Math.max(1, Math.round((left[0].hp / left[0].maxHp) * 100))}% of its health left.` : `They had ${Math.max(1, Math.round(health * 100))}% of their health left.`}`);

  return why.sort((a, b) => b[0] - a[0])[0]?.[1] ?? 'They were a little stronger all round. A second star or another trait can turn that.';
}
