import * as THREE from 'three';
import { sound } from '../audio';
import { music } from '../music';
import { say } from '../voices';
import type { BrandId, TraitId } from '../data/types';
import { TRAITS } from '../data/traits';
import { Combat, DT } from '../sim/combat';
import type { Fighter, Team } from '../sim/combat';
import type { CombatEvent } from '../sim/events';
import { cellsWithin, colOf } from '../sim/hex';
import { BRAND, isBrand } from '../ui/icons';
import type { Overlay } from '../ui/overlay';
import { statusOf } from '../ui/status';
import type { Assets } from './assets';
import type { Looks } from './gear';
import { FALL, INSIDES } from './moves';
import { LOOKS } from './shows';
import type { Moment } from './shows';
import { Regalia } from './regalia';
import { boardPos } from './stage';
import type { Stage } from './stage';
import { UnitView } from './unitView';

/** The two teams come on, size each other up, and begin. */
const INTRO = 1.85;
const FACE_OFF = 0.95;
/** A boss takes its time. */
const BOSS_INTRO = 2.7;
/** How long the last knockout takes, in real seconds, and how slowly. */
const FINALE = 1.15;
const FINALE_RATE = 0.16;
/** How much larger an ability's prop is with one, two and three stars. */
const SHOW = [1, 1.14, 1.5];
/** Real seconds between two hit pauses, so a busy battle doesn't stutter. */
const PAUSE_GAP = 0.45;

/** Colours that show up as light on any paper. */
export function lightOf(brand: BrandId | null): string {
  if (!brand) return '#ffd36b';
  return brand === 'redd' ? '#ff3b3b' : brand === 'polaroyd' ? '#58b7ea' : brand === 'djeye' ? '#8fd0ff' : BRAND[brand].colour;
}
const traitLight = (id: TraitId) => (isBrand(id) ? lightOf(id) : '#ffffff');

/** The colours of the two sides, as the health bars have them. */
const sideColours = () => {
  const s = getComputedStyle(document.documentElement);
  return ['--ours', '--theirs'].map((n) => s.getPropertyValue(n).trim() || '#ffffff');
};

/** Moments the interface joins in with. */
export interface BattleHooks {
  signature(f: Fighter): void;
  overtime(): void;
  /** One of your cameras is on its own against others. */
  clutch(on: boolean): void;
  /** Something the people at the table have feelings about. `where` it happened. */
  felt?(what: 'down' | 'signature' | 'end', team: Team | null, where: THREE.Vector3 | null): void;
  /** The last knockout has just been drawn, in slow motion. */
  finale(winner: Team | null, around: THREE.Vector3[]): void;
}

/** Plays a battle: advances the sim in real time and turns its events into movement, light and noise. */
export class BattleView {
  readonly views = new Map<number, UnitView>();
  speed = 1;
  finished = false;
  /** Holds everything where it is. */
  paused = false;
  /** The camera being looked at, whose target lights up too. */
  inspected: number | null = null;
  /** How fast the battle is running compared to the clock on the wall, everything included. */
  rate = 1;
  /** Sim steps taken, so battles elsewhere can keep up. */
  steps = 0;
  private clock = 0;
  private lag = 0;
  private later: { at: number; run: () => void }[] = [];
  private readonly fighters = new Map<number, Fighter>();
  private readonly pending = new Map<number, { shot: number; flash: number; heal: number; crit: boolean; at: number }>();
  private readonly extra: UnitView[] = [];
  /** Real seconds of hit pause left, and since the last one. */
  private hold = 0;
  private sinceHold = 9;
  /** Real seconds of slow motion left. */
  private slow = 0;
  private slowRate = 1;
  private smokeIn = 0;
  private lone: Fighter | null = null;
  private beatIn = 0;
  private readonly m = new THREE.Matrix4();
  /** What each camera's traits put under it. */
  private readonly aura = new Map<number, string>();
  /** Until when each camera counts as being healed. */
  private readonly healing = new Map<number, number>();
  private readonly intro: number;
  private readonly regalia: Regalia;
  private readonly colours = sideColours();

  constructor(
    private readonly stage: Stage,
    private readonly assets: Assets,
    private readonly overlay: Overlay,
    readonly combat: Combat,
    own: Map<number, UnitView>,
    private readonly hooks: BattleHooks,
    /** Whose side the drama is on, or null when watching strangers. */
    private readonly mine: Team | null = 0,
    looks?: Looks,
  ) {
    overlay.keep(new Set());
    const started = combat.time > 0;
    const boss = combat.fighters.find((f) => f.def.big && f.def.big > 1);
    this.intro = boss && !started ? BOSS_INTRO : INTRO;
    this.regalia = new Regalia(stage.cameras);
    if (!started && !boss) stage.swoop();
    if (started) this.clock = this.intro;
    let i = 0;
    for (const f of combat.fighters) {
      this.fighters.set(f.uid, f);
      if (!f.alive) continue;
      let v = f.team === mine ? own.get(f.uid) : undefined;
      const home = boardPos(f.cell);
      if (!v) {
        v = new UnitView(f.def.id, stage.cameras, f.star, f.team === mine ? looks : undefined);
        const side = f.team === 0 ? -1 : 1;
        if (started) {
          v.put(home);
          v.face(side * -1.2, true);
        } else if (f === boss) {
          this.bigEntrance(v, f, home, side);
        } else {
          v.put(home.clone().add(new THREE.Vector3(9 * side, 0, 0)));
          v.face(side * -1.2, true);
          const view = v;
          this.after(0.05 + i++ * 0.06, () => {
            view.leapTo(home, 0.45);
            sound.place();
          });
        }
        this.extra.push(v);
      }
      v.wear(f.items);
      v.idle(false);
      v.watch(null);
      v.faceTowards(f.team === 0 ? 1 : -1, 0);
      this.views.set(f.uid, v);
    }
    this.enter(started);
    if (!started && !boss) this.faceOff();
  }

  /** Both sides limber up, the two in front exchange a look, and somebody sets off a flash. */
  private faceOff() {
    const { stage } = this;
    for (const team of [0, 1] as const) {
      const own = this.combat.fighters.filter((f) => f.team === team && f.alive).sort((a, b) => (team ? colOf(a.cell) - colOf(b.cell) : colOf(b.cell) - colOf(a.cell)));
      own.forEach((f, i) => this.after(FACE_OFF + team * 0.22 + i * 0.035, () => this.views.get(f.uid)!.perform(i === 0 ? 'stretch' : 'hop')));
      if (own[0]) this.after(FACE_OFF + 0.08 + team * 0.22, () => { sound.place(); say(own[0].def.id, 'shout', 60); });
    }
    this.after(INTRO - 0.2, () => {
      stage.fx.pop(new THREE.Vector3(0, 1.1, -3.7), 2.6, '#ffffff', 0.3);
      sound.flash();
    });
  }

  /** The lights go down, and something large arrives. */
  private bigEntrance(v: UnitView, f: Fighter, home: THREE.Vector3, side: number) {
    const { stage } = this;
    v.face(side * -1.2, true);
    this.after(0, () => {
      stage.dim(0.75);
      stage.focus(home, 0.35);
      music.end('boss');
    });
    const land = f.def.id === 'obscura' ? 1.35 : 1.75;
    // Up out of the paper, a beep at a time, already watching.
    const rises = f.def.id === 'panopticam';
    if (f.def.id === 'obscura') {
      // Dropped from the sky, like a house.
      v.put(home.clone().setY(13));
      this.after(land - 0.55, () => v.fallTo(home, 0.55));
    } else if (rises) {
      v.put(home.clone().setY(-4.6));
      this.after(0.15, () => v.walkTo(home, land - 0.15));
      for (let t = 0.2; t < land; t += 0.3) {
        this.after(t, () => {
          stage.jolt(0.16);
          sound.focus();
          stage.fx.ring(home, 1.9, '#ff4a4a', 0.4);
        });
      }
    } else {
      // On foot, and every step shakes the table.
      v.put(home.clone().add(new THREE.Vector3(8.5 * side, 0, 0)));
      this.after(0.1, () => v.walkTo(home, land - 0.1));
      for (let t = 0.35; t < land; t += 0.35) {
        this.after(t, () => {
          stage.jolt(0.4);
          sound.thump();
          stage.fx.ring(v.root.position, 1.5, '#ffffff', 0.35);
        });
      }
    }
    this.after(land, () => {
      stage.jolt(1);
      sound.smash();
      sound.charge();
      say(v.id, 'shout');
      stage.fx.blast(home, 3, '#ffcf7a');
      stage.fx.spotlight(home, 2.6, 1.3);
      v.cast();
      v.perform('shake');
    });
    this.after(this.intro - 0.15, () => {
      stage.dim(0);
      stage.focus();
    });
  }

  /** Every trait that is switched on introduces itself, and the strongest leave a ring under their cameras. */
  private enter(quiet: boolean) {
    for (const team of [0, 1] as const) {
      const on = this.combat.traits[team].filter((t) => t.level);
      on.forEach((t, i) => {
        const members = this.combat.fighters.filter((f) => f.team === team && f.has(t.id));
        const color = traitLight(t.id);
        if (t.level === TRAITS[t.id].levels.length) for (const f of members) if (!this.aura.has(f.uid)) this.aura.set(f.uid, color);
        if (quiet) return;
        this.after(0.55 + i * 0.13, () => {
          for (const f of members) if (f.alive) this.stage.fx.ring(this.views.get(f.uid)!.root.position, 1.05, color, 0.5);
          if (team === this.mine) sound.trait(t.level);
        });
      });
    }
  }

  /** Who has the rarest level of a trait, and in which colours to celebrate it. */
  private honours() {
    return ([0, 1] as const).flatMap((team) => this.combat.traits[team].filter((t) => t.level && TRAITS[t.id].levels[t.level - 1].rare).map((t) => ({
      team, color: traitLight(t.id), members: this.combat.fighters.filter((f) => f.alive && f.team === team && f.has(t.id) && this.views.has(f.uid)).map((f) => this.views.get(f.uid)!),
    })));
  }

  private after(delay: number, run: () => void) {
    this.later.push({ at: this.clock + delay, run });
  }

  /** Freeze for a moment, so a hit has weight. */
  private punch(seconds: number) {
    if (this.speed > 2 || this.sinceHold < PAUSE_GAP) return;
    this.hold = seconds / this.speed;
    this.sinceHold = 0;
  }

  private slowDown(rate: number, seconds: number) {
    this.slow = seconds;
    this.slowRate = rate;
  }

  /** Play a sound from where something is on the screen. */
  private hear(at: THREE.Vector3, make: () => void) {
    sound.from(this.stage.toScreen(at).x / innerWidth, make);
  }

  update(realDt: number) {
    if (this.paused) {
      this.rate = 0;
      return this.lookAfter(0, realDt);
    }
    this.sinceHold += realDt;
    this.hold = Math.max(0, this.hold - realDt);
    this.slow = Math.max(0, this.slow - realDt);
    this.rate = (this.hold > 0 ? 0.04 : this.speed) * (this.slow > 0 ? this.slowRate / (this.hold > 0 ? 1 : this.speed) : 1);
    const dt = realDt * this.rate;
    this.clock += dt;
    const due = this.later.filter((l) => l.at <= this.clock);
    if (due.length) {
      this.later = this.later.filter((l) => l.at > this.clock);
      for (const l of due) l.run();
    }
    if (this.clock > this.intro && !this.combat.over) {
      this.lag += dt;
      while (this.lag >= DT && !this.combat.over) {
        this.lag -= DT;
        this.steps++;
        for (const e of this.combat.step()) this.play(e);
      }
    }
    this.flushNumbers();
    this.drama(realDt);
    // During the entrance there is nothing to follow yet.
    if (this.clock > this.intro && !this.combat.over) this.stage.follow(this.combat.fighters.filter((f) => f.alive).map((f) => this.views.get(f.uid)!.root.position));
    this.regalia.set(this.honours());
    this.lookAfter(dt, realDt);
  }

  /** Everything that has to follow the cameras about: bars, rings, cracks and smoke. */
  private lookAfter(dt: number, realDt: number) {
    const { halos, cracks } = this.stage.fx;
    const target = this.inspected === null ? null : this.fighters.get(this.inspected)?.target;
    this.smokeIn -= dt;
    const smoke = this.smokeIn <= 0;
    if (smoke) this.smokeIn = 0.42;
    this.regalia.update(dt);
    halos.begin();
    cracks.begin();
    for (const f of this.combat.fighters) {
      const v = this.views.get(f.uid);
      if (!v) continue;
      if (!f.alive) {
        this.overlay.remove(f.uid);
        continue;
      }
      const busy = f.target?.alive ? this.views.get(f.target.uid) : null;
      if (busy && !v.stunned && this.clock > this.intro) {
        v.faceTowards(busy.root.position.x - v.root.position.x, busy.root.position.z - v.root.position.z);
      }
      const health = f.hp / f.maxHp;
      v.hurt = 1 - health;
      const aura = this.aura.get(f.uid);
      if (aura && this.clock > 0.6) halos.lay(v.root.position, 0.66 * v.size, aura);
      if (f.uid === this.inspected) halos.lay(v.root.position, 0.86 * v.size, '#ffffff', 0.05);
      else if (f === target) halos.lay(v.root.position, (0.86 + Math.sin(this.clock * 8) * 0.05) * v.size, '#ff4536', 0.05);
      if (health < 0.55) cracks.add(v.lensMatrix(this.m, health < 0.28 ? 0.62 : 0.44));
      if (smoke && health < 0.28) this.stage.fx.smoke(v.centre(), 0.55 * v.size);
      this.overlay.sync(f.uid, v, {
        star: f.star,
        items: f.items,
        bars: { hp: f.hp, shield: f.shield, maxHp: f.maxHp, mana: f.mana / f.maxMana, team: f.team },
        status: statusOf(f, this.combat.time, (this.healing.get(f.uid) ?? 0) > this.clock),
      });
    }
    halos.end();
    cracks.end();
    this.overlay.settle(realDt);
    this.stage.keepInSight(this.combat.fighters.filter((f) => f.alive && this.views.has(f.uid)).map((f) => ({ view: this.views.get(f.uid)!, color: this.colours[f.team] })));
  }

  /** One camera left on your side and the battle not over: lean in. */
  private drama(realDt: number) {
    if (this.mine === null || this.combat.over || this.clock <= this.intro) return;
    const own = this.combat.fighters.filter((f) => f.alive && f.team === this.mine);
    const started = this.combat.fighters.filter((f) => f.team === this.mine).length;
    const lone = own.length === 1 && started > 1 ? own[0] : null;
    if (lone !== this.lone) {
      this.lone = lone;
      this.beatIn = 0;
      this.hooks.clutch(Boolean(lone));
      if (!lone) this.stage.focus();
    }
    if (!lone) return;
    this.stage.focus(this.views.get(lone.uid)!.root.position, 0.4);
    this.beatIn -= realDt * Math.min(2, this.speed);
    if (this.beatIn <= 0) {
      sound.heartbeat();
      this.beatIn = 0.55 + 0.5 * (lone.hp / lone.maxHp);
    }
  }

  /** Fold rapid hits on one camera into a single number. */
  private tally(uid: number, kind: 'shot' | 'flash' | 'heal', amount: number, crit = false) {
    let p = this.pending.get(uid);
    if (!p) this.pending.set(uid, (p = { shot: 0, flash: 0, heal: 0, crit: false, at: this.clock }));
    p[kind] += amount;
    p.crit ||= crit;
  }

  /** Anything heavy pushes a camera back, away from where it came from. */
  private knock(uid: number, src: number, share: number, ordinary: boolean) {
    const need = ordinary ? 0.13 : 0.08;
    if (share < need || src === uid) return;
    const [v, by] = [this.views.get(uid)!, this.views.get(src)!];
    const from = by.root.position;
    v.shove(v.root.position.x - from.x, v.root.position.z - from.z, 0.12 + share * 1.5);
  }

  private flushNumbers(all = false) {
    for (const [uid, p] of this.pending) {
      if (!all && this.clock - p.at < 0.16 * Math.max(1, this.speed)) continue;
      this.pending.delete(uid);
      const at = this.views.get(uid)!.centre().add(new THREE.Vector3(0, 0.5, 0));
      if (p.shot >= 1) this.overlay.float(at, String(Math.round(p.shot)), p.crit ? 'shot crit' : 'shot');
      if (p.flash >= 1) this.overlay.float(at, String(Math.round(p.flash)), p.flash > 250 ? 'flash crit' : 'flash');
      if (p.heal >= 8) this.overlay.float(at, `+${Math.round(p.heal)}`, 'heal');
    }
  }

  private play(e: CombatEvent) {
    // Joining a battle halfway, something may still arrive from a camera that was gone before we were.
    const { uid, src, target, from, to, by, kind } = e as unknown as Partial<Record<string, number>> & { kind?: string };
    const named = [uid, src, target, from, by, kind === 'shot' || kind === 'bolt' || kind === 'print' ? to : undefined];
    if (named.some((id) => id !== undefined && !this.views.has(id))) return;
    const { fx } = this.stage;
    const view = (uid: number) => this.views.get(uid)!;
    const who = (uid: number) => this.fighters.get(uid)!;
    switch (e.t) {
      case 'move':
        view(e.uid).walkTo(boardPos(e.to), e.dur);
        break;
      case 'leap':
        view(e.uid).leapTo(boardPos(e.to), e.dur);
        break;
      case 'attack': {
        const v = view(e.uid);
        const target = view(e.target);
        v.attack(e.windup, e.ranged);
        if (!e.ranged) break;
        this.after(e.windup, () => {
          const { brand } = who(e.uid).def;
          const from = v.muzzleWorld();
          if (v.kind === 'instant') this.spit(v, from);
          this.hear(from, () => sound.shot(brand));
          fx.pop(from, 0.55, '#ffffff', 0.14);
          fx.attack(brand, from, target.centre(), e.travel, lightOf(brand));
        });
        break;
      }
      case 'damage': {
        const v = view(e.uid);
        const f = who(e.uid);
        const share = e.amount / f.maxHp;
        v.hit(Math.min(1, share * 5));
        this.knock(e.uid, e.src, share, e.source === 'attack' && !e.crit);
        this.tally(e.uid, e.kind === 'flash' ? 'flash' : 'shot', e.amount, e.crit);
        const src = who(e.src);
        if (e.source === 'ability') LOOKS[src.def.id]?.hit?.(this.moment(e.src, e.uid), v);
        const melee = e.source === 'attack' && src.range <= 1 && e.kind === 'shot';
        if (melee) {
          this.hear(v.root.position, () => sound.thump());
          fx.pop(v.centre().lerp(view(e.src).centre(), 0.35), e.crit ? 1.1 : 0.7, '#ffffff', 0.16);
        }
        if (e.crit && share > 0.1) {
          this.punch(0.05);
          if (!melee) fx.pop(v.centre(), 1.1, '#ffe9a8', 0.18);
        }
        break;
      }
      case 'heal':
        this.tally(e.uid, 'heal', e.amount);
        this.healing.set(e.uid, this.clock + 0.9);
        break;
      case 'shield':
        fx.ring(view(e.uid).root.position, 0.95, '#ffffff', 0.5);
        break;
      case 'dodge':
        this.overlay.float(view(e.uid).centre(), 'Missed', 'miss', e.uid);
        break;
      case 'grow': {
        const v = view(e.uid);
        v.enlarge(Math.min(1.5, Math.sqrt(e.by)));
        fx.spotlight(v.root.position, 1.6 * v.size, 0.8, '#ff8a6a');
        fx.pop(v.centre(), 2.4, '#ffffff', 0.35);
        this.label(v, e.by >= 1.5 ? 'Enlarged' : 'A size up', who(e.uid).team);
        sound.charge();
        break;
      }
      case 'beat':
        sound.drop();
        this.stage.jolt(0.55);
        for (const f of this.combat.fighters) if (f.alive) {
          const v = view(f.uid);
          v.cast();
          fx.ring(v.root.position, 1.2, f.uid % 2 ? '#ff6ac1' : '#5ad1ff', 0.5);
        }
        break;
      case 'cast': {
        const v = view(e.uid);
        const f = who(e.uid);
        v.cast();
        this.hear(v.root.position, () => { sound.flash(); say(v.id, 'shout', 700); });
        fx.pop(v.muzzleWorld(), 1.5, '#ffffff', 0.24);
        LOOKS[f.def.id]?.cast?.(this.moment(e.uid, e.target));
        // Gold dust, for those who have come this far.
        if (f.star === 3) {
          fx.confetti(v.centre(), 9, ['#ffd451', '#fff3b8', '#e8a51f']);
          fx.ring(v.root.position, 1.7 * v.size, '#ffd451', 0.6);
        }
        if (f.def.cost === 5) this.signature(f, v);
        else this.label(v, f.def.ability.name, f.team);
        break;
      }
      case 'stun':
        view(e.uid).stun(e.dur, e.floating);
        break;
      case 'save': {
        const v = view(e.uid);
        fx.ring(v.root.position, 1.5, '#ffe169', 0.7);
        fx.pop(v.centre(), 2, '#ffe169', 0.35);
        this.label(v, 'Not done yet', who(e.uid).team);
        sound.upgrade();
        break;
      }
      case 'death': {
        const v = view(e.uid);
        v.die();
        const at = v.centre();
        fx.pop(at, 2.1, '#ffffff', 0.3);
        fx.memento(v.root.position, this.assets.portraits.get(v.id));
        this.stage.debris.burst(at, v.size > 1.5 ? 16 : 5 + who(e.uid).star, v.root.position.y, INSIDES[v.kind]);
        this.goDown(v);
        this.hear(at, () => { sound.smash(); say(v.id, 'down', 250); });
        this.hooks.felt?.('down', who(e.uid).team, at);
        this.mourn(who(e.uid));
        this.stage.jolt(0.22);
        this.punch(0.09);
        break;
      }
      case 'overtime':
        sound.overtime();
        music.dip(0.2, 1.1);
        this.hooks.overtime();
        this.stage.jolt(0.5);
        break;
      case 'end':
        this.end(e.winner);
        break;
      case 'fx':
        this.effect(e);
        break;
    }
  }

  /** The middle of everyone who is still standing. */
  middle(out: THREE.Vector3): THREE.Vector3 {
    const alive = this.combat.fighters.filter((f) => f.alive);
    out.set(0, 0, 0);
    for (const f of alive) out.addScaledVector(this.views.get(f.uid)!.root.position, 1 / alive.length);
    return out;
  }

  /** Whoever has a history with it doesn't take it well. */
  private mourn(f: Fighter) {
    for (const p of this.combat.pairs[f.team]) {
      const other = p.a === f.def.id ? p.b : p.b === f.def.id ? p.a : null;
      const left = other && this.combat.fighters.find((o) => o.alive && o.team === f.team && o.def.id === other);
      if (!left) continue;
      this.after(0.25, () => {
        const v = this.views.get(left.uid)!;
        v.perform('shake');
        this.stage.fx.pop(v.centre().setY(v.centre().y + 0.7), 1, '#ff8a78', 0.4);
        say(left.def.id, 'shout', 120);
      });
      return;
    }
  }

  /** A print comes out of the front, and falls on the table. */
  private spit(v: UnitView, from: THREE.Vector3) {
    // Leave room for what flies off when someone is knocked out.
    if (this.stage.debris.count > 24) return;
    const speed = from.clone().sub(v.centre()).setY(0).normalize().multiplyScalar(1.1 + Math.random() * 0.5).setY(1.6);
    this.stage.debris.toss('bit_print', from.clone().setY(from.y - 0.2 * v.size), speed, v.root.position.y, 7);
  }

  /** What there is to hear and feel when it lands. */
  private goDown(v: UnitView) {
    if (v.kind === 'drone') for (let i = 1; i < 6; i++) this.after(i * 0.13, () => this.stage.fx.smoke(v.centre(), 0.5));
    if (['slr', 'medium', 'cinema', 'other'].includes(v.kind)) {
      this.after(FALL[v.kind] * 0.62, () => {
        this.hear(v.root.position, () => sound.thump());
        this.stage.jolt(v.size > 1.5 ? 0.9 : 0.18);
      });
    }
  }

  /** Words at a camera's feet, where neither its bars nor its prop are in the way. */
  private label(v: UnitView, text: string, team: Team) {
    this.overlay.float(v.root.position.clone().add(new THREE.Vector3(0, 0, 0.62)), text, `name team${team}`);
  }

  /** A five-gold camera's ability stops the show. */
  private signature(f: Fighter, v: UnitView) {
    this.hooks.signature(f);
    this.hooks.felt?.('signature', f.team, v.root.position);
    sound.charge();
    music.dip(0.25, 0.9);
    this.stage.fx.spotlight(v.root.position, 1.5 * v.size, 1.1);
    this.stage.dim(0.55);
    this.slowDown(0.4, Math.min(0.75, 0.75 / this.speed + 0.1));
    this.after(0.55, () => this.stage.dim(0));
  }

  private end(winner: Team | null) {
    this.flushNumbers(true);
    this.lone = null;
    this.hooks.clutch(false);
    const left = this.combat.fighters.filter((f) => f.alive);
    // The camera that fell last is still toppling, so keep it in the picture.
    const fallen = [...this.views].filter(([uid, v]) => !v.dead && !this.fighters.get(uid)!.alive).map(([, v]) => v.centre());
    const around = [...left.map((f) => this.views.get(f.uid)!.centre()), ...fallen];
    this.hold = 0;
    this.stage.follow(null);
    this.hooks.felt?.('end', winner, null);
    this.slowDown(FINALE_RATE, FINALE);
    music.dip(0.12, FINALE + 0.4);
    if (around.length) this.stage.focus(around.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(around.length).setY(0.3), 0.35);
    this.hooks.finale(winner, around);
    for (const f of left) this.after(FINALE * FINALE_RATE, () => { this.views.get(f.uid)!.cheer(); say(f.def.id, 'cheer', 220); });
    this.after(FINALE * FINALE_RATE + 0.55 * Math.max(1, this.speed), () => (this.finished = true));
  }

  /** Who is involved in an ability, with its prop at hand. */
  private moment(by: number, target: number, flat = false): Moment {
    const me = this.views.get(by)!;
    const { star, casts } = this.fighters.get(by)!;
    return {
      me, them: this.views.get(target)!, turn: Math.max(0, casts - 1),
      // Three stars deserve a bigger show. What covers part of the table stays as large as what it covers.
      play: (life, size, step, stays) => this.stage.shows.play(`fx_${me.id}`, life, size * (flat ? 1 : SHOW[star - 1]), step, stays),
    };
  }

  private effect(e: Extract<CombatEvent, { t: 'fx' }>) {
    const { fx } = this.stage;
    const view = (uid: number) => this.views.get(uid)!;
    const s = e.by === undefined ? null : this.moment(e.by, e.by, ['zone', 'aim', 'ring', 'fence', 'drop', 'dive'].includes(e.kind));
    const look = s && LOOKS[s.me.id];
    const light = look?.light ?? '#ffffff';
    switch (e.kind) {
      case 'splash':
        fx.ring(boardPos(e.cell), 1.6, '#2a1a12', 0.3);
        break;
      case 'blast':
        fx.blast(boardPos(e.cell), e.radius * 1.45 + 0.35, light);
        if (e.radius >= 1) this.stage.jolt(0.25 * e.radius);
        this.hear(boardPos(e.cell), () => sound.thump());
        break;
      case 'zone':
        fx.zone(cellsWithin(e.cell, e.radius).map(boardPos), e.dur, e.radius > 1 ? '#20306b' : '#e9edf0');
        look?.aim?.(s!, boardPos(e.cell), e.dur);
        break;
      case 'aim':
        look?.aim?.(s!, boardPos(e.cell), e.dur);
        break;
      case 'shot':
      case 'print':
        look?.thrown?.(s!, view(e.to), e.dur);
        if (!look?.thrown || look.lit) fx.shot(view(e.from).muzzleWorld(), view(e.to).centre(), e.dur, light, true);
        this.after(e.dur, () => fx.pop(view(e.to).centre(), 0.9, light, 0.2));
        this.hear(view(e.from).root.position, () => sound.shutter());
        break;
      case 'bolt':
        fx.bolt(view(e.from).centre(), view(e.to).centre(), e.dur, light);
        look?.thrown?.(s!, view(e.to), e.dur);
        this.hear(view(e.to).root.position, () => sound.flash());
        break;
      case 'beam':
      case 'wave': {
        const from = view(e.from).muzzleWorld();
        const dir = boardPos(e.cell).sub(view(e.from).root.position).setY(0).normalize();
        look?.line?.(s!, from, dir, e.dur);
        if (e.kind === 'beam') {
          fx.beam(from, dir, e.dur, light);
          this.stage.jolt(0.4);
        } else fx.wave(from, dir, e.dur, light);
        break;
      }
      case 'ring':
        fx.ring(view(e.from).root.position, e.radius * 1.3, light, 0.5);
        look?.ring?.(s!, view(e.from));
        break;
      case 'dive': {
        const v = view(e.from);
        const back = v.root.position.clone();
        look?.aim?.(s!, boardPos(e.cell), e.dur);
        v.leapTo(boardPos(e.cell), e.dur);
        this.after(e.dur + 0.12, () => v.leapTo(back, 0.35));
        break;
      }
      case 'drop':
        look?.aim?.(s!, boardPos(e.cell), e.dur);
        this.after(e.dur, () => this.stage.jolt(0.7));
        break;
      case 'fence':
        look?.fence?.(s!, view(e.to), e.dur);
        this.hear(view(e.to).root.position, () => sound.clip());
        break;
      case 'cut':
        this.stage.jolt(0.8);
        sound.shutter(true);
        for (const f of this.combat.fighters) if (f.alive) fx.pop(view(f.uid).centre(), 1.6);
        break;
    }
  }

  /** Jump to the result. */
  skip() {
    this.combat.finish();
    this.finished = true;
  }

  tick(dt: number, time: number) {
    for (const v of this.views.values()) if (!v.dead) v.update(dt * this.rate, time);
  }

  /** Clear away everything this battle put on the table. */
  dispose() {
    this.regalia.clear();
    this.stage.follow(null);
    for (const v of this.extra) v.dispose();
    for (const uid of this.views.keys()) this.overlay.remove(uid);
    for (const s of [this.stage.fx.halos, this.stage.fx.cracks]) {
      s.begin();
      s.end();
    }
    this.stage.fx.clear();
    this.stage.debris.clear();
    this.stage.shows.clear();
    this.stage.keepInSight([]);
    this.stage.focus();
    this.stage.dim(0);
  }
}
