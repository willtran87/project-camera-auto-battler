import * as THREE from 'three';
import data from './models.json';

/**
 * One material for every painted, metal, glass and glowing surface. Colour, glow, roughness and
 * metalness come from a small table of 32-bit floats, one column per Blender material, so parts
 * with different looks can share a draw call and still get exactly the values they were given.
 */

export interface PaintEntry {
  name: string;
  color: number[];
  emissive: number[];
  roughness: number;
  metalness: number;
  leather: boolean;
}

export const PALETTE: readonly PaintEntry[] = data.palette;

/** What the standard shader reads, and what it reads instead. The tests check that each still exists. */
export const VERTEX_SWAPS: [string, string][] = [
  ['#include <common>', `#include <common>
attribute float paint;
uniform highp sampler2D palette;
varying vec3 vBase;
varying vec3 vGlow;
varying vec2 vSurface;`],
  ['#include <begin_vertex>', `#include <begin_vertex>
int entry = int(paint * 255.0 + 0.5);
vBase = texelFetch(palette, ivec2(entry, 0), 0).rgb;
vGlow = texelFetch(palette, ivec2(entry, 1), 0).rgb;
vSurface = texelFetch(palette, ivec2(entry, 2), 0).rg;`],
];
export const FRAGMENT_SWAPS: [string, string][] = [
  ['#include <common>', '#include <common>\nvarying vec3 vBase;\nvarying vec3 vGlow;\nvarying vec2 vSurface;'],
  ['vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( vBase, opacity );'],
  ['vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = vGlow;'],
  // A finish tints pale panels and dyes dark ones, but leaves glass, rubber and lettering alone.
  // The gold one is metal too. White, which is what everything without a finish has, comes out as exactly the
  // authored colour.
  ['#include <color_fragment>', `float gilt = 0.0;
#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
vec3 dye = vColor.rgb;
float depth = 1.0 - min(dye.r, min(dye.g, dye.b));
if (depth > 0.0) {
  float firm = 1.0 - smoothstep(0.7, 0.8, vSurface.x);
  float lettering = firm * step(0.985, min(vBase.r, min(vBase.g, vBase.b)));
  float solid = smoothstep(0.2, 0.35, vSurface.x) * (1.0 - lettering);
  float panel = solid * firm;
  float dark = 1.0 - smoothstep(0.02, 0.2, max(vBase.r, max(vBase.g, vBase.b)));
  gilt = panel * smoothstep(0.9, 0.93, depth);
  diffuseColor.rgb = mix(vBase, vBase * dye, solid) + dye * depth * (0.5 + 0.4 * gilt) * dark * panel;
}
#endif`],
  ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vSurface.x, 0.3, gilt);'],
  ['#include <metalnessmap_fragment>', 'float metalnessFactor = max(vSurface.y, gilt * 0.75);'],
];

/** What use has done to a surface, for pictures taken from close by: smudges, scratches, the grain of wood, and dust on top. These go over the ones above. */
export const WORN_VERTEX: [string, string][] = [
  ['varying vec2 vSurface;', 'varying vec2 vSurface;\nvarying vec3 vSpot;\nvarying vec3 vSide;\nvarying float vGrain;'],
  ['vSurface = texelFetch(palette, ivec2(entry, 2), 0).rg;', 'vec4 surface = texelFetch(palette, ivec2(entry, 2), 0);\nvSurface = surface.rg;\nvGrain = surface.b;\nvSpot = position;\nvSide = normal;'],
];
export const WORN_FRAGMENT: [string, string][] = [
  ['varying vec2 vSurface;', 'varying vec2 vSurface;\nvarying vec3 vSpot;\nvarying vec3 vSide;\nvarying float vGrain;\nuniform sampler2D wear;'],
  ['float roughnessFactor = mix(vSurface.x, 0.3, gilt);', `float roughnessFactor = mix(vSurface.x, 0.3, gilt);
{
  // Laid on from three sides, so that it needs no layout of its own.
  vec3 side = pow(abs(normalize(vSide)), vec3(5.0));
  side /= side.x + side.y + side.z;
  vec3 worn = texture2D(wear, vSpot.zy * 0.83).rgb * side.x + texture2D(wear, vSpot.xz * 0.83 + 0.31).rgb * side.y + texture2D(wear, vSpot.xy * 0.83 + 0.67).rgb * side.z;
  float painted = step(1.5, vGrain);
  totalEmissiveRadiance *= 1.0 - painted;
  float glass = max(painted, 1.0 - smoothstep(0.08, 0.2, vSurface.x));
  float lamp = step(0.02, max(vGlow.r, max(vGlow.g, vGlow.b)));
  float firm = (1.0 - glass) * (1.0 - lamp);
  diffuseColor.rgb *= mix(1.0, mix(0.42, 1.45, worn.b), step(0.5, vGrain));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012), painted);
  roughnessFactor = mix(roughnessFactor, 0.05, painted);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), worn.g * 0.13 * firm * (1.0 - vSurface.y));
  roughnessFactor = clamp(roughnessFactor + (worn.r - 0.5) * 0.42 * firm * roughnessFactor + worn.g * 0.12 * firm + worn.r * worn.r * 0.05 * glass, 0.02, 1.0);
  // Dust lies on what faces up, and in what faces nobody.
  float dust = clamp((0.08 + 0.5 * smoothstep(0.15, 0.95, normalize(vSide).y)) * smoothstep(0.2, 1.0, worn.r), 0.0, 1.0) * 0.55 * firm;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.155, 0.118), dust);
  roughnessFactor = mix(roughnessFactor, 0.95, dust);
}`],
];

export const swap = (source: string, swaps: [string, string][]) => swaps.reduce((s, [a, b]) => s.replace(a, b), source);

export class Paint {
  readonly table: THREE.DataTexture;
  readonly paint: THREE.MeshStandardMaterial;
  readonly leather: THREE.MeshStandardMaterial;
  /** The pebbled normal map. Its picture arrives later; until then nothing leather is on show. */
  private readonly grain = new THREE.Texture();
  private readonly paperAt = PALETTE.findIndex((m) => m.name === 'paper') * 4;

  constructor() {
    const w = PALETTE.length;
    const values = new Float32Array(w * 3 * 4);
    PALETTE.forEach((m, i) => {
      values.set(m.color, i * 4);
      values.set(m.emissive, (w + i) * 4);
      // The third is for pictures from close by: 1 is wood, and 2 what is dark glass there: painted highlights, and screens, which are off.
      values.set([m.roughness, m.metalness, /^wood/.test(m.name) ? 1 : m.name === 'glint' || /^(lcd_|screen|signal_green$)/.test(m.name) ? 2 : 0], (w * 2 + i) * 4);
    });
    this.table = new THREE.DataTexture(values, w, 3, THREE.RGBAFormat, THREE.FloatType);
    this.table.needsUpdate = true;

    this.grain.wrapS = this.grain.wrapT = THREE.RepeatWrapping;
    this.grain.flipY = false;
    this.paint = this.make({});
    // glTF's normal maps point the other way up from Three's, hence the minus.
    this.leather = this.make({ normalMap: this.grain, normalScale: new THREE.Vector2(0.65, -0.65) });
  }

  private make(extra: THREE.MeshStandardMaterialParameters) {
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...extra });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.palette = { value: this.table };
      shader.vertexShader = swap(shader.vertexShader, VERTEX_SWAPS);
      shader.fragmentShader = swap(shader.fragmentShader, FRAGMENT_SWAPS);
    };
    m.customProgramCacheKey = () => 'paint';
    return m;
  }

  /** The same paint and leather after years of use, for pictures from close by. `wear` is what shows of that. */
  worn(wear: THREE.Texture) {
    const old = (m: THREE.MeshStandardMaterial) => {
      const first = m.onBeforeCompile;
      m.onBeforeCompile = (shader, r) => {
        first.call(m, shader, r);
        shader.uniforms.wear = { value: wear };
        shader.vertexShader = swap(shader.vertexShader, WORN_VERTEX);
        shader.fragmentShader = swap(shader.fragmentShader, WORN_FRAGMENT);
      };
      m.customProgramCacheKey = () => 'worn';
      return m;
    };
    return { paint: old(this.make({})), leather: old(this.make({ normalMap: this.grain, normalScale: new THREE.Vector2(0.8, -0.8) })) };
  }

  setGrain(image: ImageBitmap) {
    this.grain.image = image;
    this.grain.needsUpdate = true;
  }

  /** Roll out paper of another colour. */
  setPaper(c: THREE.Color) {
    const v = this.table.image.data as Float32Array;
    const [r, g, b] = [c.r, c.g, c.b].map(Math.fround);
    if (v[this.paperAt] === r && v[this.paperAt + 1] === g && v[this.paperAt + 2] === b) return;
    v.set([r, g, b], this.paperAt);
    this.table.needsUpdate = true;
  }

  dispose() {
    this.table.dispose();
    this.grain.dispose();
    this.paint.dispose();
    this.leather.dispose();
  }
}
