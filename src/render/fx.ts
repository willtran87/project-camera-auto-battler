import * as THREE from 'three';
import type { BrandId } from '../data/types';
import { Swarm } from './swarm';

type Fx = { obj: THREE.Object3D; age: number; life: number; update: (k: number, dt: number) => void; own?: THREE.BufferGeometry };

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glowTexture = () => canvasTexture(128, (g, s) => {
  const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.3, 'rgba(255,255,255,.75)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, s, s);
});

/** Flash-tube starburst. */
const burstTexture = () => canvasTexture(256, (g, s) => {
  const m = s / 2;
  g.translate(m, m);
  for (let i = 0; i < 16; i++) {
    const long = i % 2 ? 0.62 : 0.98;
    g.rotate(Math.PI / 8);
    const w = g.createLinearGradient(0, 0, m * long, 0);
    w.addColorStop(0, 'rgba(255,255,255,1)');
    w.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = w;
    g.beginPath();
    g.moveTo(0, -m * 0.07);
    g.lineTo(m * long, 0);
    g.lineTo(0, m * 0.07);
    g.fill();
  }
  const r = g.createRadialGradient(0, 0, 0, 0, 0, m * 0.45);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.5, 'rgba(255,255,255,.9)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(-m, -m, s, s);
});

/** Broken glass: rays from an off-centre hit, joined by a few rings. */
const crackTexture = () => canvasTexture(256, (g, s) => {
  // Always the same crack, so the lens looks hit rather than flickering.
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const [x, y] = [s * 0.42, s * 0.4];
  const rays = Array.from({ length: 11 }, (_, i) => {
    const a = (i / 11) * Math.PI * 2 + rnd() * 0.4;
    return Array.from({ length: 5 }, (_, j) => {
      const r = (j / 4) * s * (0.3 + rnd() * 0.16);
      const bend = a + (rnd() - 0.5) * 0.3;
      return [x + Math.cos(bend) * r, y + Math.sin(bend) * r] as const;
    });
  });
  const line = (points: (readonly [number, number])[], w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    points.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.stroke();
  };
  const all = [...rays, ...[1, 2, 3].map((j) => rays.filter((_, i) => i % 3 !== j - 1).map((r) => r[j]))];
  for (const [w, c] of [[7, 'rgba(10,14,18,.55)'], [3.5, 'rgba(255,255,255,.95)']] as const) for (const r of all) line(r, w, c);
});

const hexShape = (r: number) => {
  const s = new THREE.Shape();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return s;
};

export class FxLayer {
  readonly group = new THREE.Group();
  private live: Fx[] = [];
  private readonly glow = glowTexture();
  private readonly burst = burstTexture();
  private readonly crack = crackTexture();
  private readonly ringGeo = new THREE.RingGeometry(0.86, 1, 56).rotateX(-Math.PI / 2);
  private readonly discGeo = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
  private readonly ballGeo = new THREE.SphereGeometry(0.13, 16, 12);
  private readonly planeGeo = new THREE.PlaneGeometry(1, 1);
  private readonly boxGeo = new THREE.BoxGeometry(1, 1, 1);
  private readonly hexGeo = new THREE.ShapeGeometry(hexShape(0.86)).rotateX(-Math.PI / 2);
  private readonly ballMat = new THREE.MeshStandardMaterial({ color: '#1c1d20', roughness: 0.35, metalness: 0.5 });
  private readonly cardMat = new THREE.MeshStandardMaterial({ color: '#fbfbf8', roughness: 0.6, side: THREE.DoubleSide });
  /** Pictures to send to the graphics card before the first battle. */
  readonly textures = [this.glow, this.burst, this.crack];
  /** Rings under cameras and cracks over lenses, set out again every frame. */
  readonly halos = new Swarm(this.ringGeo, this.basic('#fff', 0.85), 64);
  readonly cracks = new Swarm(this.planeGeo, new THREE.MeshBasicMaterial({ map: this.crack, transparent: true, depthWrite: false }), 48);
  readonly marks = new THREE.Group().add(this.halos.mesh, this.cracks.mesh);
  /**
   * One object per kind of material the effects use. Three deletes a shader when the last material
   * using it is disposed of, and effects dispose of theirs within a second. These never are, so
   * each shader is compiled once, ahead of time, instead of again for every flash.
   */
  readonly samples = new THREE.Group().add(
    this.sprite(this.glow),
    new THREE.Mesh(this.planeGeo, this.basic('#fff')),
    new THREE.Mesh(this.planeGeo, this.plain()),
    new THREE.Mesh(this.planeGeo, this.picture(this.glow)),
    new THREE.Mesh(this.ballGeo, this.ballMat),
    new THREE.Mesh(this.planeGeo, this.cardMat),
  );
  /** The same for the shadows of prints (both sides) and cannonballs (Three draws the far side of solid things). */
  readonly shadowSamples = new THREE.Group().add(
    new THREE.Mesh(this.planeGeo, new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })),
    new THREE.Mesh(this.ballGeo, new THREE.MeshDepthMaterial({ side: THREE.BackSide })),
  );

  private add(obj: THREE.Object3D, life: number, update: Fx['update'], own?: THREE.BufferGeometry) {
    this.group.add(obj);
    this.live.push({ obj, age: 0, life, update, own });
    update(0, 0);
  }

  update(dt: number) {
    this.live = this.live.filter((f) => {
      f.age += dt;
      if (f.age >= f.life) {
        this.drop(f);
        return false;
      }
      f.update(f.age / f.life, dt);
      return true;
    });
  }

  clear() {
    for (const f of this.live) this.drop(f);
    this.live = [];
  }

  private drop(f: Fx) {
    this.group.remove(f.obj);
    f.own?.dispose();
    f.obj.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && m !== this.ballMat && m !== this.cardMat) m.dispose();
    });
  }

  /** Flat colour, lit from nowhere. One pass is enough: all its faces are the same colour, so their order doesn't show. */
  private basic(color: THREE.ColorRepresentation, opacity = 1) {
    return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, forceSinglePass: true });
  }

  private plain() {
    return new THREE.MeshBasicMaterial({ color: '#5a98bd' });
  }

  private picture(map: THREE.Texture) {
    return new THREE.MeshBasicMaterial({ map, transparent: true });
  }

  private sprite(map: THREE.Texture, color: THREE.ColorRepresentation = '#fff') {
    return new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, toneMapped: false }));
  }

  /** A flash going off. */
  pop(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation = '#ffffff', life = 0.26) {
    const s = this.sprite(this.burst, color);
    s.position.copy(at);
    s.material.rotation = Math.random() * 3;
    this.add(s, life, (k) => {
      s.scale.setScalar(size * (0.5 + 0.7 * Math.sqrt(k)));
      s.material.opacity = 1 - k * k;
    });
  }

  ring(at: THREE.Vector3, radius: number, color: THREE.ColorRepresentation, life = 0.45) {
    const m = new THREE.Mesh(this.ringGeo, this.basic(color));
    m.position.set(at.x, 0.05, at.z);
    this.add(m, life, (k) => {
      m.scale.setScalar(Math.max(0.01, radius * (1 - (1 - k) ** 3)));
      m.material.opacity = 1 - k * k;
    });
  }

  blast(at: THREE.Vector3, radius: number, color: THREE.ColorRepresentation) {
    const m = new THREE.Mesh(this.discGeo, this.basic('#ffffff'));
    m.position.set(at.x, 0.04, at.z);
    this.add(m, 0.34, (k) => {
      m.scale.setScalar(Math.max(0.01, radius * (0.4 + 0.6 * (1 - (1 - k) ** 3))));
      m.material.opacity = 0.85 * (1 - k);
    });
    this.ring(at, radius * 1.1, color, 0.42);
    this.pop(new THREE.Vector3(at.x, 0.7, at.z), 1.1 + radius * 1.3, '#ffffff', 0.3);
  }

  /** A glowing ball of light. */
  private orb(color: THREE.ColorRepresentation, size: number) {
    const g = new THREE.Group();
    const halo = this.sprite(this.glow, color);
    halo.scale.setScalar(size);
    const core = this.sprite(this.glow);
    core.scale.setScalar(size * 0.54);
    return g.add(halo, core);
  }

  private block(color: THREE.ColorRepresentation, x: number, y: number, z: number) {
    const m = new THREE.Mesh(this.boxGeo, this.basic(color));
    m.scale.set(x, y, z);
    return m;
  }

  /** An ability's glowing frame flying from one place to another. */
  shot(from: THREE.Vector3, to: THREE.Vector3, dur: number, color: THREE.ColorRepresentation, big = false) {
    this.fly(this.orb(color, big ? 0.85 : 0.5), from, to, dur, (g, k) => (g.position.y += Math.sin(Math.PI * k) * 0.08));
  }

  private fly(g: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3, dur: number, path?: (g: THREE.Object3D, k: number) => void) {
    this.add(g, Math.max(0.05, dur), (k) => {
      g.position.lerpVectors(from, to, k);
      path?.(g, k);
    });
  }

  /** An ordinary attack. Every brand has its own. */
  attack(brand: BrandId | null, from: THREE.Vector3, to: THREE.Vector3, dur: number, color: THREE.ColorRepresentation) {
    const aim = (g: THREE.Object3D) => g.lookAt(to.x - from.x, to.y - from.y, to.z - from.z);
    const tumble = (speed: number, arc: number) => (g: THREE.Object3D, k: number) => {
      g.position.y += Math.sin(Math.PI * k) * arc;
      g.rotation.set(k * speed, k * speed * 0.6, 0);
    };
    switch (brand) {
      case 'cannon': {
        const b = new THREE.Mesh(this.ballGeo, this.ballMat);
        b.castShadow = true;
        return this.fly(b, from, to, dur, (g, k) => (g.position.y += Math.sin(Math.PI * k) * 0.7));
      }
      case 'nikkon': {
        const g = new THREE.Group().add(this.block(color, 0.13, 0.13, 0.7), this.block('#fff', 0.06, 0.15, 0.62));
        aim(g);
        return this.fly(g, from, to, dur);
      }
      case 'sonny': {
        const g = new THREE.Group();
        [0, 1, 2].forEach((i) => {
          const o = this.orb(color, 0.4 - i * 0.08);
          o.position.z = -i * 0.3;
          g.add(o);
        });
        aim(g);
        return this.fly(g, from, to, dur);
      }
      case 'fudgifilm':
        return this.fly(new THREE.Group().add(this.block(color, 0.3, 0.22, 0.04), this.block('#fff', 0.2, 0.13, 0.06)), from, to, dur, tumble(11, 0.35));
      case 'leeka': {
        const g = new THREE.Group().add(this.orb('#ffffff', 0.34), this.orb(color, 0.3), this.block(color, 0.035, 0.035, 0.9));
        aim(g);
        return this.fly(g, from, to, dur);
      }
      case 'hassleblad':
        return this.fly(new THREE.Group().add(this.block('#20262b', 0.34, 0.34, 0.12), this.block('#eef2f4', 0.25, 0.25, 0.14)), from, to, dur, tumble(5, 0.2));
      case 'polaroyd':
        return this.fly(this.card(undefined, 0.34), from, to, dur, tumble(9, 0.45));
      case 'gobro':
        return this.fly(this.orb(color, 0.5), from, to, dur, (g, k) => (g.position.y += Math.abs(Math.sin(Math.PI * 2 * k)) * 0.55));
      case 'redd': {
        const len = from.distanceTo(to);
        const g = new THREE.Group();
        const [glow, core] = [this.block(color, 0.15, 0.15, len), this.block('#fff', 0.05, 0.05, len)];
        g.add(glow, core);
        g.position.lerpVectors(from, to, 0.5);
        aim(g);
        return this.add(g, Math.max(0.12, dur * 1.3), (k) => {
          glow.material.opacity = 0.75 * (1 - k * k);
          core.material.opacity = 1 - k * k;
          glow.scale.x = glow.scale.y = 0.15 * (1 - k * 0.7);
        });
      }
      case 'pentacks':
        return this.fly(this.orb(color, 0.48), from, to, dur, (g, k) => (g.position.y += Math.sin(Math.PI * k) * 1.15));
      case 'olympuss': {
        const g = new THREE.Group();
        const ring = new THREE.Mesh(this.ringGeo, this.basic(color));
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
        aim(g);
        return this.fly(g, from, to, dur, (_, k) => ring.scale.setScalar(0.12 + 0.24 * k));
      }
      case 'kodakk':
        return this.fly(new THREE.Group().add(this.block(color, 0.17, 0.2, 0.17), this.block('#1d1e21', 0.19, 0.05, 0.19), this.block('#c3121f', 0.18, 0.06, 0.18)), from, to, dur, tumble(14, 0.6));
      case 'djeye':
        // Up out of sight, then straight down.
        return this.fly(this.orb('#8fd0ff', 0.5), from, to, dur, (g, k) => (g.position.y += Math.sin(Math.PI * Math.sqrt(k)) * 1.7));
      case 'loggitek': {
        const g = new THREE.Group();
        const rings = [0, 1, 2].map((i) => {
          const r = new THREE.Mesh(this.ringGeo, this.basic(color));
          r.rotation.x = Math.PI / 2;
          r.position.z = -i * 0.2;
          r.scale.setScalar(0.3 - i * 0.08);
          g.add(r);
          return r;
        });
        aim(g);
        return this.fly(g, from, to, dur, (_, k) => rings.forEach((r) => (r.material.opacity = 1 - k * 0.5)));
      }
      default:
        return this.shot(from, to, dur, color);
    }
  }

  /** Something wrong inside: a dark puff drifting up. */
  smoke(at: THREE.Vector3, size = 0.5) {
    const s = this.sprite(this.glow, '#23282d');
    const [x, z] = [(Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.3];
    this.add(s, 1.1, (k) => {
      s.position.set(at.x + x + k * 0.2, at.y + 0.3 + k * 0.9, at.z + z);
      s.scale.setScalar(size * (0.5 + k));
      s.material.opacity = 0.55 * Math.min(1, k * 6) * (1 - k);
    });
  }

  /** A pool of light on the table, following something. */
  spotlight(at: THREE.Vector3, radius: number, life: number, color: THREE.ColorRepresentation = '#fff3cf') {
    const disc = new THREE.Mesh(this.discGeo, this.basic(color));
    const glow = this.sprite(this.glow, color);
    const g = new THREE.Group().add(disc, glow);
    this.add(g, life, (k) => {
      const on = Math.min(1, k * 7, (1 - k) * 5);
      disc.position.set(at.x, at.y + 0.028, at.z);
      disc.scale.setScalar(Math.max(0.01, radius * on));
      disc.material.opacity = 0.5 * on;
      glow.position.set(at.x, at.y + 1, at.z);
      glow.scale.setScalar(radius * 3.4);
      glow.material.opacity = 0.32 * on;
    });
  }

  /** Little squares of coloured film, for celebrations. */
  confetti(at: THREE.Vector3, count: number, colors: readonly string[]) {
    const g = new THREE.Group();
    const bits = Array.from({ length: count }, (_, i) => {
      const m = this.block(colors[i % colors.length], 0.13, 0.17, 0.012);
      m.position.copy(at);
      const a = Math.random() * Math.PI * 2;
      const push = 0.8 + Math.random() * 2.3;
      return { m, v: new THREE.Vector3(Math.cos(a) * push, 4 + Math.random() * 3.6, Math.sin(a) * push), spin: 4 + Math.random() * 9 };
    });
    g.add(...bits.map((b) => b.m));
    this.add(g, 2.4, (k, dt) => {
      for (const b of bits) {
        // Paper falls slowly, however fast it went up.
        b.v.y = Math.max(-1.5, b.v.y - 9.5 * dt);
        b.v.x *= 1 - dt * 1.6;
        b.v.z *= 1 - dt * 1.6;
        b.m.position.addScaledVector(b.v, dt);
        b.m.position.y = Math.max(0.03, b.m.position.y);
        b.m.rotation.x += b.spin * dt;
        b.m.rotation.y += b.spin * 0.7 * dt;
        b.m.material.opacity = Math.min(1, (1 - k) * 4);
      }
    });
  }

  /** Something big falling out of the sky. */
  landing(at: THREE.Vector3, dur: number, picture?: THREE.Texture) {
    const g = this.card(picture, 3.4);
    this.add(g, dur + 0.9, (k) => {
      const t = Math.min(1, (k * (dur + 0.9)) / dur);
      g.position.set(at.x, 9 * (1 - t * t) + 0.1, at.z);
      g.rotation.set(-Math.PI / 2, 0, (1 - t) * 0.6);
      g.scale.setScalar(k > 0.9 ? Math.max(0.001, (1 - k) * 10) : 1);
    });
  }

  /** An instant print, spinning from one camera to another. */
  print(from: THREE.Vector3, to: THREE.Vector3, dur: number, picture?: THREE.Texture) {
    const g = this.card(picture);
    this.add(g, dur, (k) => {
      g.position.lerpVectors(from, to, k);
      g.position.y += Math.sin(Math.PI * k) * 1.1;
      g.rotation.set(0.2, k * 9, 0.3);
    });
  }

  /** What a knocked-out camera leaves behind: its own portrait, fluttering down. */
  memento(at: THREE.Vector3, picture?: THREE.Texture) {
    const g = this.card(picture, 0.9);
    const spin = (Math.random() - 0.5) * 1.6;
    const x = at.x;
    const z = at.z;
    this.add(g, 3.2, (k) => {
      const fall = Math.min(1, k * 2.6);
      g.position.set(x + Math.sin(fall * 7) * 0.22 * (1 - fall), 1.5 * (1 - fall) ** 1.4 + 0.06, z);
      g.rotation.set(-Math.PI / 2 + (1 - fall) * Math.sin(fall * 11) * 0.8, 0, spin * fall);
      g.scale.setScalar(k > 0.86 ? Math.max(0.001, (1 - k) / 0.14) : Math.min(1, k * 14));
    });
  }

  private card(picture?: THREE.Texture, size = 0.55) {
    const g = new THREE.Group();
    const back = new THREE.Mesh(this.planeGeo, this.cardMat);
    back.scale.set(size, size * 1.2, 1);
    back.castShadow = true;
    const face = new THREE.Mesh(this.planeGeo, this.plain());
    face.scale.set(size * 0.84, size * 0.84, 1);
    face.position.set(0, size * 0.1, 0.006);
    g.add(back, face);
    if (picture) {
      const pic = new THREE.Mesh(this.planeGeo, this.picture(picture));
      pic.scale.copy(face.scale);
      pic.position.set(0, size * 0.1, 0.012);
      g.add(pic);
    }
    return g;
  }

  bolt(from: THREE.Vector3, to: THREE.Vector3, dur: number, color: THREE.ColorRepresentation) {
    const g = new THREE.Group();
    const steps = 6;
    const layers = [[0.13, this.basic(color)], [0.055, this.basic('#ffffff')]] as const;
    let prev = from.clone();
    for (let i = 1; i <= steps; i++) {
      const p = new THREE.Vector3().lerpVectors(from, to, i / steps);
      if (i < steps) p.add(new THREE.Vector3((Math.random() - 0.5) * 0.4, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.4));
      for (const [w, mat] of layers) {
        const seg = new THREE.Mesh(this.boxGeo, mat);
        seg.scale.set(w, w, prev.distanceTo(p) + 0.03);
        seg.position.lerpVectors(prev, p, 0.5);
        seg.lookAt(p);
        g.add(seg);
      }
      prev = p;
    }
    this.add(g, dur, (k) => layers.forEach(([, mat]) => (mat.opacity = 1 - k * k)));
    this.pop(to, 1, color, 0.2);
  }

  beam(from: THREE.Vector3, dir: THREE.Vector3, dur: number, color: THREE.ColorRepresentation) {
    const len = 16;
    const g = new THREE.Group();
    const mats: [THREE.MeshBasicMaterial, number][] = [];
    for (const [w, c, o] of [[0.62, color, 0.45], [0.3, '#ffffff', 0.95]] as const) {
      const mat = this.basic(c, o);
      const m = new THREE.Mesh(this.boxGeo, mat);
      m.scale.set(w, w * 0.8, len);
      m.position.z = len / 2;
      mats.push([mat, o]);
      g.add(m);
    }
    g.position.copy(from);
    g.lookAt(from.clone().add(dir));
    this.add(g, dur, (k) => {
      g.scale.set(1 - k * 0.85, 1 - k * 0.85, 1);
      for (const [m, o] of mats) m.opacity = o * (1 - k * k);
    });
    this.pop(from, 1.8, color);
  }

  /** Rolling shutter: a slanted sheet sweeping across the table. */
  wave(from: THREE.Vector3, dir: THREE.Vector3, dur: number, color: THREE.ColorRepresentation) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([-0.9, 0, 0.5, 0.9, 0, 0.5, 0.9, 1.4, -0.5, -0.9, 1.4, -0.5], 3));
    // Unused by flat colour, but without them Three would compile a separate shader for this one effect.
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    const g = new THREE.Group();
    const sheets = Array.from({ length: 5 }, (_, i) => {
      const m = new THREE.Mesh(geo, this.basic(i % 2 ? '#ffffff' : color, 0.6));
      m.position.z = -i * 0.32;
      g.add(m);
      return m;
    });
    const at = from.clone().setY(0);
    g.lookAt(dir.clone().setY(0));
    this.add(g, dur, (k) => {
      g.position.copy(at).addScaledVector(dir, k * 9);
      sheets.forEach((s, i) => (s.material.opacity = 0.65 * (1 - k) * (1 - i * 0.17)));
    }, geo);
  }

  zone(cells: THREE.Vector3[], dur: number, color: THREE.ColorRepresentation) {
    const g = new THREE.Group();
    const mat = this.basic(color, 0.5);
    for (const c of cells) {
      const m = new THREE.Mesh(this.hexGeo, mat);
      m.position.set(c.x, 0.035, c.z);
      g.add(m);
    }
    const puffs = cells.map((c) => {
      const s = this.sprite(this.glow, color);
      s.position.set(c.x, 0.5, c.z);
      s.scale.setScalar(2);
      g.add(s);
      return s;
    });
    this.add(g, dur, (k) => {
      const fade = Math.min(1, k * 8, (1 - k) * 6);
      mat.opacity = 0.42 * fade;
      puffs.forEach((p, i) => {
        p.material.opacity = 0.36 * fade;
        p.position.y = 0.5 + Math.sin(k * 14 + i) * 0.14;
      });
    });
  }
}
