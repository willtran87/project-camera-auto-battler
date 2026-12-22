import type { Stage } from '../render/stage';
import type { UnitView } from '../render/unitView';
import { ITEM_BY_ID } from '../data/items';
import { itemUrl } from '../render/assets';
import * as THREE from 'three';

export interface PlateInfo {
  star: number;
  items: readonly string[];
  /** Present only in battle. */
  bars?: { hp: number; shield: number; maxHp: number; mana: number; team: number };
}

interface Plate {
  el: HTMLDivElement;
  hp: HTMLElement;
  shield: HTMLElement;
  mana: HTMLElement;
  key: string;
  /** What each style was last set to. */
  wrote: Record<string, string>;
}

/** Set a style only if it changed: even writing the same value makes the browser check the layout again. */
export function write(done: Record<string, string>, slot: string, value: string, set: (v: string) => void) {
  if (done[slot] === value) return;
  done[slot] = value;
  set(value);
}

/** Name plates above the cameras and the numbers that fly off them. */
export class Overlay {
  private readonly plates = new Map<number, Plate>();
  private readonly spare: HTMLSpanElement[] = [];
  private active = 0;
  private readonly at = new THREE.Vector3();

  constructor(private readonly root: HTMLElement, private readonly stage: Stage) {}

  private make(): Plate {
    const el = document.createElement('div');
    el.className = 'plate';
    el.innerHTML = '<div class="top"></div><div class="hp"><i></i><s></s></div><div class="mp"><i></i></div>';
    this.root.append(el);
    const [hp, shield, mana] = [el.querySelector('.hp i'), el.querySelector('.hp s'), el.querySelector('.mp i')] as HTMLElement[];
    return { el, hp, shield, mana, key: '', wrote: {} };
  }

  sync(uid: number, view: UnitView, info: PlateInfo) {
    let p = this.plates.get(uid);
    if (!p) this.plates.set(uid, (p = this.make()));
    const { bars } = info;
    const key = `${info.star}|${info.items.join()}|${bars ? `${bars.team}|${Math.round(bars.maxHp)}` : ''}`;
    if (p.key !== key) {
      p.key = key;
      p.el.className = `plate${bars ? ` battle team${bars.team}` : ''}`;
      p.el.firstElementChild!.innerHTML =
        `<span class="stars s${info.star}">${'★'.repeat(info.star)}</span>${info.items.map((i) => `<img class="${ITEM_BY_ID[i].from ? 'pro' : ''}" src="${itemUrl(i)}" alt="">`).join('')}`;
      if (bars) p.el.style.setProperty('--seg', `${(300 / bars.maxHp) * 100}%`);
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
    const { el } = p;
    write(p.wrote, 'at', `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) translate(-50%,-100%)`, (v) => (el.style.transform = v));
  }

  remove(uid: number) {
    this.plates.get(uid)?.el.remove();
    this.plates.delete(uid);
  }

  /** Drop plates for units that are gone. */
  keep(uids: Set<number>) {
    for (const uid of [...this.plates.keys()]) if (!uids.has(uid)) this.remove(uid);
  }

  float(at: THREE.Vector3, text: string, kind: string) {
    if (this.active > 45) return;
    const s = this.stage.toScreen(at);
    const el = this.spare.pop() ?? document.createElement('span');
    el.className = `float ${kind}`;
    el.textContent = text;
    this.root.append(el);
    this.active++;
    const dx = (Math.random() - 0.5) * 46;
    const rise = kind === 'name' ? 34 : 46;
    const base = `translate(${s.x + dx * 0.4}px,${s.y}px) translate(-50%,-50%)`;
    const done = () => {
      el.remove();
      this.active--;
      this.spare.push(el);
    };
    el.animate(
      [
        { transform: `${base} scale(.6)`, opacity: 0 },
        { transform: `${base} translate(${dx * 0.3}px,-${rise * 0.6}px) scale(1.08)`, opacity: 1, offset: 0.25 },
        { transform: `${base} translate(${dx * 0.6}px,-${rise}px) scale(1)`, opacity: 0 },
      ],
      { duration: kind === 'name' ? 1000 : 700, easing: 'ease-out' },
    ).onfinish = done;
  }
}
