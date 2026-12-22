import * as THREE from 'three';
import { PAIRS } from '../data/choices';
import type { UnitView } from '../render/unitView';
import { say } from '../voices';
import type { App } from './app';
import { pick } from './util';

/** Cameras don't just stand there between battles. Neighbours talk, and those with a history can't keep it to themselves. */
export class Chatter {
  private next = 4;
  private due: { at: number; run: () => void }[] = [];
  private t = 0;

  constructor(private readonly app: App) {}

  /** Two that know each other, wherever they are, or else two that happen to stand together. */
  private couple(): { a: number; b: number; old: boolean } | null {
    const units = this.app.me.units.filter((u) => this.app.views.has(u.uid));
    const known = PAIRS.flatMap((p) => {
      const [a, b] = [p.a, p.b].map((id) => units.find((u) => u.id === id));
      return a && b ? [{ a: a.uid, b: b.uid, old: true }] : [];
    });
    if (known.length && Math.random() < 0.62) return pick(known);
    if (units.length < 2) return null;
    const a = pick(units);
    const at = this.app.views.get(a.uid)!.root.position;
    const near = units.filter((u) => u !== a).map((u) => ({ u, d: this.app.views.get(u.uid)!.root.position.distanceTo(at) })).sort((p, q) => p.d - q.d)[0];
    return near.d < 3.2 ? { a: a.uid, b: near.u.uid, old: false } : null;
  }

  private talk(a: number, b: number, old: boolean) {
    const { views, stage, me } = this.app;
    const [va, vb] = [views.get(a)!, views.get(b)!];
    const still = (uid: number, v: UnitView) => views.get(uid) === v && !v.held;
    const towards = (v: UnitView, o: UnitView) => v.faceTowards(o.root.position.x - v.root.position.x, Math.abs(o.root.position.z - v.root.position.z) + 0.5);
    const at = (seconds: number, run: () => void) => this.due.push({ at: this.t + seconds, run: () => { if (still(a, va) && still(b, vb)) run(); } });
    towards(va, vb);
    at(0.3, () => { towards(vb, va); va.perform(old ? 'nod' : undefined); say(va.id, 'hello', 60); });
    at(1.05, () => { vb.perform(old ? 'hop' : undefined); say(vb.id, old ? 'cheer' : 'hello', 60); });
    if (old) {
      at(1.5, () => {
        va.perform('spin');
        const mid = va.top(new THREE.Vector3()).add(vb.top(new THREE.Vector3())).multiplyScalar(0.5);
        stage.fx.pop(mid.setY(mid.y + 0.25), 0.9, '#ffc2d0', 0.5);
      });
    }
    at(old ? 3 : 2.1, () => {
      for (const [uid, v] of [[a, va], [b, vb]] as const) v.face(me.units.find((u) => u.uid === uid)?.cell != null ? 0.6 : 0.3);
    });
  }

  /** `quiet` while there is something else to look at. */
  update(dt: number, quiet: boolean) {
    this.t += dt;
    const now = this.due.filter((d) => d.at <= this.t);
    this.due = this.due.filter((d) => d.at > this.t);
    for (const d of now) d.run();
    if (quiet || !this.app.stage.lively || (this.next -= dt) > 0) return;
    this.next = 5.5 + Math.random() * 6.5;
    const two = this.couple();
    if (two) this.talk(two.a, two.b, two.old);
  }
}
