import type { Fighter } from '../sim/combat';
import type { Status } from './icons';

/** Everything that is happening to a camera right now, the bad things first. */
export function statusOf(f: Fighter, time: number, healing: boolean): Status[] {
  const speed = f.buffSum('haste');
  const guarded = f.buffSum('armor') + f.buffSum('coat') + f.buffSum('reduce') + f.buffSum('dodge') > 0;
  return ([
    ['stun', time < f.stunUntil], ['mute', time < f.mutedUntil], ['mark', f.buffSum('mark') > 0], ['slow', speed < -0.05],
    ['haste', speed > 0.05], ['shield', f.shield > 1], ['guard', guarded && f.shield <= 1], ['heal', healing],
  ] as [Status, boolean][]).filter(([, on]) => on).map(([s]) => s);
}
