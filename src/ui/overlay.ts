import type { Stage } from '../render/stage';
import type { UnitView } from '../render/unitView';
import { ITEM_BY_ID } from '../data/items';
import { itemUrl } from '../render/assets';
import * as THREE from 'three';
import { STATUS } from './icons';
import type { Status } from './icons';
import { tr } from './words';

export interface PlateInfo {
  star: number;
  items: readonly string[];
  /** Present only in battle. */
  bars?: { hp: number; shield: number; maxHp: number; mana: number; team: number };
  /** What is happening to it right now. */
  status?: readonly Status[];
}

interface Plate {
  el: HTMLDivElement;
  hp: HTMLElement;
  shield: HTMLElement;
  mana: HTMLElement;
  signs: HTMLElement;
  key: string;
  status: string;
  /** What each style was last set to. */
  wrote: Record<string, string>;
  box: Box;
  /** The lens of the camera it belongs to, while it looks our way. */
  eye: Area;
}

/** Part of the screen, by its middle. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where a plate wants to be (the middle of its lower edge), and how far it has been moved out of the way. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  dx: number;
  dy: number;
}

/** Set a style only if it changed: even writing the same value makes the browser check the layout again. */
export function write(done: Record<string, string>, slot: string, value: string, set: (v: string) => void) {
  if (done[slot] === value) return;
  done[slot] = value;
  set(value);
}

/**
 * Move overlapping plates apart, each along whichever way is shortest and never further than `most`
 * from its camera. `ease` is how much of the way to go now, so they glide instead of jumping.
 * `eyes` stay where they are, and plates get out of their way: a camera without its lens has no face.
 */
export function spread(boxes: readonly Box[], most: number, ease = 1, eyes: readonly Area[] = []) {
  const to = boxes.map(() => ({ x: 0, y: 0 }));
  for (let round = 0; round < 6; round++) {
    let moved = false;
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const [a, b, p, q] = [boxes[i], boxes[j], to[i], to[j]];
        const x = b.x + q.x - a.x - p.x;
        // Measured between the middles, since plates differ in height.
        const y = b.y - b.h / 2 + q.y - a.y + a.h / 2 - p.y;
        const over = [(a.w + b.w) / 2 - Math.abs(x), (a.h + b.h) / 2 - Math.abs(y)];
        if (over[0] <= 0 || over[1] <= 0) continue;
        moved = true;
        if (over[1] <= over[0]) {
          const s = ((y || i - j) < 0 ? -1 : 1) * over[1] * 0.5;
          p.y -= s;
          q.y += s;
        } else {
          const s = ((x || i - j) < 0 ? -1 : 1) * over[0] * 0.5;
          p.x -= s;
          q.x += s;
        }
      }
    }
    for (const [i, b] of boxes.entries()) {
      const t = to[i];
      for (const e of eyes) {
        const [w, h] = [(b.w + e.w) / 2, (b.h + e.h) / 2];
        const x = b.x + t.x - e.x;
        const y = b.y - b.h / 2 + t.y - e.y;
        if (!e.w || Math.abs(x) >= w || Math.abs(y) >= h) continue;
        moved = true;
        // Up, left or right, but not down over its own camera. It keeps to the way it went, or a bobbing lens would make it jump.
        const ways = [[0, -h - y, -b.dy], [-w - x, 0, -b.dx], [w - x, 0, b.dx]].map(([dx, dy, gone]) => ({ dx, dy, cost: Math.abs(dx + dy) - Math.max(0, gone) + (Math.abs(t.x + dx) > most || Math.abs(t.y + dy) > most ? 1e3 : 0) }));
        const way = ways.reduce((a, c) => (c.cost < a.cost ? c : a));
        t.x += way.dx;
        t.y += way.dy;
      }
    }
    for (const t of to) {
      t.x = Math.max(-most, Math.min(most, t.x));
      t.y = Math.max(-most, Math.min(most, t.y));
    }
    if (!moved) break;
  }
  boxes.forEach((b, i) => {
    b.dx += (to[i].x - b.dx) * ease;
    b.dy += (to[i].y - b.dy) * ease;
  });
}

/** Name plates above the cameras and the numbers that fly off them. */
export class Overlay {
  private readonly plates = new Map<number, Plate>();
  private readonly spare: HTMLSpanElement[] = [];
  private active = 0;
  private readonly at = new THREE.Vector3();
  /** Pixels in a rem, looked up now and then. */
  private rem = 16;
  /** The same for what is on a plate. Those in a battle are smaller on an upright phone. */
  private unit = 16;
  private measureIn = 0;
  private battle = false;
  /** Seconds since the last new plate. Cameras run to their places then, and plates have to keep up. */
  private age = 0;

  constructor(private readonly root: HTMLElement, private readonly stage: Stage) {}

  private make(): Plate {
    const el = document.createElement('div');
    el.className = 'plate';
    el.innerHTML = '<div class="signs"></div><div class="top"></div><div class="hp"><i></i><s></s></div><div class="mp"><i></i></div>';
    this.root.append(el);
    const [signs, hp, shield, mana] = ['.signs', '.hp i', '.hp s', '.mp i'].map((q) => el.querySelector<HTMLElement>(q)!);
    return { el, hp, shield, mana, signs, key: '', status: '', wrote: {}, box: { x: 0, y: 0, w: 0, h: 0, dx: 0, dy: 0 }, eye: { x: 0, y: 0, w: 0, h: 0 } };
  }

  sync(uid: number, view: UnitView, info: PlateInfo) {
    let p = this.plates.get(uid);
    if (!p) {
      this.plates.set(uid, (p = this.make()));
      this.age = 0;
    }
    const { bars, status = [] } = info;
    const key = `${info.star}|${info.items.join()}|${bars ? `${bars.team}|${Math.round(bars.maxHp)}` : ''}`;
    if (p.key !== key) {
      p.key = key;
      p.el.className = `plate${bars ? ` battle team${bars.team}` : ''}`;
      p.el.querySelector('.top')!.innerHTML =
        `<span class="stars s${info.star}">${'★'.repeat(info.star)}</span>${info.items.map((i) => `<img class="${ITEM_BY_ID[i].from ? 'pro' : ''}" src="${itemUrl(i)}" alt="">`).join('')}`;
      if (bars) p.el.style.setProperty('--seg', `${(300 / bars.maxHp) * 100}%`);
    }
    const signs = status.join();
    if (p.status !== signs) {
      p.status = signs;
      p.signs.innerHTML = status.map((s) => `<span class="${s}">${STATUS[s].icon}</span>`).join('');
    }
    if (bars) {
      const total = Math.max(bars.maxHp, bars.hp + bars.shield);
      const { hp, shield, mana, wrote } = p;
      write(wrote, 'hp', `${(bars.hp / total) * 100}%`, (v) => (hp.style.width = v));
      write(wrote, 'shield', `${(bars.shield / total) * 100}%`, (v) => (shield.style.width = v));
      write(wrote, 'mana', `${bars.mana * 100}%`, (v) => (mana.style.width = v));
    }
    this.at.copy(view.root.position).setY(view.root.position.y + view.height * view.size + 0.22);
    const s = this.stage.toScreen(this.at);
    p.box.x = s.x;
    p.box.y = s.y;
    p.box.w = Math.max(bars ? 5.2 : 1, info.star * 0.9 + info.items.length * 1.5) * this.unit;
    p.box.h = ((info.items.length ? 1.4 : 1) + (bars ? 1.1 : 0) + (signs ? 1.15 : 0)) * this.unit;
    const { eye } = p;
    eye.w = eye.h = 0;
    const seen = view.facing(this.stage.camera.position);
    if (seen <= 0) return;
    const middle = this.stage.toScreen(view.muzzleWorld(this.at));
    const rim = this.stage.toScreen(view.rimWorld(this.at));
    // The round lens in a square, less the corners. Narrower when it looks past us.
    eye.h = Math.hypot(rim.x - middle.x, rim.y - middle.y) * 1.9;
    eye.w = eye.h * seen;
    Object.assign(eye, middle);
  }

  /** Put the plates in place, once all of them have been synced. */
  settle(dt: number) {
    if ((this.measureIn -= dt) <= 0) {
      this.measureIn = 1;
      this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
    }
    const all = [...this.plates.values()];
    // A battle has other plates than the shop, so look whenever the kind changes.
    const kind = all[0]?.el.className.includes('battle') ?? false;
    if (all.length && (kind !== this.battle || this.measureIn === 1)) {
      this.battle = kind;
      this.unit = parseFloat(getComputedStyle(all[0].el).fontSize);
    }
    this.age += dt;
    const pace = this.age < 1.2 ? 20 : 4;
    spread(all.map((p) => p.box), 2.4 * this.rem, 1 - Math.exp(-dt * pace), all.map((p) => p.eye));
    for (const { el, wrote, box } of all) {
      write(wrote, 'at', `translate(${(box.x + box.dx).toFixed(1)}px,${(box.y + box.dy).toFixed(1)}px) translate(-50%,-100%)`, (v) => (el.style.transform = v));
    }
  }

  remove(uid: number) {
    this.plates.get(uid)?.el.remove();
    this.plates.delete(uid);
  }

  /** Drop plates for units that are gone. */
  keep(uids: Set<number>) {
    for (const uid of [...this.plates.keys()]) if (!uids.has(uid)) this.remove(uid);
  }

  /** Words that are up just now, with the room they take and until when. */
  private words: { x: number; y: number; w: number; until: number }[] = [];
  /** When each camera last had something said about it that isn't worth repeating at once. */
  private readonly said = new Map<string, number>();

  /** Nearest free height for a line of words, or null if everything around is taken. */
  private room(x: number, y: number, w: number): number | null {
    const now = performance.now();
    const line = 1.45 * this.rem;
    this.words = this.words.filter((o) => o.until > now);
    const plates = [...this.plates.values()].map(({ box: b }) => ({ x: b.x + b.dx, y: b.y + b.dy - b.h / 2, w: b.w, h: b.h }));
    for (const step of [0, 1, -1, 2, -2, 3]) {
      const at = y + step * line;
      const hit = this.words.some((o) => Math.abs(o.y - at) < line * 0.95 && Math.abs(o.x - x) < (o.w + w) / 2)
        || plates.some((p) => Math.abs(p.y - at) < (p.h + line) / 2 - 2 && Math.abs(p.x - x) < (p.w + w) / 2 - 4);
      if (!hit) return at;
    }
    return null;
  }

  /** `about` is whose words they are, so that the same thing isn't said twice in a row. */
  float(at: THREE.Vector3, text: string, kind: string, about?: number) {
    if (this.active > 45) return;
    text = tr(text);
    const s = this.stage.toScreen(at);
    if (kind.startsWith('name') || kind === 'miss') {
      const now = performance.now();
      const key = `${about}${text}`;
      if (about !== undefined && now - (this.said.get(key) ?? -1e9) < 900) return;
      const w = (text.length * 0.56 + 1) * 1.2 * this.rem;
      const y = this.room(s.x, s.y, w);
      if (y === null) {
        // A name is worth a squeeze. A miss is not.
        if (kind === 'miss') return;
      } else s.y = y;
      this.words.push({ x: s.x, y: s.y, w, until: now + (kind === 'miss' ? 450 : 1050) });
      if (about !== undefined) this.said.set(key, now);
    }
    const el = this.spare.pop() ?? document.createElement('span');
    el.translate = false;
    el.className = `float ${kind}`;
    el.textContent = text;
    this.root.append(el);
    this.active++;
    const name = kind.startsWith('name');
    const dx = name || kind === 'miss' ? 0 : (Math.random() - 0.5) * 46;
    const rise = name ? 10 : 46;
    const base = `translate(${s.x + dx * 0.4}px,${s.y}px) translate(-50%,-50%)`;
    const done = () => {
      el.remove();
      this.active--;
      this.spare.push(el);
    };
    el.animate(
      name ? [
        { transform: `${base} translate(0,${rise}px) scale(.8)`, opacity: 0 },
        { transform: base, opacity: 1, offset: 0.14 },
        { transform: base, opacity: 1, offset: 0.8 },
        { transform: base, opacity: 0 },
      ] : [
        { transform: `${base} scale(.6)`, opacity: 0 },
        { transform: `${base} translate(${dx * 0.3}px,-${rise * 0.6}px) scale(1.08)`, opacity: 1, offset: 0.25 },
        { transform: `${base} translate(${dx * 0.6}px,-${rise}px) scale(1)`, opacity: 0 },
      ],
      { duration: name ? 1200 : 700, easing: 'ease-out' },
    ).onfinish = done;
  }
}
