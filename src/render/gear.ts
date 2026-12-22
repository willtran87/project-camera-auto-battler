import * as THREE from 'three';
import { ITEM_BY_ID } from '../data/items';
import { LOOK_BY_ID } from '../data/looks';
import type { LookKind } from '../data/looks';
import { OWN_FINISHES } from '../data/mastery';
import { bodyOf } from './assets';
import type { Figure, ModelBatch } from './batch';

/** What the team wears, and the finish of single cameras. */
export type Looks = Record<LookKind, string> & { own?: Record<string, string> };

type Side = 'top' | 'left' | 'right' | 'corner' | 'front' | 'back' | 'around';
const SIDE: Record<string, Side> = {
  speedlight: 'top', raincover: 'top', cloth: 'top', tele: 'left', nifty: 'left', grip: 'right', sdcard: 'right', uvfilter: 'corner', tripod: 'back', strap: 'around',
  mirrorbox: 'top', helmet: 'top', propellers: 'top', digiback: 'back', instantback: 'back', cinecage: 'right', leakytape: 'left', reddot: 'front',
};
/** Order along the top: the middle first, then the shoulders. */
const SHELF = [1, 0, 2];
const SHELF_X = [-0.32, 0, 0.32];

/** Everything a camera wears: its kit, and the strap and pin its owner picked. */
export class Gear {
  private worn: Figure[] = [];
  private key = '';

  constructor(private readonly id: string, private readonly batch: ModelBatch, private readonly on: THREE.Object3D) {}

  wear(items: readonly string[], looks?: Looks) {
    const key = `${items.join()}|${looks ? `${looks.strap}|${looks.sticker}` : ''}`;
    if (key === this.key) return;
    this.dispose();
    this.key = key;
    const { box, shelf } = bodyOf(this.id);
    const [left, right, , top, back] = box;
    const wide = Math.min(right, -left);
    const used: Record<string, number> = {};
    const put = (model: string, place: (o: THREE.Object3D) => void, tint?: string) => {
      if (!this.batch.has(model)) return;
      const f = this.batch.spawn(model);
      place(f.root);
      if (tint) f.tint(new THREE.Color(tint));
      this.on.add(f.root);
      this.worn.push(f);
    };
    // Combined kit shows both the pieces it was made from.
    for (const piece of new Set(items.flatMap((i) => ITEM_BY_ID[i].from ?? [i]))) {
      const side = SIDE[piece];
      const n = (used[side] = (used[side] ?? 0) + 1) - 1;
      put(`kit_${piece}`, (o) => {
        switch (side) {
          case 'top': {
            const at = SHELF[n % 3];
            o.position.set(SHELF_X[at], shelf[at] - 0.015, -0.02);
            break;
          }
          case 'left':
            o.position.set(left + 0.03, top * (n ? 0.72 : 0.36), 0);
            // Turned about the lens, so the glass still faces forwards.
            o.rotation.z = Math.PI;
            break;
          // High up on the side of the shutter button, where such things are worn.
          case 'front': o.position.set(-wide * 0.7, top * 0.76, 0.19); break;
          case 'right': o.position.set(right - 0.03, top * (n ? 0.74 : 0.4), 0); break;
          case 'corner': o.position.set(right * 0.72, shelf[2] - 0.02, 0.1); break;
          case 'back': o.position.set(0, top * 0.5, Math.max(back, -0.5) + 0.02); break;
          case 'around':
            o.position.set(0, top * 0.92, 0);
            o.scale.set(wide / 0.53, Math.min(1, (top * 0.86) / 0.78), 1);
            break;
        }
      });
    }
    const strap = looks && LOOK_BY_ID[looks.strap]?.colour;
    if (strap && !used.around) {
      put('lookstrap', (o) => {
        o.position.set(0, top * 0.92, 0);
        o.scale.set(wide / 0.5, Math.min(1, (top * 0.84) / 0.71), 1);
      }, strap);
    }
    if (looks && LOOK_BY_ID[looks.sticker]?.kind === 'sticker' && looks.sticker !== 'sticker-none') {
      // Pinned to the front, low on the side away from the lettering.
      put(looks.sticker, (o) => {
        o.position.set(wide * 0.72, top * 0.2, 0.19);
        o.rotation.z = -0.2;
      });
    }
  }

  /** Follow the camera. Its own matrices must be up to date. */
  sync(visible: boolean) {
    for (const f of this.worn) f.follow(visible);
  }

  dispose() {
    for (const f of this.worn) {
      f.root.removeFromParent();
      f.dispose();
    }
    this.worn = [];
    this.key = '';
  }
}

/** A camera you know well can have a finish of its own. Otherwise it wears what the whole team wears. */
export const finishOf = (looks?: Looks, id = '') => OWN_FINISHES[looks?.own?.[id] ?? '']?.colour ?? (looks && LOOK_BY_ID[looks.finish]?.colour) ?? '#ffffff';
