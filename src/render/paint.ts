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
      values.set([m.roughness, m.metalness], (w * 2 + i) * 4);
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

  /** The same paint for what is too far away for any haze: a painted sky. */
  clear() {
    return this.make({ fog: false });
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
