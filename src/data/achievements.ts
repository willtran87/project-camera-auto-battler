import { PAIRS } from './choices';
import { PRO_ITEMS } from './items';
import { MASTERY, levelOf, pointsOf } from './mastery';
import { PUZZLES } from './puzzles';
import { UNITS, unitDef } from './units';
import type { Profile } from '../app/profile';
import { BOSSES } from '../game/schedule';
import type { Game } from '../game/state';

export interface AchievementDef {
  id: string;
  name: string;
  text: string;
  /** Progress towards it as [so far, goal]. Read after each round and at the end of a run. */
  progress: (p: Profile, g: Game | null) => [number, number];
}

const yes = (v: unknown): [number, number] => [v ? 1 : 0, 1];
const me = (g: Game | null) => g?.players.find((p) => p.human) ?? null;
/** Won the whole thing, which stays true through endless mode. */
const wonRun = (g: Game | null) => me(g)?.place === 1 || (g?.endless ?? 0) > 0;

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first', name: 'First exposure', text: 'Win a battle.', progress: (p, g) => yes(p.battles > 0 || (g?.stats.streak ?? 0) > 0) },
  { id: 'podium', name: 'In the frame', text: 'Finish a run in the top four.', progress: (_, g) => yes(me(g)?.place && me(g)!.place! <= 4) },
  { id: 'winner', name: 'Cover shot', text: 'Win a run.', progress: (_, g) => yes(wonRun(g)) },
  { id: 'manual', name: 'Full manual', text: 'Win a run on Manual.', progress: (_, g) => yes(wonRun(g) && g!.mode === 'manual') },
  { id: 'push3', name: 'Stopped down', text: 'Win on Manual +3 or higher.', progress: (_, g) => yes(wonRun(g) && g!.mode === 'manual' && g!.push >= 3) },
  { id: 'push5', name: 'No light meter', text: 'Win on Manual +5.', progress: (_, g) => yes(wonRun(g) && g!.mode === 'manual' && g!.push >= 5) },
  { id: 'star3', name: 'Enlargement', text: 'Own a three-star camera.', progress: (_, g) => yes(g?.stats.threeStars.length) },
  { id: 'bigstar', name: 'Museum piece', text: 'Own a three-star camera that costs 4 or 5 gold.', progress: (_, g) => yes(g?.stats.threeStars.some((id) => unitDef(id).cost >= 4)) },
  { id: 'boss', name: 'Tilt and shift', text: 'Beat a boss.', progress: (p, g) => yes(p.bosses + (g?.stats.bosses ?? 0)) },
  { id: 'boss2', name: 'Large format', text: 'Beat two bosses in one run.', progress: (_, g) => [Math.min(2, g?.stats.bosses ?? 0), 2] },
  { id: 'pair', name: 'Hot shoe', text: 'Find a secret pair.', progress: (p) => yes(p.pairs.length) },
  { id: 'pairs', name: 'Complete the set', text: 'Find every secret pair.', progress: (p) => [p.pairs.length, PAIRS.length] },
  { id: 'pro', name: 'Better together', text: 'Combine two pieces of kit.', progress: (p) => yes(p.pro.length) },
  { id: 'pros', name: 'Fully equipped', text: 'Make every piece of combined kit.', progress: (p) => [p.pro.length, PRO_ITEMS.length] },
  { id: 'rare', name: 'Limited edition', text: 'Reach the rarest level of a trait.', progress: (_, g) => yes(g?.stats.rare.length) },
  { id: 'streak', name: 'Continuous high', text: 'Win six battles in a row.', progress: (_, g) => [Math.min(6, g?.stats.streak ?? 0), 6] },
  { id: 'close', name: 'By a hair', text: 'Win a battle with less than a fifth of one camera left.', progress: (_, g) => yes(g?.stats.closest && g.stats.closest.left < 0.2) },
  { id: 'bighit', name: 'Overexposed', text: 'Land a single hit for 3,000 damage.', progress: (_, g) => [Math.min(3000, g?.stats.best?.n ?? 0), 3000] },
  { id: 'safe', name: 'Lens cap on', text: 'Win a run without dropping below 50 health.', progress: (_, g) => yes(wonRun(g) && g!.log.every((l) => l.hp[0] >= 50)) },
  { id: 'nemesis', name: 'Red eye removed', text: 'Beat your nemesis.', progress: (p) => yes(p.nemesisBeaten) },
  { id: 'cameras', name: 'Gear acquisition syndrome', text: 'Field every camera at least once.', progress: (p) => [p.fielded.length, UNITS.length] },
  { id: 'daily', name: 'Daily habit', text: 'Finish a daily shoot.', progress: (p) => yes(Object.keys(p.daily).length) },
  { id: 'daily5', name: 'Photo a day', text: 'Finish five daily shoots.', progress: (p) => [Math.min(5, Object.keys(p.daily).length), 5] },
  { id: 'endless5', name: 'Bulb mode', text: 'Reach wave 5 in endless mode.', progress: (p) => [Math.min(5, p.wave), 5] },
  { id: 'endless10', name: 'Star trails', text: 'Reach wave 10 in endless mode.', progress: (p) => [Math.min(10, p.wave), 10] },
  { id: 'friend', name: 'Photo walk', text: "Finish higher than a friend's team.", progress: (_, g) => {
    const friend = g?.players.find((p) => p.tape);
    return yes(friend?.place && (me(g)?.place ?? 9) < friend.place);
  } },
  { id: 'giants', name: 'Studio clearance', text: 'Beat every boss there is.', progress: (p) => [p.giants.length, BOSSES.length] },
  { id: 'quick', name: 'Instant print', text: 'Win a quick run.', progress: (_, g) => yes(wonRun(g) && g!.quick) },
  { id: 'twist', name: 'Special effects', text: 'Win a run with a twist.', progress: (_, g) => yes(wonRun(g) && g!.twist) },
  { id: 'puzzle', name: 'Problem solved', text: 'Solve a puzzle.', progress: (p) => yes(p.solved.length) },
  { id: 'puzzles', name: 'Perfectly composed', text: 'Solve every puzzle.', progress: (p) => [p.solved.length, PUZZLES.length] },
  { id: 'known', name: 'Old companions', text: 'Bring a camera to its highest level of mastery.', progress: (p) => yes(Object.values(p.mastery).some((t) => levelOf(pointsOf(t)) === MASTERY.length)) },
  { id: 'table', name: 'Group portrait', text: 'Finish a run with friends.', progress: (_, g) => yes(g?.live && me(g)?.place) },
];
