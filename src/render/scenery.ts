import * as THREE from 'three';
import type { Vista } from './assets';
import type { ModelPart } from './modelCodec';
import { pause } from './pace';
import { rehearsed } from './rehearse';
import { strips } from './strips';

/** How far down and up the pictures of the sky go, in degrees, as rendered by blender/build_vista.py. */
export const SKY = { low: -8, high: 72 };

/** Reads a picture of the sky, and gives its brightest parts their brightness back. */
const HEAVENS = `uniform sampler2D dawn;
uniform sampler2D eclipse;
uniform float night;
uniform vec2 power;
vec3 unpack(vec3 c) { c = pow(c, vec3(2.2)); return c / max(1.0 - c, 0.012); }
vec3 heavens(vec3 way) {
  float up = degrees(asin(clamp(way.y, -1.0, 1.0)));
  vec2 p = vec2(0.5 + atan(way.x, -way.z) / 6.2831853, clamp((up - ${SKY.low.toFixed(1)}) / ${(SKY.high - SKY.low).toFixed(1)}, 0.002, 0.998));
  vec3 a = night < 1.0 ? unpack(textureLod(dawn, p, 0.0).rgb) * power.x : vec3(0.0);
  vec3 b = night > 0.0 ? unpack(textureLod(eclipse, p, 0.0).rgb) * power.y : vec3(0.0);
  return mix(a, b, night);
}`;

const texture = (image: ImageBitmap | null, color: boolean, again: boolean) => {
  const t = new THREE.Texture(image);
  t.flipY = false;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (again) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  } else {
    t.generateMipmaps = false;
    t.minFilter = THREE.LinearFilter;
  }
  t.needsUpdate = true;
  return t;
};

/** The land and the sky, lit by the same sun. */
export class Scenery {
  readonly group = new THREE.Group();
  readonly wear: THREE.Texture;
  readonly puff: THREE.Texture;
  private readonly textures: THREE.Texture[];
  private gone = false;
  /** Shared by everything that shows the sky, or fades into it. */
  private readonly heavens: Record<string, THREE.IUniform>;
  private readonly dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  readonly ground: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  private readonly orb: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

  constructor(vista: Vista, land: ModelPart) {
    const [dawn, eclipse] = [texture(vista.dawn, false, false), texture(vista.eclipse, false, false)];
    dawn.wrapS = eclipse.wrapS = THREE.RepeatWrapping;
    const [soil, relief] = [texture(vista.ground, true, true), texture(vista.relief, false, true)];
    this.wear = texture(vista.wear, false, true);
    this.puff = texture(vista.puff, false, false);
    this.textures = [dawn, eclipse, soil, relief, this.wear, this.puff];
    this.heavens = { dawn: { value: dawn }, eclipse: { value: eclipse }, night: { value: 0 }, power: { value: new THREE.Vector2(1, 1) } };

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 48, 24), new THREE.ShaderMaterial({
      uniforms: this.heavens, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false,
      vertexShader: `varying vec3 way;
void main() {
  way = position;
  // Always just as far away, wherever one stands.
  gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
}`,
      fragmentShader: `varying vec3 way;
${HEAVENS}
void main() { gl_FragColor = vec4(heavens(normalize(way)), 1.0); }`,
    }));
    this.dome.renderOrder = -10;
    this.dome.frustumCulled = false;

    const shape = new THREE.BufferGeometry();
    shape.setAttribute('position', new THREE.BufferAttribute(land.position, 3));
    shape.setAttribute('normal', new THREE.BufferAttribute(land.normal, 3));
    // Laid out from above.
    const flat = new Float32Array((land.position.length / 3) * 2);
    for (let i = 0; i < flat.length / 2; i++) flat.set([land.position[i * 3] / 7, -land.position[i * 3 + 2] / 7], i * 2);
    shape.setAttribute('uv', new THREE.BufferAttribute(flat, 2));
    shape.setIndex(new THREE.BufferAttribute(land.index, 1));
    const earth = new THREE.MeshStandardMaterial({ map: soil, normalMap: relief, normalScale: new THREE.Vector2(1.25, 1.25), roughness: 0.93, metalness: 0 });
    earth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.heavens);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPlace;\nvarying float vPressed;\nattribute float pressed;').replace('#include <begin_vertex>', `#include <begin_vertex>
vPlace = position;
vPressed = 0.0;
#ifdef USE_INSTANCING
// A print in it, see tracks.ts: more of the same earth.
vPlace = (instanceMatrix * vec4(position, 1.0)).xyz;
vMapUv = vNormalMapUv = vec2(vPlace.x, -vPlace.z) / 7.0;
// Loose earth around it is lighter, and what has been pressed flat is darker.
vPressed = pressed > 0.5 ? 1.0 : -smoothstep(0.01, 0.032, position.y);
#endif`);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vPlace;\nvarying float vPressed;\n${HEAVENS}`)
        // The same earth twice, the second time larger and turned round, so that nobody sees where it starts again.
        .replace('#include <map_fragment>', `vec2 other = mat2(0.79, 0.61, -0.61, 0.79) * vMapUv * 0.31 + 0.37;
// Whatever lay there has been pressed flat.
vec3 soil = texture2D(map, vMapUv, 4.0 * max(0.0, vPressed)).rgb;
vec3 wide = texture2D(map, other).rgb;
diffuseColor.rgb *= soil * mix(vec3(1.0), wide / 0.24, 0.55) * 0.78;
float patch1 = texture2D(map, other * 0.17).g;
diffuseColor.rgb *= 0.55 + patch1 * 2.4;
diffuseColor.rgb *= 1.0 - (vPressed > 0.0 ? 0.58 : 0.5) * vPressed;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, 0.88 * max(0.0, vPressed)));')
        // Far away it becomes the land in the picture.
        .replace('#include <opaque_fragment>', `vec3 out1 = vPlace - cameraPosition;
float far1 = smoothstep(34.0, 105.0, length(vPlace.xz));
outgoingLight = mix(outgoingLight, heavens(normalize(vec3(out1.x, min(out1.y, -0.012 * length(out1.xz)), out1.z))), far1);
#include <opaque_fragment>`);
    };
    earth.customProgramCacheKey = () => 'earth';
    this.ground = new THREE.Mesh(shape, earth);
    this.ground.receiveShadow = true;
    this.ground.frustumCulled = false;

    this.orb = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { moon: { value: new THREE.Vector2(9, 9) }, sun: { value: 0 }, burst: { value: 0 }, ring: { value: 0 }, t: { value: 0 } },
      transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 at;\nvoid main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 at;
uniform vec2 moon;
uniform float sun;
uniform float burst;
uniform float ring;
uniform float t;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
/** Threads of gas along the lines of the sun's magnetism: long at its waist, short and combed at its poles. */
float threads(vec2 p, float r) {
  vec2 d = p / r;
  float a = 0.0, w = 0.5, f = 3.0;
  for (int i = 0; i < 5; i++) {
    a += w * noise(d * f + vec2(r * 0.35, -r * 0.2) + float(i) * 7.3 + t * 0.012);
    f *= 2.15;
    w *= 0.55;
  }
  return a;
}
void main() {
  // One is the edge of the sun; the plane reaches six times as far.
  vec2 p = at * 6.0;
  float r = length(p);
  float soft = fwidth(r) * 1.2;
  float disc = smoothstep(1.0 + soft, 1.0 - soft, r);
  float dark = smoothstep(1.03 + soft, 1.03 - soft, length(p - moon));
  vec3 c = vec3(1.0, 0.9, 0.72) * sun * disc * (0.55 + 0.45 * sqrt(max(0.0, 1.0 - r * r)));
  if (burst > 0.0 && r > 0.9) {
    float k = max(r, 1.0);
    float th = threads(p, k);
    float waist = 0.6 + 0.8 * pow(abs(dot(p / k, normalize(vec2(0.94, 0.34)))), 1.5);
    float long1 = pow(k, -2.4 / waist) * (0.03 + 5.0 * th * th * th) + 1.5 * exp(-(k - 1.0) * 11.0);
    float end = 1.0 - smoothstep(3.0, 5.9, k);
    c += mix(vec3(1.0, 0.96, 0.9), vec3(0.72, 0.8, 1.0), smoothstep(1.0, 3.0, k)) * long1 * end * end * burst;
    // Flames that stand on its edge.
    float a = atan(p.y, p.x);
    float flame = smoothstep(0.7, 0.95, noise(vec2(a * 5.0, 3.0))) * exp(-(k - 1.0) * 38.0);
    c += vec3(1.0, 0.16, 0.2) * flame * 5.0 * burst;
  }
  // The last bead of sunlight on its rim.
  c += vec3(1.0, 0.62, 0.36) * 0.05 * burst * exp(-r * 0.55);
  float bead = length(p - normalize(vec2(-0.9, -0.42)) * 1.02);
  c = c * (1.0 - dark) + vec3(1.0, 0.95, 0.85) * ring * (exp(-bead * bead * 60.0) * 60.0 + 0.9 / (1.0 + bead * bead * 14.0));
  gl_FragColor = vec4(c, dark * smoothstep(0.0, 0.2, max(burst, disc)));
}`,
    }));
    this.orb.renderOrder = -9;
    this.orb.visible = false;
    this.group.add(this.dome, this.ground, this.orb);
  }

  /** From day, at 0, to night in the middle of it, at 1, and how bright each of them is. */
  sky(night: number, day = 1, dark = 1) {
    this.heavens.night.value = night;
    this.heavens.power.value.set(day, dark);
  }

  /** The sun: where it is, how wide, how bright, where the moon stands before it, and how much of its crown shows. */
  sun(at: THREE.Vector3, r: number, power: number, moon: readonly [number, number], burst: number, ring: number, t: number) {
    const u = this.orb.material.uniforms;
    this.orb.visible = true;
    this.orb.position.copy(at);
    this.orb.lookAt(0, 0, 0);
    this.orb.scale.setScalar(r * 6);
    u.moon.value.fromArray(moon);
    Object.assign(u.sun, { value: power });
    Object.assign(u.burst, { value: burst });
    Object.assign(u.ring, { value: ring });
    Object.assign(u.t, { value: t });
  }

  clear() {
    this.orb.visible = false;
  }

  /** What metal and glass reflect, and the light that comes from all sides, by day and by night. */
  async mirrors(r: THREE.WebGLRenderer): Promise<[day: THREE.WebGLRenderTarget, night: THREE.WebGLRenderTarget] | null> {
    const { tool: maker, ready } = rehearsed(r, (stand) => new THREE.PMREMGenerator(stand));
    const scene = new THREE.Scene();
    const dome = this.dome.clone();
    // Seen by six cameras in turn, each of which looks somewhere else.
    const floor = new THREE.Mesh(new THREE.CircleGeometry(200, 32).rotateX(-Math.PI / 2).translate(0, -6, 0), new THREE.MeshBasicMaterial({ toneMapped: false }));
    scene.add(dome, floor);
    const make = (night: number, earth: THREE.ColorRepresentation) => {
      this.sky(night);
      floor.material.color.set(earth);
      return maker.fromScene(scene, 0.01, 0.1, 500);
    };
    const day = () => make(0, '#6b5038');
    const night = () => make(1, '#1a1212');
    // The first time nothing is drawn, only compiled.
    const made = [day()];
    await ready();
    for (const what of [day, night]) {
      await pause();
      if (!this.gone) made.push(what());
    }
    maker.dispose();
    floor.geometry.dispose();
    floor.material.dispose();
    made.shift()!.dispose();
    if (!this.gone) return [made[0], made[1]];
    for (const m of made) m.dispose();
    return null;
  }

  /** Send the pictures to the graphics card, one at a time and the large ones in strips. */
  async upload(r: THREE.WebGLRenderer) {
    for (const t of this.textures) {
      await pause();
      if (this.gone) return;
      if (t.generateMipmaps) r.initTexture(t);
      else await strips(r, t, () => !this.gone);
    }
  }

  dispose() {
    this.gone = true;
    for (const t of this.textures) {
      (t.image as ImageBitmap | null)?.close?.();
      t.dispose();
    }
    for (const m of [this.dome, this.ground, this.orb]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

const PUFFS = 320;
/** How soon the air stops them. */
const SLOWS = 1.7;

/** Dust: clouds of it rendered in Blender, that swell, drift and settle in the light of the scene. */
export class Dust {
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly all = Array.from({ length: PUFFS }, () => ({ at: new THREE.Vector3(), go: new THREE.Vector3(), age: 9, life: 1, size: 1, thick: 0, turn: 0, kind: 0 }));
  private readonly data = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  private readonly m = new THREE.Matrix4();
  private readonly order: number[] = Array.from({ length: PUFFS }, (_, i) => i);
  private next = 0;

  constructor(map: THREE.Texture) {
    const shape = new THREE.PlaneGeometry(1, 1);
    shape.setAttribute('kind', this.data);
    this.mesh = new THREE.InstancedMesh(shape, new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, sun: { value: new THREE.Color() }, air: { value: new THREE.Color() }, from: { value: new THREE.Vector3(0, 1, 0) } },
      transparent: true, depthWrite: false, toneMapped: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 kind;
varying vec2 at;
varying vec2 way;
varying float thick;
varying float high;
varying float front;
uniform vec3 from;
void main() {
  // Always turned towards the viewer.
  vec4 mid = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float size = length(instanceMatrix[0].xyz);
  float c = cos(kind.y), s = sin(kind.y);
  vec2 p = position.xy * size;
  vec4 v = mid + vec4(c * p.x - s * p.y, s * p.x + c * p.y, 0.0, 0.0);
  at = (uv + vec2(mod(kind.x, 2.0), floor(kind.x / 2.0))) * 0.5;
  way = uv * 2.0 - 1.0;
  thick = kind.z * smoothstep(0.25, 1.6, -mid.z);
  high = (inverse(viewMatrix) * v).y / size;
  // Light that comes from behind shines through its edges.
  front = pow(max(0.0, dot(normalize(mid.xyz), normalize((viewMatrix * vec4(from, 0.0)).xyz))), 5.0);
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader: `uniform sampler2D map;
uniform vec3 sun;
uniform vec3 air;
varying vec2 at;
varying vec2 way;
varying float thick;
varying float high;
varying float front;
void main() {
  vec4 s = texture2D(map, at);
  float a = s.a * thick * smoothstep(0.0, 0.28, high) * (1.0 - smoothstep(0.7, 1.0, length(way)));
  vec3 c = vec3(0.5, 0.42, 0.35) * (air * (0.5 + 0.5 * s.r) + sun * (0.12 + 0.3 * s.r + front * 2.4 * (1.0 - 0.65 * s.a)));
  gl_FragColor = vec4(c * a, a);
}`,
    }), PUFFS);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.count = 0;
  }

  /** Raise some, which then drifts off in some direction, or did so `age` seconds ago. */
  raise(x: number, y: number, z: number, size: number, thick: number, life: number, go: readonly [number, number, number] = [0, 0.3, 0], age = 0) {
    const p = this.all[this.next++ % PUFFS];
    p.at.set(x, y, z);
    p.go.fromArray(go);
    p.at.addScaledVector(p.go, (1 - Math.exp(-age * SLOWS)) / SLOWS);
    p.go.multiplyScalar(Math.exp(-age * SLOWS));
    Object.assign(p, { age, life, size, thick, turn: Math.random() * 6.3, kind: Math.floor(Math.random() * 4) });
  }

  light(sun: THREE.Color, sunPower: number, from: THREE.Vector3, air: THREE.Color, airPower: number) {
    const u = this.mesh.material.uniforms;
    u.sun.value.copy(sun).multiplyScalar(sunPower / Math.PI);
    u.air.value.copy(air).multiplyScalar(airPower);
    u.from.value.copy(from).normalize();
  }

  update(dt: number) {
    for (const p of this.all) {
      if (p.age >= p.life) continue;
      p.age += dt;
      p.at.addScaledVector(p.go, dt);
      p.go.multiplyScalar(Math.exp(-dt * SLOWS));
      p.turn += dt * 0.12 * (p.kind % 2 ? 1 : -1);
    }
  }

  /** The far ones first. */
  lay(eye: THREE.Vector3) {
    const { all, order, mesh, data, m } = this;
    const far = (i: number) => all[i].at.distanceToSquared(eye);
    order.sort((a, b) => far(b) - far(a));
    let n = 0;
    for (const i of order) {
      const p = all[i];
      if (p.age >= p.life) continue;
      const k = p.age / p.life;
      const size = p.size * (0.45 + 1.15 * (1 - (1 - k) ** 2.2));
      mesh.setMatrixAt(n, m.makeScale(size, size, size).setPosition(p.at.x, p.at.y + size * 0.24, p.at.z));
      data.setXYZW(n, p.kind, p.turn, p.thick * Math.min(1, k * 9) * (1 - k) ** 1.4, 0);
      n++;
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = data.needsUpdate = true;
  }

  clear() {
    for (const p of this.all) p.age = 9e9;
    this.mesh.count = 0;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
