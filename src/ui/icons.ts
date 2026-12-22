import type { BrandId, ClassId, TraitId } from '../data/types';

export const BRAND: Record<BrandId, { colour: string; ink: string; mark: string }> = {
  cannon: { colour: '#c8102e', ink: '#fff', mark: 'C' },
  nikkon: { colour: '#f4c90a', ink: '#1d1d1b', mark: 'N' },
  sonny: { colour: '#ee6c1a', ink: '#fff', mark: 'S' },
  fudgifilm: { colour: '#158a50', ink: '#fff', mark: 'F' },
  leeka: { colour: '#e2202c', ink: '#fff', mark: 'L' },
  hassleblad: { colour: '#5d6870', ink: '#fff', mark: 'H' },
  polaroyd: { colour: '#f7f7f5', ink: '#1d1d1b', mark: 'P' },
  gobro: { colour: '#1d86e0', ink: '#fff', mark: 'G' },
  redd: { colour: '#1c1d20', ink: '#ff3b3b', mark: 'R' },
  pentacks: { colour: '#3d7d3a', ink: '#fff', mark: 'P' },
  olympuss: { colour: '#24439c', ink: '#ffd23c', mark: 'O' },
  kodakk: { colour: '#fab617', ink: '#c3121f', mark: 'K' },
  djeye: { colour: '#3b4148', ink: '#fff', mark: 'D' },
  loggitek: { colour: '#12b6c4', ink: '#08282c', mark: 'L' },
};

const CLASS: Record<ClassId, string> = {
  slr: '<path d="M3 9h4l2.5-4h5L17 9h4v10H3z"/><circle cx="12" cy="13.5" r="3.2"/>',
  mirrorless: '<path d="M3 7h18v11H3z"/><circle cx="13.5" cy="12.5" r="3.4"/><path d="M6 10v5"/>',
  compact: '<rect x="4" y="8" width="16" height="10" rx="2.5"/><circle cx="12" cy="13" r="2.4"/><path d="M15.5 8V5h3v3"/>',
  rangefinder: '<path d="M3 9V6h4M21 9V6h-4M3 15v3h4M21 15v3h-4"/><path d="M10 10.5h4v3h-4z"/>',
  medium: '<path d="M4 4h16v16H4z"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
  instant: '<path d="M5 3h14v18H5z"/><path d="M7.5 5.5h9v9h-9z"/>',
  action: '<rect x="4" y="6" width="16" height="13" rx="3"/><circle cx="15.5" cy="10.5" r="2"/><path d="M8 3h5M6.5 15l2.5-3 2 2"/>',
  drone: '<rect x="8.500" y="10" width="7" height="6" rx="1.500"/><path d="M8.500 11.500 5.500 8M15.500 11.500 18.500 8M2.500 7.500h6M15.500 7.500h6M9 19h6"/>',
  toy: '<path d="M3.500 6h17v13h-17z"/><circle cx="10" cy="13" r="3"/><path d="M15.500 9h2.500M3.500 16h3M13.500 16h7"/>',
  webcam: '<circle cx="12" cy="9.500" r="6"/><circle cx="12" cy="9.500" r="2.200"/><path d="M12 15.500V18M7 20.500c1-1.700 2.800-2.500 5-2.500s4 .8 5 2.500"/>',
  cinema: '<path d="M4 10h16v9H4z"/><path d="M4 10l15-5.5 1 2.600L8 10M8.5 8.300l2-2.400M13.5 6.5l2-2.400"/>',
};

export const isBrand = (id: TraitId): id is BrandId => id in BRAND;

export function traitIcon(id: TraitId): string {
  if (isBrand(id)) {
    const b = BRAND[id];
    return `<span class="mark mark-${id}" style="--c:${b.colour};--i:${b.ink}" aria-hidden="true">${b.mark}</span>`;
  }
  return `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true">${CLASS[id as ClassId]}</svg>`;
}

/** Red grease-pencil ring, the way picks are marked on a contact sheet. */
export const PENCIL_RING =
  '<svg class="pencil" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M60 2.5C28 .5 4 1 2 12-.5 34 0 74 2.5 90 6 99 32 99 58 98.5 84 98 96.5 97 98 86 100.5 62 99 24 97.5 11 94 1.5 66 .8 36 4"/></svg>';

export type Status = 'stun' | 'mute' | 'mark' | 'slow' | 'haste' | 'shield' | 'guard' | 'heal';

const sign = (inside: string) => `<svg viewBox="0 0 16 16" aria-hidden="true">${inside}</svg>`;
/** Signs above a camera in battle: what each looks like and what it means. Told apart by shape first, colour second. */
export const STATUS: Record<Status, { icon: string; name: string }> = {
  stun: { icon: sign('<path d="M3 4h5L3 12h5M10 3h3.500l-3.500 5h3.500"/>'), name: 'Stunned' },
  mute: { icon: sign('<circle cx="8" cy="8" r="5.200"/><path d="M4.500 4.500l7 7"/>'), name: 'Gains no exposure' },
  mark: { icon: sign('<circle cx="8" cy="8" r="3.600"/><path d="M8 1.500v4M8 10.500v4M1.500 8h4M10.500 8h4"/>'), name: 'Takes more damage' },
  slow: { icon: sign('<path d="M3.500 3.500 8 7.500l4.500-4M3.500 8.500l4.500 4 4.500-4"/>'), name: 'Attacks slower' },
  haste: { icon: sign('<path d="M3.500 7.500 8 3.500l4.500 4M3.500 12.500l4.500-4 4.500 4"/>'), name: 'Attacks faster' },
  shield: { icon: sign('<path class="fill" d="M8 1.800 13.200 3.600v4c0 3.200-2.200 5.400-5.200 6.600-3-1.200-5.200-3.400-5.200-6.600v-4z"/>'), name: 'Shielded' },
  guard: { icon: sign('<path d="M8 1.800 13.200 3.600v4c0 3.200-2.200 5.400-5.200 6.600-3-1.200-5.200-3.400-5.200-6.600v-4z"/>'), name: 'Hard to hurt' },
  heal: { icon: sign('<path class="fill" d="M6.200 2.500h3.600v3.700h3.700v3.600H9.800v3.700H6.200V9.800H2.500V6.200h3.700z"/>'), name: 'Healing' },
};
