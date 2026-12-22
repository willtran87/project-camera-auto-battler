import type { Combat, Fighter } from './combat';
import { dist } from './hex';

type Cast = (c: Combat, f: Fighter, target: Fighter) => void;

const flash = (c: Combat, f: Fighter, e: Fighter, n: number) => c.damage(f, e, n, 'flash', { source: 'ability' });
const shot = (c: Combat, f: Fighter, e: Fighter, n: number) => c.damage(f, e, n, 'shot', { source: 'ability' });

/** Send a visible projectile and run something when it lands on a living target. */
function launch(c: Combat, f: Fighter, e: Fighter, kind: 'shot' | 'bolt' | 'print', dur: number, hit: () => void, delay = 0) {
  c.after(delay, () => {
    if (!e.alive) return;
    c.emit({ t: 'fx', kind, from: f.uid, to: e.uid, dur });
    c.after(dur, () => e.alive && hit());
  });
}

const byNearest = (f: Fighter) => (a: Fighter, b: Fighter) => dist(f.cell, a.cell) - dist(f.cell, b.cell);

const CASTS: Record<string, Cast> = {
  aewon(c, f) {
    f.buffs.push({ until: c.time + 4, haste: f.val('haste') / 100, healOnHit: f.pow('heal') });
    f.manaLockUntil = c.time + 4;
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 0.8 });
  },
  rxhundo(c, f, t) {
    for (let i = 0; i < 3; i++) launch(c, f, t, 'shot', 0.2, () => flash(c, f, t, f.pow('dmg')), i * 0.13);
  },
  instacks(c, f) {
    const ally = c.alliesOf(f).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    launch(c, f, ally, 'print', 0.4, () => c.heal(f, ally, f.pow('heal')));
  },
  onestepp(c, f) {
    for (const a of c.alliesOf(f).sort(byNearest(f)).slice(0, 3)) {
      if (a === f) c.shield(f, a, f.pow('shield'), 4);
      else launch(c, f, a, 'print', 0.3, () => c.shield(f, a, f.pow('shield'), 4));
    }
  },
  zero12(c, f) {
    c.shield(f, f, f.pow('shield'), 4);
    f.buffs.push({ until: c.time + 4, reduce: 0.2 });
  },
  kay1000(c, f, t) {
    c.after(0.2, () => {
      if (!t.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.5 });
      shot(c, f, t, f.pow('dmg'));
      c.stun(t, f.val('stun'));
    });
  },
  coolpicks(c, f) {
    const far = c.enemiesOf(f).sort((a, b) => dist(f.cell, b.cell) - dist(f.cell, a.cell))[0];
    launch(c, f, far, 'shot', 0.4, () => {
      c.emit({ t: 'fx', kind: 'blast', cell: far.cell, radius: 0.6 });
      flash(c, f, far, f.pow('dmg'));
    }, 0.15);
  },
  eff3(c, f, t) {
    f.busyUntil = c.time + 0.75;
    for (let i = 0; i < 5; i++) {
      c.after(0.1 + i * 0.12, () => {
        if (!t.alive || !f.alive) return;
        t.armor -= 5;
        c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.35 });
        shot(c, f, t, f.pow('dmg'));
      });
    }
  },
  alfa7(c, f) {
    f.buffs.push({ until: c.time + 4, sureCrit: true, bonusFlash: f.pow('bonus') });
    f.manaLockUntil = c.time + 4;
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 0.8 });
  },
  queue2(c, f, t) {
    c.after(0.18, () => {
      if (!t.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.6 });
      flash(c, f, t, f.pow('dmg'));
      c.heal(f, f, f.pow('dmg') / 2);
    });
  },
  komoodo(c, f, t) {
    c.emit({ t: 'fx', kind: 'wave', from: f.uid, cell: t.cell, dur: 0.6 });
    for (const e of c.enemiesInLine(f, t.cell, 9)) {
      c.after(0.1 + dist(f.cell, e.cell) * 0.06, () => {
        if (!e.alive) return;
        flash(c, f, e, f.pow('dmg'));
        e.buffs.push({ until: c.time + 3, haste: -0.3 });
      });
    }
  },
  six7(c, f, t) {
    const cell = t.cell;
    c.after(0.3, () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 1 });
      for (const e of c.enemiesNear(f, cell, 1)) {
        flash(c, f, e, f.pow('dmg'));
        c.stun(e, f.val('stun'));
      }
    });
  },
  tuff(c, f) {
    f.buffs.push({ until: c.time + 4, armor: 40, coat: 40 });
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 0.9 });
    for (let i = 1; i <= 6; i++) c.after(i * 0.5, () => c.heal(f, f, f.pow('heal') / 6));
  },
  eoz5dee(c, f) {
    c.after(0.2, () => {
      c.emit({ t: 'fx', kind: 'blast', cell: f.cell, radius: 1.2 });
      for (const e of c.enemiesNear(f, f.cell, 1)) {
        shot(c, f, e, f.pow('dmg'));
        e.armor -= 20;
      }
    });
  },
  fxtree(c, f) {
    const cell = c.busiestCell(f, 1);
    c.emit({ t: 'fx', kind: 'zone', cell, radius: 1, dur: 4 });
    for (let i = 1; i <= 8; i++) {
      c.after(i * 0.5, () => {
        for (const e of c.enemiesNear(f, cell, 1)) {
          flash(c, f, e, f.pow('dmg') / 2);
          e.buffs.push({ until: c.time + 0.55, haste: -0.3 });
        }
      });
    }
  },
  x100vee(c, f, t) {
    f.buffs.push({ until: c.time + 4, haste: 0.5 });
    c.after(0.15, () => {
      if (!t.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.6 });
      flash(c, f, t, f.pow('dmg'));
    });
  },
  x2dee(c, f, t) {
    const line = c.enemiesInLine(f, t.cell);
    f.busyUntil = c.time + 0.8;
    c.after(0.3, () => {
      c.emit({ t: 'fx', kind: 'beam', from: f.uid, cell: t.cell, dur: 0.5 });
      for (const e of line) flash(c, f, e, f.pow('dmg'));
    });
  },
  sxseventea(c, f) {
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 2.2 });
    for (const a of c.alliesOf(f)) {
      if (dist(f.cell, a.cell) > 2) continue;
      a.stunUntil = 0;
      c.heal(f, a, f.pow('heal'));
    }
  },
  maxx(c, f) {
    c.after(0.25, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 2.4 });
      for (const e of c.enemiesNear(f, f.cell, 2)) {
        flash(c, f, e, f.pow('dmg'));
        c.stun(e, f.val('stun'));
      }
    });
  },
  ohem1(c, f, t) {
    const chain: Fighter[] = [];
    let at = t;
    while (at && chain.length < 4) {
      chain.push(at);
      at = c.enemiesOf(f).filter((e) => !chain.includes(e)).sort(byNearest(at))[0];
    }
    chain.forEach((e, i) => {
      c.after(0.1 + i * 0.12, () => {
        if (!e.alive) return;
        c.emit({ t: 'fx', kind: 'bolt', from: i ? chain[i - 1].uid : f.uid, to: e.uid, dur: 0.25 });
        flash(c, f, e, f.pow('dmg'));
      });
    });
  },
  eozarr5(c, f) {
    f.buffs.push({ until: c.time + 5, haste: 1, bonusFlash: f.pow('bonus') });
    f.manaLockUntil = c.time + 6;
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 1 });
    c.after(5, () => c.stun(f, 1));
  },
  geefx(c, f) {
    const cell = c.busiestCell(f, 2);
    c.emit({ t: 'fx', kind: 'aim', cell, dur: 0.45 });
    c.after(0.45, () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 2.4 });
      for (const e of c.enemiesNear(f, cell, 2)) flash(c, f, e, f.pow('dmg'));
    });
  },
  emm6(c, f, t) {
    c.after(0.2, () => {
      if (!t.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.6 });
      const doubled = t.hp < t.maxHp * 0.4;
      if (shot(c, f, t, f.pow('dmg') * (doubled ? 2 : 1))) f.mana = f.maxMana;
    });
  },
  zee9(c, f) {
    f.busyUntil = c.time + 1.1;
    for (let i = 0; i < 16; i++) {
      c.after(0.1 + i * 0.06, () => {
        const pool = c.enemiesOf(f);
        if (!pool.length || !f.alive) return;
        const e = c.rng.pick(pool);
        launch(c, f, e, 'shot', 0.18, () => shot(c, f, e, f.pow('dmg')));
      });
    }
  },
  seeem500(c, f) {
    const cell = c.busiestCell(f, 2);
    c.emit({ t: 'fx', kind: 'zone', cell, radius: 2, dur: f.val('stun') });
    const caught = c.enemiesNear(f, cell, 2);
    for (const e of caught) c.stun(e, f.val('stun'), true);
    c.after(f.val('stun'), () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 2.4 });
      for (const e of caught) if (e.alive) flash(c, f, e, f.pow('dmg'));
    });
  },
  vrapture(c, f) {
    c.after(0.4, () => {
      c.emit({ t: 'fx', kind: 'cut' });
      for (const e of c.enemiesOf(f)) flash(c, f, e, f.pow('dmg'));
      for (const a of c.alliesOf(f)) if (a !== f) c.gainMana(a, 20);
    });
  },
  brownee(c, f, t) {
    c.after(0.2, () => {
      if (!t.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: t.cell, radius: 0.5 });
      shot(c, f, t, f.pow('dmg'));
      t.buffs.push({ until: c.time + 3, haste: -0.3 });
      c.heal(f, f, f.pow('heal'));
    });
  },
  see920(c, f, t) {
    launch(c, f, t, 'bolt', 0.25, () => {
      flash(c, f, t, f.pow('dmg'));
      t.manaLockUntil = Math.max(t.manaLockUntil, c.time + 3);
      t.mutedUntil = c.time + 3;
    }, 0.1);
  },
  tripp35(c, f, t) {
    launch(c, f, t, 'shot', 0.22, () => flash(c, f, t, f.pow('dmg')), 0.1);
    const near = c.alliesOf(f).filter((a) => a !== f).sort(byNearest(f)).slice(0, 2);
    for (const a of near) {
      c.gainMana(a, 15);
      c.emit({ t: 'fx', kind: 'ring', from: a.uid, radius: 0.6 });
    }
  },
  miny4(c, f, t) {
    launch(c, f, t, 'shot', 0.22, () => flash(c, f, t, f.pow('dmg')), 0.1);
    f.buffs.push({ until: c.time + 3, dodge: 0.6 });
  },
  eyetoi(c, f, t) {
    const cell = t.cell;
    c.after(0.25, () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 1 });
      for (const e of c.enemiesNear(f, cell, 1)) flash(c, f, e, f.pow('dmg'));
    });
  },
  funsavior(c, f) {
    const hurt = c.alliesOf(f).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp).slice(0, 3);
    hurt.forEach((a, i) => {
      if (a === f) c.heal(f, f, f.pow('heal'));
      else launch(c, f, a, 'print', 0.35, () => c.heal(f, a, f.pow('heal')), i * 0.1);
    });
  },
  soffort(c, f) {
    const star = c.alliesOf(f).sort((a, b) => Number(a === f) - Number(b === f) || b.atk - a.atk)[0];
    const lift = () => star.buffs.push({ until: c.time + 4, haste: f.pow('haste') / 100 });
    if (star === f) lift();
    else launch(c, f, star, 'print', 0.35, lift);
  },
  quiksnapp(c, f) {
    for (let i = 0; i < f.val('shots'); i++) {
      c.after(0.1 + i * 0.12, () => {
        const pool = c.enemiesOf(f);
        if (!pool.length || !f.alive) return;
        const e = c.rng.pick(pool);
        launch(c, f, e, 'shot', 0.2, () => flash(c, f, e, f.pow('dmg')));
      });
    }
  },
  mavick(c, f) {
    c.enemiesOf(f).sort(byNearest(f)).slice(0, 3)
      .forEach((e, i) => launch(c, f, e, 'shot', 0.25, () => flash(c, f, e, f.pow('dmg')), 0.1 + i * 0.08));
  },
  karmah(c, f) {
    const cell = c.busiestCell(f, 1);
    c.emit({ t: 'fx', kind: 'dive', from: f.uid, cell, dur: 0.45 });
    f.busyUntil = c.time + 0.9;
    c.after(0.45, () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 1 });
      for (const e of c.enemiesNear(f, cell, 1)) {
        shot(c, f, e, f.pow('dmg'));
        c.stun(e, f.val('stun'));
      }
    });
  },
  bryo(c, f) {
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 2.4 });
    for (const a of c.alliesOf(f)) c.shield(f, a, f.pow('shield'), 4);
  },
  superate(c, f, t) {
    for (let i = 1; i <= 6; i++) {
      c.after(i * 0.5, () => {
        if (!t.alive || !f.alive) return;
        c.emit({ t: 'fx', kind: 'shot', from: f.uid, to: t.uid, dur: 0.15 });
        flash(c, f, t, f.pow('dmg') / 6);
        c.heal(f, f, f.pow('dmg') / 12);
      });
    }
  },
  xpann(c, f) {
    c.after(0.22, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 2.4 });
      c.emit({ t: 'fx', kind: 'blast', cell: f.cell, radius: 1.8 });
      for (const e of c.enemiesNear(f, f.cell, 2)) shot(c, f, e, f.pow('dmg'));
    });
  },
  inspyre(c, f, t) {
    const line = c.enemiesInLine(f, t.cell);
    f.busyUntil = c.time + 0.8;
    c.after(0.3, () => {
      c.emit({ t: 'fx', kind: 'beam', from: f.uid, cell: t.cell, dur: 0.5 });
      for (const e of line) {
        flash(c, f, e, f.pow('dmg'));
        if (e.alive) c.brand(e, Math.max(0.2, f.mark), 4);
      }
    });
  },
  twentybye(c, f) {
    const cell = c.busiestCell(f, 2);
    c.emit({ t: 'fx', kind: 'drop', cell, dur: 0.6 });
    c.after(0.6, () => {
      c.emit({ t: 'fx', kind: 'blast', cell, radius: 2.4 });
      for (const e of c.enemiesNear(f, cell, 2)) flash(c, f, e, f.pow('dmg'));
      for (const a of c.alliesOf(f)) c.heal(f, a, f.pow('heal'));
    });
  },
  six45(c, f) {
    const before = f.taken;
    f.buffs.push({ until: c.time + 2.5, reduce: 0.4 });
    f.manaLockUntil = c.time + 2.5;
    c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 0.9 });
    c.after(2.5, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: f.cell, radius: 1.3 });
      const n = f.pow('dmg') + (f.taken - before) / 2;
      for (const e of c.enemiesNear(f, f.cell, 1)) shot(c, f, e, n);
    });
  },
  meetupp(c, f) {
    const called = c.enemiesOf(f).sort(byNearest(f)).slice(0, f.val('n'));
    called.forEach((e, i) => launch(c, f, e, 'bolt', 0.25, () => {
      flash(c, f, e, f.pow('dmg'));
      c.stun(e, f.val('stun'));
      e.mana = Math.max(0, e.mana - 30);
    }, 0.1 + i * 0.06));
  },
  nikkonoss(c, f) {
    const cell = f.cell;
    c.emit({ t: 'fx', kind: 'zone', cell, radius: 1, dur: 4 });
    for (let i = 1; i <= 8; i++) {
      c.after(i * 0.5, () => {
        c.heal(f, f, f.pow('heal') / 8);
        for (const e of c.enemiesNear(f, cell, 1)) {
          flash(c, f, e, f.pow('dmg') / 2);
          e.buffs.push({ until: c.time + 0.55, haste: -0.4 });
        }
      });
    }
  },
  wundx(c, f) {
    const star = c.enemiesOf(f).sort((a, b) => b.atk - a.atk || a.uid - b.uid)[0];
    c.shield(f, f, f.pow('shield'), 4);
    if (!c.jump(f, star, 0.45)) f.busyUntil = c.time + 0.5;
    c.after(0.45, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'blast', cell: f.cell, radius: 1.3 });
      for (const e of c.enemiesNear(f, f.cell, 1)) shot(c, f, e, f.pow('dmg'));
    });
  },
  karousel(c, f) {
    const slide = (f.casts - 1) % 3;
    c.after(0.4, () => {
      if (slide === 0) {
        c.emit({ t: 'fx', kind: 'cut' });
        for (const e of c.enemiesOf(f)) flash(c, f, e, f.pow('dmg'));
      } else {
        c.emit({ t: 'fx', kind: 'ring', from: f.uid, radius: 2.4 });
        for (const a of c.alliesOf(f)) {
          if (slide === 1) c.heal(f, a, f.pow('heal'));
          else a.buffs.push({ until: c.time + 4, haste: 0.45 });
        }
      }
    });
  },
  mewtwo(c, f) {
    c.after(0.3, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'cut' });
      for (const e of c.enemiesOf(f)) {
        flash(c, f, e, f.pow('dmg'));
        if (e.alive) e.buffs.push({ until: c.time + f.val('blind'), blind: true });
      }
    });
  },
  durzt(c, f) {
    f.busyUntil = c.time + 1;
    c.after(0.6, () => {
      if (!f.alive) return;
      const own = c.alliesOf(f).filter((a) => a !== f).sort((a, b) => a.maxHp - b.maxHp || a.uid - b.uid)[0];
      c.emit({ t: 'fx', kind: 'beam', from: f.uid, cell: (own ?? f.target ?? f).cell, dur: 0.6 });
      if (own) c.enlarge(own, 2);
      else {
        // It keeps the wounds it has.
        const share = f.hp / f.maxHp;
        c.enlarge(f, 1.12);
        f.hp = f.maxHp * share;
      }
      for (const e of c.enemiesNear(f, f.cell, 3)) flash(c, f, e, f.pow('dmg'));
    });
  },
  panopticam(c, f) {
    f.busyUntil = c.time + 0.9;
    const seen = c.enemiesOf(f).sort((a, b) => b.dealt - a.dealt || a.uid - b.uid).slice(0, f.val('n'));
    c.after(0.5, () => {
      if (!f.alive) return;
      for (const e of seen) {
        if (!e.alive) continue;
        c.emit({ t: 'fx', kind: 'fence', to: e.uid, dur: f.val('stun') });
        e.mana = 0;
        c.stun(e, f.val('stun'));
        flash(c, f, e, f.pow('dmg'));
      }
    });
  },
  rolly(c, f, t) {
    launch(c, f, t, 'bolt', 0.2, () => flash(c, f, t, f.pow('dmg')), 0.1);
  },
  sinnar(c, f) {
    f.busyUntil = c.time + 1;
    c.after(0.6, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'cut' });
      c.emit({ t: 'fx', kind: 'blast', cell: f.cell, radius: 2.6 });
      for (const e of c.enemiesNear(f, f.cell, 3)) {
        flash(c, f, e, f.pow('dmg'));
        c.stun(e, f.val('stun'));
      }
    });
  },
  obscura(c, f) {
    f.busyUntil = c.time + 1.2;
    c.after(0.5, () => {
      if (!f.alive) return;
      c.emit({ t: 'fx', kind: 'cut' });
      // Nearest and farthest trade places, then the next pair, and so on.
      const row = c.enemiesOf(f).sort((a, b) => dist(f.cell, a.cell) - dist(f.cell, b.cell) || a.uid - b.uid);
      c.shuffle(row, [...row].reverse(), OBSCURA_TURN);
      for (const e of row) flash(c, f, e, f.pow('dmg'));
    });
  },
};

export const OBSCURA_TURN = 0.55;

export function castAbility(c: Combat, f: Fighter, target: Fighter) {
  const cast = CASTS[f.def.id];
  if (!cast) throw new Error(`No ability for ${f.def.id}`);
  cast(c, f, target);
}

export const hasAbility = (id: string) => id in CASTS;
