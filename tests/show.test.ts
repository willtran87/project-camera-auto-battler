import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { tilt } from '../src/app/gamepad';
import { ALBUM_SIZE, loadPrints, savePrints } from '../src/app/photos';
import type { Print } from '../src/app/photos';
import { freshProfile } from '../src/app/profile';
import { ASSIGNMENTS } from '../src/data/choices';
import { ITEMS } from '../src/data/items';
import { LOOKS } from '../src/data/looks';
import { UNITS } from '../src/data/units';
import { beginBattles, resolveRound } from '../src/game/round';
import { autoFill, buy, newGame } from '../src/game/state';
import { mix } from '../src/music';
import { SCORES, phrase } from '../src/scores';
import { ModelBatch } from '../src/render/batch';
import { Debris } from '../src/render/debris';
import { Gear, finishOf } from '../src/render/gear';
import type { Model } from '../src/render/modelCodec';
import { MOODS, sceneFor } from '../src/render/mood';
import { Paint } from '../src/render/paint';
import { Swarm } from '../src/render/swarm';
import { STEPS } from '../src/ui/coach';
import { slideName } from '../src/ui/hud';
import { albumPage, resultsPage } from '../src/ui/sheets';
import { escape, ordinal } from '../src/ui/text';

const thing = (): Model => ({
  nodes: { Body: [0, 0, 0] },
  parts: [{
    node: 'Body', leather: false, verts: 3, indices: 3, runs: [[1, 3]], sphere: [0, 0, 0, 1], uv: () => new Float32Array(6),
    position: new Float32Array(9), normal: new Float32Array(9), paint: new Uint8Array(3), index: new Uint32Array([0, 1, 2]),
  }],
});
const batchOf = (...ids: string[]) => {
  const b = new ModelBatch(new Paint(), { paint: { verts: 900, indices: 900 } }, true, 80);
  for (const id of ids) b.define(id, thing());
  return b;
};
const drawn = (b: ModelBatch) => (b.group.children[0] as THREE.BatchedMesh).instanceCount;

describe('music', () => {
  it('sings notes from the chord, the same ones every time round', () => {
    for (const [place, score] of Object.entries(SCORES)) {
      expect(score.song).toHaveLength(16);
      for (let bar = 0; bar < score.song.length; bar++) {
        const line = phrase(bar, score);
        expect(line).toEqual(phrase(bar, score));
        const names = score.song[bar].map((n) => n % 12);
        for (const n of line) if (n !== null) expect(names).toContain(n % 12);
        expect(line.some((n) => n !== null), `${place}, bar ${bar}`).toBe(true);
      }
    }
    expect(new Set(Object.values(SCORES).map((s) => JSON.stringify([s.bpm, s.song]))).size).toBe(Object.keys(SCORES).length);
  });

  it('adds drums to a battle and drops the melody when you are close to losing', () => {
    expect(mix('shop', false).drums).toBeLessThan(mix('battle', false).drums);
    for (const s of ['shop', 'battle'] as const) expect(mix(s, true)).toMatchObject({ tune: 0, tick: 0.9 });
    expect(mix('title', true)).toEqual(mix('title', false));
  });
});

describe('what cameras wear', () => {
  const kit = ITEMS.filter((i) => !i.from).map((i) => i.id);

  it('shows both halves of combined kit, and gives everything back', () => {
    const b = batchOf(...kit.map((k) => `kit_${k}`), 'lookstrap', ...LOOKS.map((l) => l.id));
    const empty = drawn(b);
    for (const u of UNITS) {
      const on = new THREE.Object3D();
      const g = new Gear(u.id, b, on);
      for (const i of ITEMS) {
        g.wear([i.id]);
        expect(on.children, `${u.id} with ${i.id}`).toHaveLength(new Set(i.from ?? [i.id]).size);
        for (const o of on.children) expect(o.position.toArray().every(Number.isFinite)).toBe(true);
      }
      g.wear(kit.slice(0, 3), { finish: 'finish-gold', strap: 'strap-red', sticker: 'sticker-star', paper: 'paper-studio' });
      expect(on.children.length).toBeGreaterThan(3);
      g.dispose();
      expect(on.children).toHaveLength(0);
    }
    expect(drawn(b)).toBe(empty);
  });

  it('leaves every authored colour alone unless a finish is picked', () => {
    expect(finishOf(undefined)).toBe('#ffffff');
    expect(finishOf(freshProfile().looks)).toBe('#ffffff');
  });
});

describe('debris', () => {
  it('stays on the table, never overflows and clears itself away', () => {
    const b = batchOf('bit_cap', 'bit_battery', 'bit_roll', 'bit_screw', 'bit_glass');
    const d = new Debris(b);
    for (let i = 0; i < 12; i++) d.burst(new THREE.Vector3(0, 1, 0), 9);
    expect(d.count).toBe(48);
    for (let i = 0; i < 100; i++) d.update(0.05);
    expect(d.count).toBe(0);
    expect(drawn(b)).toBe(0);
  });
});

describe('rings and cracks', () => {
  it('draw as many as were added this frame, up to their limit', () => {
    const s = new Swarm(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial(), 4);
    for (const n of [3, 9, 0]) {
      s.begin();
      for (let i = 0; i < n; i++) s.lay(new THREE.Vector3(i, 0, 0), 1, '#f00');
      s.end();
      expect(s.mesh.count).toBe(Math.min(4, n));
    }
  });
});

describe('sets and light', () => {
  it('has light for every assignment, and moves through the day without one', () => {
    for (const a of ASSIGNMENTS) for (let r = 1; r <= 3; r++) expect(MOODS[sceneFor(r, a.id).mood], a.id).toBeDefined();
    expect([1, 2, 3, 4].map((r) => sceneFor(r, null))).toEqual([
      { set: 'studio', mood: 'morning' }, { set: 'studio', mood: 'day' }, { set: 'studio', mood: 'golden' }, { set: 'studio', mood: 'morning' },
    ]);
  });
});

describe('controller stick', () => {
  it('ignores a resting stick, points where it is pushed and never exceeds full speed', () => {
    expect(tilt(0.1, -0.1)).toEqual([0, 0]);
    expect(tilt(1, 0)[0]).toBeCloseTo(1);
    expect(tilt(0.5, 0)[0]).toBeLessThan(0.3);
    const [x, y] = tilt(1, 1);
    expect(Math.hypot(x, y)).toBeLessThanOrEqual(1.0001);
    expect(x).toBeCloseTo(y);
  });
});

describe('prints', () => {
  afterEach(() => vi.unstubAllGlobals());
  const print = (id: number): Print => ({ id, at: id, caption: `Print ${id}`, src: `data:image/jpeg;base64,${'x'.repeat(100)}` });
  const storage = (room: number) => {
    const kept: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => kept[k] ?? null,
      setItem: (k: string, v: string) => {
        if (v.length > room) throw new Error('QuotaExceededError');
        kept[k] = v;
      },
    });
    return kept;
  };

  it('keeps the newest up to the size of the album', () => {
    storage(1e6);
    savePrints(Array.from({ length: ALBUM_SIZE + 5 }, (_, i) => print(i)));
    expect(loadPrints()).toHaveLength(ALBUM_SIZE);
    expect(loadPrints()[0].id).toBe(0);
  });

  it('makes room by dropping the oldest when the browser is full', () => {
    storage(3000);
    const kept = savePrints(Array.from({ length: 40 }, (_, i) => print(i)));
    expect(kept.length).toBeGreaterThan(5);
    expect(kept.length).toBeLessThan(40);
    expect(loadPrints()).toEqual(kept);
  });

  it('ignores damaged storage and anything that is not a picture', () => {
    const kept = storage(1e6);
    kept['autofocus.prints'] = '{oops';
    expect(loadPrints()).toEqual([]);
    kept['autofocus.prints'] = JSON.stringify([print(1), { ...print(2), src: 'https://example.com/a.jpg' }, null]);
    expect(loadPrints()).toEqual([print(1)]);
  });
});

describe('the guide', () => {
  it('moves on as a new player does things', () => {
    const g = newGame(3, 'auto');
    const me = g.players[0];
    const at = (battle = false) => STEPS.find((s) => !s.done?.({ g, me, battle }))!.id;
    expect(at()).toBe('buy');
    me.gold = 20;
    for (let i = 0; i < 3; i++) buy(g, me, me.shop.findIndex((s) => s));
    expect(at()).toBe('place');
    autoFill(me);
    expect(at()).toBe('front');
    expect(new Set(STEPS.map((s) => s.id)).size).toBe(STEPS.length);
  });
});

describe('pages', () => {
  it('drops a brand from a narrow slide only where the name starts with it', () => {
    for (const u of UNITS) expect(slideName(u).replace(/<[^>]*>/g, '')).toBe(u.name);
  });

  it('reads places and names out properly', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd']);
    expect(escape('<b>"&')).not.toMatch(/[<"]/);
  });

  it('writes every page of the album and the end of a run without gaps', () => {
    const g = newGame(8, 'program');
    for (let i = 0; i < 4; i++) resolveRound(g, beginBattles(g));
    const pages = [...(['prints', 'awards', 'looks', 'rivals', 'pairs'] as const).map((t) => albumPage(t, freshProfile(), [])), resultsPage({ g, me: g.players[0], prints: [], kept: new Set(), canWatch: true, name: '' })];
    for (const p of pages) expect(p).not.toMatch(/undefined|NaN|\[object/);
  });
});

describe('payday', () => {
  it('explains exactly where the money came from', () => {
    const g = newGame(12, 'auto');
    const me = g.players[0];
    me.gold = 34;
    resolveRound(g, beginBattles(g));
    const { base, interest, streak, extra, win, before } = g.pay!;
    expect(before).toBe(34);
    expect(before + base + interest + streak + extra + win).toBe(me.gold);
  });
});
