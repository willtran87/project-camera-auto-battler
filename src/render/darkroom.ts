import * as THREE from 'three';

/**
 * How the opening is photographed. The scene is drawn with all of its light, far brighter than a screen can be, and what a
 * lens and a roll of film would do to that light is worked out afterwards: what is out of focus, what is smeared because the
 * camera moved, light that spills over, corners that get no light, and in the end how much of it all the film can hold.
 */

const VERTEX = `varying vec2 at;
void main() {
  at = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const COMMON = `varying vec2 at;
uniform vec2 px;
uniform float wide;
float hash(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float light(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`;
/** Without any pattern, for the grain. `hash` is evenly spread instead, which is better for picking points. */
const GRAIN = `float speck(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`;

/** How far away something is, in metres, from what the depth buffer says. */
const DEPTH = `uniform sampler2D depth;
uniform vec2 range;
float far(vec2 p) {
  float d = textureLod(depth, p, 0.0).r;
  return range.x * range.y / (range.y - d * (range.y - range.x));
}`;

/** How wide a point becomes, as a share of the picture's height. Less than nothing in front of what is in focus. */
const CIRCLE = `uniform vec2 focus;
float circle(float z) { return clamp(focus.y * (z - focus.x) / z, -0.013, 0.013); }`;

/** Corners and gaps, where little of the sky's light gets in. */
const NOOKS = `${COMMON}
${DEPTH}
uniform vec2 slope;
vec3 place(vec2 p) { float z = far(p); return vec3((p * 2.0 - 1.0) * slope * z, -z); }
void main() {
  vec3 c = place(at);
  if (-c.z > 60.0) { gl_FragColor = vec4(1.0); return; }
  vec3 r = place(at + vec2(px.x, 0.0)) - c, l = c - place(at - vec2(px.x, 0.0));
  vec3 u = place(at + vec2(0.0, px.y)) - c, d = c - place(at - vec2(0.0, px.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float reach = 0.42;
  // Sixteen ways of looking around, in squares of four by four. The mean of just such a square has no pattern left.
  ivec2 cell = ivec2(gl_FragCoord.xy) & 3;
  float turn = float((cell.x * 4 + cell.y) * 7 & 15) / 16.0 * 6.2831853;
  vec2 wide2 = min(vec2(0.12), reach / (slope * -c.z) * 0.5);
  float sum = 0.0;
  for (int i = 0; i < 11; i++) {
    float a = turn + float(i) * 2.39996323;
    vec3 v = place(at + vec2(cos(a), sin(a)) * wide2 * (float(i) + 0.6) / 11.0) - c;
    float d2 = dot(v, v);
    sum += max(0.0, dot(v, n) - 0.012 * -c.z * 0.25) / (d2 + 0.004) * max(0.0, 1.0 - d2 / (reach * reach));
  }
  gl_FragColor = vec4(clamp(1.0 - sum * 0.115, 0.0, 1.0));
}`;

/** The mean of every square of four by four dots, each looked at once: between the dots a look takes in four. */
const CALM = `${COMMON}
uniform sampler2D map;
void main() {
  float sum = 0.0;
  for (int i = 0; i < 4; i++) sum += textureLod(map, at + (vec2(float(i & 1), float(i >> 1)) * 2.0 - 1.5) * px, 0.0).r;
  gl_FragColor = vec4(sum * 0.25);
}`;

/** Half as large, with how far out of focus it is. One dazzling dot doesn't get to rule its whole neighbourhood. */
const HALVE = `${COMMON}
${DEPTH}
${CIRCLE}
uniform sampler2D map;
void main() {
  vec4 sum = vec4(0.0);
  float near = 1.0;
  float c = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 p = at + (vec2(float(i & 1), float(i >> 1)) - 0.5) * px;
    vec3 s = min(textureLod(map, p, 0.0).rgb, 60.0);
    float w = 1.0 / (1.0 + light(s) * 0.25);
    sum += vec4(s * w, w);
    float k = circle(far(p));
    if (k < near) near = k;
    c += k * 0.25;
  }
  gl_FragColor = vec4(sum.rgb / sum.a, near < 0.0 ? near : c);
}`;

/** Every point that is out of focus becomes a disc, in the shape of the opening of the lens. */
const DISCS = `${COMMON}
uniform sampler2D map;
void main() {
  vec4 mid = textureLod(map, at, 0.0);
  float own = abs(mid.a);
  vec3 sum = mid.rgb;
  float all = 1.0;
  float front = 0.0;
  float turn = hash(gl_FragCoord.xy) * 0.9;
  const float N = 46.0;
  for (float i = 1.0; i <= N; i++) {
    float a = i * 2.39996323 + turn;
    float r = sqrt(i / N) * 0.013;
    vec4 s = textureLod(map, at + vec2(cos(a) / wide, sin(a)) * r, 0.0);
    float size = abs(s.a);
    // What lies behind doesn't spill over what is sharper than itself.
    if (s.a > mid.a) size = min(size, own * 2.0);
    float m = smoothstep(r - 0.0012, r + 0.0012, size);
    if (s.a < 0.0) front += m;
    sum += mix(sum / all, s.rgb, m);
    all += 1.0;
  }
  front = min(1.0, front / N * 3.0) * 0.013;
  gl_FragColor = vec4(sum / all, front > own || mid.a < 0.0 ? -max(own, front) : own);
}`;

/**
 * A small bright point is only met by some of the looks taken around each dot, which leaves its disc speckled. This closes
 * the gaps, and touches nothing that is in focus with nothing in front of it. What comes in lies in front if it is below zero.
 */
const EVEN = `${COMMON}
uniform sampler2D map;
void main() {
  vec4 mid = textureLod(map, at, 0.0);
  float own = max(mid.a, 0.0);
  float r = own > 0.0012 ? min(0.0045, own * 0.6) : 0.0045;
  float w0 = 1.0 / (1.0 + light(mid.rgb));
  vec4 alike = vec4(mid.rgb, 1.0) * w0;
  vec4 any = alike;
  float front = max(-mid.a, 0.0);
  for (int i = 0; i < 12; i++) {
    float a = float(i) * 2.39996323;
    vec4 s = textureLod(map, at + vec2(cos(a) / wide, sin(a)) * r * sqrt((float(i) + 0.5) / 12.0), 0.0);
    vec4 c = vec4(s.rgb, 1.0) / (1.0 + light(s.rgb));
    any += c;
    alike += c * smoothstep(0.0, max(own, 1e-4), s.a) * step(0.0012, own);
    front += max(-s.a, 0.0);
  }
  front /= 13.0;
  gl_FragColor = vec4(mix(alike.rgb / alike.a, any.rgb / any.a, smoothstep(0.0, 0.0016, front)), max(own, front));
}`;

/** Down and up again through smaller and smaller pictures: light that is scattered inside the lens. */
const LESS = `${COMMON}
uniform sampler2D map;
void main() {
  vec2 o = px;
  gl_FragColor = vec4((textureLod(map, at, 0.0).rgb * 4.0 + textureLod(map, at + o, 0.0).rgb + textureLod(map, at - o, 0.0).rgb + textureLod(map, at + vec2(o.x, -o.y), 0.0).rgb + textureLod(map, at - vec2(o.x, -o.y), 0.0).rgb) / 8.0, 1.0);
}`;
const MORE = `${COMMON}
uniform sampler2D map;
uniform sampler2D same;
uniform float reach;
void main() {
  vec2 o = px;
  vec3 s = textureLod(map, at + vec2(-o.x * 2.0, 0.0), 0.0).rgb + textureLod(map, at + vec2(o.x * 2.0, 0.0), 0.0).rgb + textureLod(map, at + vec2(0.0, o.y * 2.0), 0.0).rgb + textureLod(map, at - vec2(0.0, o.y * 2.0), 0.0).rgb;
  s += 2.0 * (textureLod(map, at + o, 0.0).rgb + textureLod(map, at - o, 0.0).rgb + textureLod(map, at + vec2(o.x, -o.y), 0.0).rgb + textureLod(map, at - vec2(o.x, -o.y), 0.0).rgb);
  gl_FragColor = vec4(mix(textureLod(same, at, 0.0).rgb, s / 12.0, reach), 1.0);
}`;

/** Whatever stands before the light cuts into it, all the way to the viewer. */
const SHAFTS = `${COMMON}
uniform sampler2D map;
uniform vec3 shafts;
void main() {
  vec2 to = shafts.yz - at;
  float j = hash(gl_FragCoord.xy);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 26; i++) {
    float k = (float(i) + j) / 26.0;
    vec3 s = textureLod(map, at + to * k * 0.94, 0.0).rgb;
    sum += s * smoothstep(0.7, 2.2, light(s)) * (0.3 + 0.7 * k);
  }
  gl_FragColor = vec4(min(sum / 26.0, 6.0) * (1.0 - 0.7 * smoothstep(0.1, 1.1, length(to * vec2(wide, 1.0)))), 1.0);
}`;

/** How film takes light: gently in the dark, and never quite burnt out. After Stephen Hill's fit of the ACES curve. */
const FILM = `vec3 film(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  c = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c;
  return clamp(c, 0.0, 1.0);
}
vec3 coded(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }`;

const PRINT = `${COMMON}
${GRAIN}
${DEPTH}
${CIRCLE}
${FILM}
uniform sampler2D map;
uniform sampler2D soft;
uniform sampler2D nooks;
uniform sampler2D spill;
uniform sampler2D rays;
uniform float exposure;
uniform float glow;
uniform float mute;
uniform float split;
uniform float seed;
uniform float shine;
uniform float nook;
uniform vec2 smear;
uniform vec3 shafts;
uniform vec3 dusk;
uniform vec4 slash;
uniform vec2 parts;
uniform vec2 veil;
uniform mat4 was;
uniform float moved;
uniform float kept;
uniform vec4 views[6];
uniform float several;

vec3 sharp(vec2 p) {
  vec4 s = textureLod(soft, p, 0.0);
  float z = far(p);
  float off = circle(z);
  // The last dot before the edge of something in focus keeps its share of it, or the edge would have steps.
  vec2 q = p;
  if (off > 0.0009) for (int i = 0; i < 4; i++) {
    vec2 to = p + (vec2(float(i & 1), float(i >> 1)) - 0.5) * 2.0 * px;
    float o = abs(circle(far(to)));
    if (o < off) off = o, q = to;
  }
  // What is hardly out of focus and in front stays as it is: blurred by less than a dot, it would only get a ragged edge.
  float k = smoothstep(0.0009, 0.0026, off < 0.0 ? max(-off - 0.0016, s.a * smoothstep(0.0022, 0.0046, -off)) : max(off, s.a));
  vec3 c = textureLod(map, p, 0.0).rgb;
  // Where something dark stands before the sky, a tenth of a dot of sky is already as bright as all of it: a stair. There, and only there, what is around counts too, by how bright it looks and not by how bright it is.
  vec3 e = textureLod(map, p + vec2(px.x, 0.0), 0.0).rgb, w = textureLod(map, p - vec2(px.x, 0.0), 0.0).rgb, n1 = textureLod(map, p + vec2(0.0, px.y), 0.0).rgb, s1 = textureLod(map, p - vec2(0.0, px.y), 0.0).rgb;
  vec4 l4 = vec4(light(e), light(w), light(n1), light(s1));
  float most = max(max(l4.x, l4.y), max(l4.z, l4.w)), least = min(min(l4.x, l4.y), min(l4.z, l4.w));
  float stair = smoothstep(3.0, 7.0, (most + 0.02) / (least + 0.02)) * smoothstep(0.4, 1.0, most);
  float behind = 0.0, before = 0.0;
  if (stair > 0.0) {
    vec4 z4 = vec4(far(p + vec2(px.x, 0.0)), far(p - vec2(px.x, 0.0)), far(p + vec2(0.0, px.y)), far(p - vec2(0.0, px.y)));
    for (int i = 0; i < 4; i++) {
      if (l4[i] == most) behind = z4[i];
      if (l4[i] == least) before = z4[i];
    }
  }
  // A spark in front of something dark is no edge.
  if (behind > before * 1.05) {
    float m = 1.0 / (1.0 + light(c));
    vec4 g = 0.5 / (1.0 + l4);
    c = mix(c, (c * m + e * g.x + w * g.y + n1 * g.z + s1 * g.w) / (m + g.x + g.y + g.z + g.w), stair);
  }
  if (q != p) {
    // Its share, and nothing of what lies behind that isn't blurred yet.
    vec3 f = textureLod(map, q, 0.0).rgb;
    c = clamp(c, min(s.rgb, f), max(s.rgb, f));
  }
  if (nook > 0.0) {
    // They lie half a dot off, and are half as large.
    float n = textureLod(nooks, p + px, 0.0).r;
    // Light has no corners.
    c *= mix(1.0, n, nook * (1.0 - smoothstep(0.6, 2.0, light(c))));
  }
  return mix(c, s.rgb, k);
}

void main() {
  float turn = hash(gl_FragCoord.xy);
  // Cut in two, the picture slides apart along the cut. A little closer, so that nothing is missing at its sides.
  vec2 along = vec2(cos(slash.z), sin(slash.z));
  vec2 off = (at - slash.xy) * vec2(wide, 1.0);
  float side = off.y * along.x - off.x * along.y;
  vec2 here = at;
  if (parts.y > 0.0) here = 0.5 + (at - 0.5) * (1.0 - parts.y * 1.1) - along * vec2(1.0 / wide, 1.0) * parts.y * 0.5 * sign(side);
  // Where this was one picture ago. What is in focus is what the camera follows, so that stays sharp.
  vec2 way = smear * vec2(1.0 / wide, 1.0);
  if (moved > 0.0) {
    float z = far(here);
    vec4 before = was * vec4(here * 2.0 - 1.0, textureLod(depth, here, 0.0).r * 2.0 - 1.0, 1.0);
    vec2 v = (here - (before.xy / before.w * 0.5 + 0.5)) * moved * smoothstep(0.3, 1.0, abs(z - focus.x) / (focus.x * kept));
    way += v * min(1.0, 0.035 / max(length(v), 1e-5));
  }
  vec3 c;
  if (length(way / px) > 1.2) {
    c = vec3(0.0);
    for (int i = 0; i < 9; i++) c += sharp(clamp(here + way * ((float(i) + turn) / 9.0 - 0.5), 0.001, 0.999));
    c /= 9.0;
  } else c = sharp(here);
  if (split > 0.0004) {
    // The colours come apart towards the edges when something hits.
    vec2 d = (at - 0.5) * split;
    c.r = sharp(here - d).r;
    c.b = sharp(here + d).b;
  }
  // The shadow of the moon, first on one side and then on the other.
  float gone = mix(dusk.x, dusk.y, smoothstep(0.16, -0.16, at.x + (at.y - 0.5) * 0.35 - dusk.z));
  c *= mix(vec3(1.0), vec3(0.1, 0.12, 0.2), gone);
  c = mix(c, textureLod(spill, here, 0.0).rgb * mix(vec3(1.0), vec3(0.1, 0.12, 0.2), gone), glow);
  if (shafts.x > 0.0) {
    // Over four by four of their points, where the pattern they are picked in evens out.
    vec2 o = 1.0 / vec2(textureSize(rays, 0));
    vec3 beam = textureLod(rays, here + o, 0.0).rgb + textureLod(rays, here - o, 0.0).rgb + textureLod(rays, here + vec2(o.x, -o.y), 0.0).rgb + textureLod(rays, here + vec2(-o.x, o.y), 0.0).rgb;
    c += beam * 0.25 * shafts.x * vec3(1.0, 0.86, 0.68);
  }
  if (slash.w > 0.0) {
    // A crack that light breaks out of. It runs from one side to the other, thin at its tip, and nowhere quite as wide as next to it.
    float s = dot(off, along);
    float reach = abs(s);
    float head = mix(-1.3, 1.5, parts.x) - s;
    float rough = 1.0 + 0.3 * (1.0 - smoothstep(0.006, 0.02, slash.w)) * sin(s * 23.0 + seed * 3.0) * sin(s * 57.0 - seed * 2.0);
    float w = slash.w * (1.0 - 0.75 * smoothstep(0.0, 1.5, reach)) * smoothstep(0.0, 0.5, head);
    float d = abs(side) / max(w, 1e-5);
    c += vec3(1.0, 0.93, 0.82) * (9.0 * smoothstep(1.3, 0.5, d / rough) + 0.7 / (1.0 + d * d * 0.12)) * (1.0 - 0.6 * smoothstep(0.2, 1.3, reach)) * smoothstep(0.0, 0.05, head);
  }
  vec2 v = (at - 0.5) * vec2(mix(1.0, wide, 0.35), 1.0);
  c *= exposure * shine / pow(1.0 + dot(v, v) * 0.55, 2.0);
  c = mix(c, vec3(light(c)), mute);
  c = coded(film(c));
  // Cool in the dark, warm in the light, as prints of films are.
  float l = light(c);
  c += (vec3(-0.012, 0.0, 0.02) * (1.0 - smoothstep(0.0, 0.45, l)) + vec3(0.014, 0.004, -0.014) * smoothstep(0.45, 1.0, l)) * l * 1.6;
  // Two specks, so that most of them are faint.
  vec2 dot1 = gl_FragCoord.xy + seed * vec2(37.0, 17.0);
  c += (speck(dot1) + speck(dot1 + 91.7) - 1.0) * 0.026 * (0.35 + l) * (1.0 - 0.7 * l);
  if (several > 0.0) {
    // Black between pictures that stand side by side.
    float in1 = 0.0;
    for (int i = 0; i < 6; i++) in1 = max(in1, step(views[i].x, at.x) * step(at.x, views[i].y) * step(views[i].z, at.y) * step(at.y, views[i].w));
    c *= in1;
  }
  c = mix(c, vec3(1.0, 0.985, 0.955), veil.x);
  gl_FragColor = vec4(c * (1.0 - veil.y), 1.0);
}`;

/** The same light on photographic paper. */
const PAPER = `${COMMON}
${FILM}
uniform sampler2D map;
uniform float exposure;
void main() {
  vec2 v = at - 0.5;
  gl_FragColor = vec4(coded(film(textureLod(map, at, 0.0).rgb * exposure * (1.0 - dot(v, v) * 0.7))), 1.0);
}`;

/** How the picture is taken right now. */
export interface Look {
  /** How long the light gets to work on the film. */
  exposure: number;
  /** How much of the light spills over. */
  glow: number;
  /** Less colour. */
  mute: number;
  /** What is in focus, in metres, and how wide a point grows that is infinitely far away, as a share of the picture's height. */
  focus: [far: number, wide: number];
  /** For how much of the time between two pictures the shutter is open, and how far around what is in focus things move along with the camera, as a share of how far away that is. */
  shutter: number;
  kept: number;
  /** How dark corners are. */
  nooks: number;
  /** A cut of light across the picture: through where, at what angle, and half as wide as what share of its height. */
  slash: [number, number, number, number];
  /** How much of its way across that cut has gone, from 0 to 1, and how far the two parts of the picture have slid along it, as a share of its height. */
  parts: [number, number];
  white: number;
  black: number;
  /** Dragged out, as when the camera swings round: how far across and up, as shares of its height. */
  smear: [number, number];
  /** The colours come apart. */
  split: number;
  /** Rays from something bright: how strong, and where that is. */
  shafts: [number, number, number];
  /** How much of the daylight is gone to the right of a line and to the left of it, and where the line is. */
  dusk: [number, number, number];
}
export const plain = (): Look => ({ exposure: 1, glow: 0.07, mute: 0, focus: [8, 0.006], shutter: 0.5, kept: 0.3, nooks: 1, slash: [0.5, 0.5, 0, 0], parts: [1, 0], white: 0, black: 0, smear: [0, 0], split: 0, shafts: [0, 0.5, 0.5], dusk: [0, 0, 2] });

/** One of several pictures side by side: whose eyes it is seen through, and where its corners are, from 0 to 1 and from the bottom left. */
export interface View {
  lens: THREE.PerspectiveCamera;
  left: number;
  right: number;
  low: number;
  high: number;
}

type Pass = THREE.ShaderMaterial;
const VIEWS = 6;

/** Takes the picture, and makes a print of it. */
export class Darkroom {
  /** Everything the lens lets in, and how far away it is. */
  private shot: THREE.WebGLRenderTarget;
  private readonly nook = this.sheet(THREE.RedFormat, THREE.UnsignedByteType);
  private readonly shade = this.sheet(THREE.RedFormat, THREE.UnsignedByteType);
  private readonly half = this.sheet();
  private readonly discs = this.sheet();
  private readonly soft = this.sheet();
  private readonly ray = this.sheet();
  private readonly less = Array.from({ length: 6 }, () => this.sheet());
  private readonly more = Array.from({ length: 5 }, () => this.sheet());
  private readonly all: Record<'nooks' | 'calm' | 'halve' | 'discs' | 'even' | 'less' | 'more' | 'shafts' | 'print' | 'paper', Pass>;
  private readonly pane: THREE.Mesh<THREE.BufferGeometry, Pass>;
  private readonly scene = new THREE.Scene();
  private readonly lens = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  private readonly array = new THREE.ArrayCamera();
  private readonly size = new THREE.Vector2();
  private readonly was = new THREE.Matrix4();
  private readonly now = new THREE.Matrix4();
  /** Whether there is a picture before this one to compare it with. */
  private fresh = true;
  look = plain();
  /** Another grain for every picture. */
  seed = 0;
  /** How many of the screen's dots are worked out, along each side. Less than 1 for a computer that can't keep up. */
  scale = 1;

  constructor() {
    this.shot = this.plate();
    const u = (more: Record<string, unknown>) => Object.fromEntries(Object.entries({ px: new THREE.Vector2(), wide: 1, ...more }).map(([k, value]) => [k, { value }]));
    const range = { depth: null, range: new THREE.Vector2(0.1, 400) };
    const make = (uniforms: Record<string, THREE.IUniform>, fragmentShader: string) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
    this.all = {
      nooks: make(u({ ...range, slope: new THREE.Vector2() }), NOOKS),
      calm: make(u({ map: this.nook.texture }), CALM),
      halve: make(u({ ...range, map: null, focus: new THREE.Vector2() }), HALVE),
      discs: make(u({ map: null }), DISCS),
      even: make(u({ map: null }), EVEN),
      less: make(u({ map: null }), LESS),
      more: make(u({ map: null, same: null, reach: 0.6 }), MORE),
      shafts: make(u({ map: null, shafts: new THREE.Vector3() }), SHAFTS),
      print: make(u({
        ...range, map: null, soft: null, nooks: null, spill: null, rays: null, focus: new THREE.Vector2(), exposure: 1, glow: 0, mute: 0, split: 0, seed: 0, shine: 1, nook: 1, smear: new THREE.Vector2(), shafts: new THREE.Vector3(),
        dusk: new THREE.Vector3(), slash: new THREE.Vector4(), parts: new THREE.Vector2(1, 0), veil: new THREE.Vector2(), was: new THREE.Matrix4(), moved: 0, kept: 1, several: 0, views: Array.from({ length: VIEWS }, () => new THREE.Vector4()),
      }), PRINT),
      paper: make(u({ map: null, exposure: 1 }), PAPER),
    };
    const shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.pane = new THREE.Mesh(shape, this.all.print);
    this.pane.frustumCulled = false;
    this.scene.add(this.pane);
  }

  private sheet(format: THREE.PixelFormat = THREE.RGBAFormat, type: THREE.TextureDataType = THREE.HalfFloatType) {
    return new THREE.WebGLRenderTarget(1, 1, { format, type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  }

  /** Something to take a picture on: smooth edges, light without limit, and how far away everything is. */
  plate(w = 1, h = 1) {
    return new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(w, h), minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  }

  /** Paper for `develop`. */
  paper(w: number, h: number) {
    return new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 });
  }

  /** The next picture has nothing to do with the last one. */
  cut() {
    this.fresh = true;
  }

  /** As many dots as there are on the screen. */
  private fit(r: THREE.WebGLRenderer) {
    r.getDrawingBufferSize(this.size).multiplyScalar(this.scale).round();
    const { x, y } = this.size;
    if (this.shot.width === x && this.shot.height === y) return;
    this.shot.setSize(x, y);
    const part = (t: THREE.WebGLRenderTarget, by: number) => t.setSize(Math.max(1, Math.round(x / by)), Math.max(1, Math.round(y / by)));
    for (const t of [this.nook, this.shade, this.half, this.discs, this.soft]) part(t, 2);
    part(this.ray, 4);
    this.less.forEach((t, i) => part(t, 4 << i));
    this.more.forEach((t, i) => part(t, 4 << i));
    this.fresh = true;
  }

  private run(r: THREE.WebGLRenderer, pass: Pass, into: THREE.WebGLRenderTarget | null, of: { width: number; height: number }) {
    pass.uniforms.px.value.set(1 / of.width, 1 / of.height);
    pass.uniforms.wide.value = this.size.x / this.size.y;
    this.pane.material = pass;
    r.setRenderTarget(into);
    r.render(this.scene, this.lens);
  }

  /** Take the picture and show it. With `views`, several pictures side by side instead. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, views: readonly View[] | null = null) {
    this.fit(r);
    const { all, look, shot, size, less, more } = this;
    r.setRenderTarget(shot);
    if (views) {
      this.array.cameras = views.map((v) => {
        const [x0, x1, y0, y1] = [Math.round(v.left * size.x), Math.round(v.right * size.x), Math.round(v.low * size.y), Math.round(v.high * size.y)];
        (v.lens as THREE.PerspectiveCamera & { viewport: THREE.Vector4 }).viewport = new THREE.Vector4(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
        return v.lens;
      });
      r.render(scene, this.array);
    } else r.render(scene, camera);
    r.autoClear = false;

    const [near, far] = [camera.near, camera.far];
    const depth = shot.depthTexture;
    const tall = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    for (const p of [all.nooks, all.halve, all.print]) {
      p.uniforms.depth.value = depth;
      p.uniforms.range.value.set(near, far);
    }
    const nooks = views ? 0 : look.nooks;
    if (nooks) {
      all.nooks.uniforms.slope.value.set(tall * camera.aspect, tall);
      this.run(r, all.nooks, this.nook, this.nook);
      this.run(r, all.calm, this.shade, this.nook);
    }
    for (const p of [all.halve, all.print]) p.uniforms.focus.value.fromArray(look.focus);
    all.halve.uniforms.map.value = shot.texture;
    this.run(r, all.halve, this.half, shot);
    all.discs.uniforms.map.value = this.half.texture;
    this.run(r, all.discs, this.discs, this.half);
    all.even.uniforms.map.value = this.discs.texture;
    this.run(r, all.even, this.soft, this.half);
    // Down to a few dots, and back up.
    let from = this.half;
    for (const t of less) {
      all.less.uniforms.map.value = from.texture;
      this.run(r, all.less, t, from);
      from = t;
    }
    for (let i = more.length - 1; i >= 0; i--) {
      all.more.uniforms.map.value = from.texture;
      all.more.uniforms.same.value = less[i].texture;
      this.run(r, all.more, more[i], from);
      from = more[i];
    }
    if (look.shafts[0] > 0) {
      all.shafts.uniforms.map.value = less[0].texture;
      all.shafts.uniforms.shafts.value.fromArray(look.shafts);
      this.run(r, all.shafts, this.ray, this.ray);
    }

    const u = all.print.uniforms;
    u.map.value = shot.texture;
    u.soft.value = this.soft.texture;
    u.nooks.value = this.shade.texture;
    u.spill.value = more[0].texture;
    u.rays.value = this.ray.texture;
    for (const k of ['exposure', 'glow', 'mute', 'split', 'kept'] as const) u[k].value = look[k];
    u.seed.value = this.seed;
    u.nook.value = nooks;
    for (const k of ['smear', 'shafts', 'dusk', 'slash', 'parts'] as const) u[k].value.fromArray(look[k]);
    u.veil.value.set(look.white, look.black);
    this.now.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // From where something is on the screen now to where it was one picture ago.
    u.was.value.copy(this.now).invert().premultiply(this.was);
    u.moved.value = this.fresh || views ? 0 : look.shutter;
    this.was.copy(this.now);
    this.fresh = false;
    u.several.value = views ? 1 : 0;
    for (let i = 0; i < VIEWS; i++) {
      const v = views?.[i];
      u.views.value[i].set(v?.left ?? 2, v?.right ?? 2, v?.low ?? 2, v?.high ?? 2);
    }
    this.run(r, all.print, null, shot);
    r.autoClear = true;
  }

  /** What another lens sees, with all its light. */
  take(r: THREE.WebGLRenderer, scene: THREE.Scene, lens: THREE.PerspectiveCamera, into: THREE.WebGLRenderTarget) {
    r.setRenderTarget(into);
    r.render(scene, lens);
    r.setRenderTarget(null);
  }

  /** Make a print of that. */
  develop(r: THREE.WebGLRenderer, from: THREE.WebGLRenderTarget, onto: THREE.WebGLRenderTarget, exposure: number) {
    const { paper } = this.all;
    paper.uniforms.map.value = from.texture;
    paper.uniforms.exposure.value = exposure;
    this.run(r, paper, onto, from);
    r.setRenderTarget(null);
  }

  /** Compile everything there is, away from the main thread. The scene looks different to Three when it is drawn onto a plate. */
  prepare(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    const group = new THREE.Scene();
    for (const m of Object.values(this.all)) if (m !== this.all.print) group.add(new THREE.Mesh(this.pane.geometry, m));
    this.pane.material = this.all.print;
    const last = r.compileAsync(this.scene, this.lens);
    r.setRenderTarget(this.shot);
    const jobs = [last, r.compileAsync(scene, camera), r.compileAsync(group, this.lens)];
    r.setRenderTarget(null);
    return Promise.all(jobs);
  }

  dispose() {
    this.shot.depthTexture?.dispose();
    for (const t of [this.shot, this.nook, this.shade, this.half, this.discs, this.soft, this.ray, ...this.less, ...this.more]) t.dispose();
    for (const m of Object.values(this.all)) m.dispose();
    this.pane.geometry.dispose();
  }
}
