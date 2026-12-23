import * as THREE from 'three';

const NOISE = `float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}`;

/** How light is laid over light: added to it, however much there is already. */
export const SHINING = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending } as const;

/** A point of light that thins out to nothing, without an edge anywhere. */
export const haloTexture = () => {
  const n = 128;
  const data = new Uint8Array(n * n * 4).fill(255);
  for (let i = 0; i < n * n; i++) {
    const r2 = (((i % n) + 0.5) / n * 2 - 1) ** 2 + ((Math.floor(i / n) + 0.5) / n * 2 - 1) ** 2;
    data[i * 4 + 3] = r2 >= 1 ? 0 : Math.round(255 * Math.exp(-r2 * 3.4) * (1 - r2) ** 1.5);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
};

const light = (uniforms: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string) => new THREE.ShaderMaterial({
  ...SHINING, uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, forceSinglePass: true,
});

/** One unit long, pointing along z from the origin, and wider at the far end. */
const shaft = () => new THREE.CylinderGeometry(1, 0.42, 1, 32, 1, true).translate(0, 0.5, 0).rotateX(Math.PI / 2);

/** A beam of light with dust in it: brightest along its middle, and without an edge. */
export class Beam {
  readonly mesh = new THREE.Mesh(shaft(), light(
    { color: { value: new THREE.Color() }, strength: { value: 0 }, core: { value: 1 }, fade: { value: 0 }, span: { value: 1 }, t: { value: 0 } },
    // Never worked out beyond its rim, where it is seen edge-on and any number may come out.
    `centroid varying vec2 at;
centroid varying float facing;
centroid varying float across;
void main() {
  at = uv;
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  // As bright along its middle when it comes straight at the viewer as from the side.
  vec3 eye = normalize(-p.xyz);
  float side = length(cross(normalize((modelViewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz), eye));
  across = side;
  facing = clamp(dot(normalize(normalMatrix * normal), eye) / max(side, 0.12), -1.0, 1.0);
  gl_Position = projectionMatrix * p;
}`,
    `uniform vec3 color;
uniform float strength;
uniform float core;
uniform float fade;
uniform float span;
uniform float t;
centroid varying vec2 at;
centroid varying float facing;
centroid varying float across;
${NOISE}
void main() {
  float mid = min(abs(facing), 1.0);
  float round = at.x * 6.2831853;
  float aside = smoothstep(0.3, 0.9, across);
  // Drifting dust, which only shows from the side. The same all the way round, so that there is no seam.
  float dust = 1.0 + ((noise(vec2(at.y * span * 1.5 - t * 1.4, 3.0 * sin(round) + t * 0.3)) - 0.5) * 0.7 + (noise(vec2(at.y * span * 5.0 - t * 2.6, 7.0 * cos(round) - t * 0.5)) - 0.5) * 0.5) * aside;
  // Threads that run along it, as in light that comes through a window.
  float threads = 1.0 + (noise(vec2(5.0 * sin(round) + 9.0, 5.0 * cos(round) + t * 0.6)) - 0.5) * 1.5 * aside;
  // A thin veil all around, and most of the light in the middle. It gets thinner on its way, as it has more and more room.
  float veil = 0.26 * pow(mid, 1.5) * threads + 0.5 * pow(mid, 16.0);
  float a = strength * veil * dust * smoothstep(0.0, 0.02, at.y) * mix(1.35, 0.8, sqrt(max(at.y, 0.0))) * mix(1.0, 1.0 - smoothstep(0.35, 1.0, at.y), fade);
  gl_FragColor = vec4(mix(color, vec3(1.0, 0.98, 0.94), core * pow(mid, 12.0)) * a, 1.0);
  #include <colorspace_fragment>
}`,
  ));

  constructor() {
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** `core` is how white its middle is, and `fade` how much of it is gone at the far end. */
  shine(from: THREE.Vector3, to: THREE.Vector3, wide: number, color: THREE.ColorRepresentation, strength: number, t: number, core = 1, fade = 0) {
    const { mesh } = this;
    const u = mesh.material.uniforms;
    mesh.visible = strength > 0.004;
    mesh.position.copy(from);
    mesh.lookAt(to);
    const long = from.distanceTo(to);
    mesh.scale.set(wide, wide, long);
    u.color.value.set(color);
    Object.assign(u.strength, { value: strength });
    Object.assign(u.core, { value: core });
    Object.assign(u.fade, { value: fade });
    Object.assign(u.span, { value: long });
    Object.assign(u.t, { value: t });
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

const PIECES = 40;
/** Two corners for every place along the way. Where that is gets worked out on the graphics card. */
const band = () => {
  const g = new THREE.BufferGeometry();
  const at: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= PIECES; i++) {
    at.push(i / PIECES, -1, 0, i / PIECES, 1, 0);
    if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setIndex(index);
  return g;
};

/** Light on its way from one place to another in a bow, always facing the viewer, with a head and a tail. */
export class Stream {
  readonly mesh = new THREE.Mesh(band(), light(
    { a: { value: new THREE.Vector3() }, b: { value: new THREE.Vector3() }, c: { value: new THREE.Vector3() }, color: { value: new THREE.Color() }, wide: { value: 0.2 }, part: { value: new THREE.Vector2(0, 1) }, strength: { value: 1 }, t: { value: 0 } },
    `uniform vec3 a;
uniform vec3 b;
uniform vec3 c;
uniform float wide;
uniform vec2 part;
uniform float t;
varying vec2 at;
void main() {
  float k = mix(part.x, part.y, position.x);
  vec3 p = mix(mix(a, b, k), mix(b, c, k), k);
  vec3 along = normalize(mix(b - a, c - b, k) + 1e-5);
  vec3 side = normalize(cross(along, cameraPosition - p));
  // It writhes a little, and is thickest just behind its head.
  p += side * sin(k * 17.0 - t * 9.0) * wide * 0.2 * position.x * (1.0 - position.x);
  float girth = smoothstep(0.0, 0.7, position.x) * (1.0 - 0.75 * smoothstep(0.86, 1.0, position.x));
  p += side * position.y * wide * (0.12 + girth);
  at = vec2(position.x, position.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
    `uniform vec3 color;
uniform float strength;
uniform float t;
varying vec2 at;
${NOISE}
void main() {
  float y = abs(at.y);
  float threads = 0.75 + 0.5 * noise(vec2(at.x * 7.0 - t * 7.0, at.y * 2.5));
  float a = strength * exp(-y * y * 4.5) * (1.0 - y) * threads * smoothstep(0.0, 0.25, at.x) * (1.0 - smoothstep(0.72, 0.98, at.x));
  gl_FragColor = vec4(mix(color, vec3(1.0), exp(-y * y * 26.0) * 0.6) * a * (1.5 + 4.0 * exp(-y * y * 18.0)), 1.0);
  #include <colorspace_fragment>
}`,
  ));

  constructor() {
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** From `a` to `c`, bowing out through `b`. Only what lies between `tail` and `head` shows, from 0 to 1. */
  flow(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, tail: number, head: number, wide: number, color: THREE.ColorRepresentation, strength: number, t: number) {
    const u = this.mesh.material.uniforms;
    this.mesh.visible = head - tail > 0.004 && strength > 0.004;
    u.a.value.copy(a);
    u.b.value.copy(b);
    u.c.value.copy(c);
    u.color.value.set(color);
    u.part.value.set(tail, head);
    Object.assign(u.wide, { value: wide });
    Object.assign(u.strength, { value: strength });
    Object.assign(u.t, { value: t });
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
