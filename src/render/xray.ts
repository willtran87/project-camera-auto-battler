import * as THREE from 'three';
import { ModelBatch } from './batch';
import type { Figure } from './batch';
import type { Paint } from './paint';
import type { UnitView } from './unitView';

/** More than this and the stripes stop telling you anything. */
const MOST = 8;

const VERTEX = `#include <common>
#include <batching_pars_vertex>
void main() {
  #include <batching_vertex>
  #include <begin_vertex>
  #include <project_vertex>
}`;

/** Zebra stripes, the way a camera marks what is too bright to see. */
const FRAGMENT = `uniform vec3 tone;
uniform float grain;
void main() {
  if (mod(gl_FragCoord.x + gl_FragCoord.y, 9.0 * grain) > 3.0 * grain) discard;
  gl_FragColor = vec4(tone, 1.0);
  #include <colorspace_fragment>
}`;

export interface Seen {
  view: UnitView;
  color: string;
}

/**
 * Shows the hidden part of a camera through whatever stands in front of it. The visible part is
 * marked in the stencil buffer first, so a camera is never striped by its own far side.
 */
export class XRay {
  private readonly tone = { value: new THREE.Color() };
  private readonly grain = { value: 1 };
  private readonly mark = this.material({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  private readonly stripes = this.material({ depthFunc: THREE.GreaterDepth, stencilFunc: THREE.NotEqualStencilFunc });
  /** Keeps the shader compiled. */
  readonly sample: ModelBatch;

  constructor(private readonly batch: ModelBatch, paint: Paint) {
    this.sample = new ModelBatch(paint, { paint: { verts: 0, indices: 0 } }, false, 1, this.stripes, true);
  }

  private material(how: THREE.ShaderMaterialParameters) {
    return new THREE.ShaderMaterial({
      uniforms: { tone: this.tone, grain: this.grain }, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide, depthWrite: false, toneMapped: false,
      stencilWrite: true, stencilZPass: THREE.ReplaceStencilOp, ...how,
    });
  }

  /** Draw over the finished picture. */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.Camera, list: readonly Seen[]) {
    if (!list.length) return;
    this.grain.value = Math.max(1, renderer.getPixelRatio()) * Math.max(1, innerHeight / 900);
    const back = this.batch.hush();
    renderer.autoClear = false;
    const pass = (figure: Figure, material: THREE.ShaderMaterial, ref: number) => {
      material.stencilRef = ref;
      this.batch.dress(material);
      figure.reveal(true);
      renderer.render(this.batch.group, camera);
      figure.reveal(false);
    };
    list.forEach(({ view, color }, i) => {
      this.tone.value.set(color);
      pass(view.figure, this.mark, i + 1);
      pass(view.figure, this.stripes, i + 1);
    });
    renderer.autoClear = true;
    this.batch.dress(null);
    back();
  }
}

const eye = new THREE.Vector3();
const way = new THREE.Vector3();
const point = new THREE.Vector3();
const other = new THREE.Vector3();

/** Which cameras have something standing between them and the viewer. A rough check: the picture itself decides what gets striped. */
export function blocked(all: readonly Seen[], camera: THREE.Camera): Seen[] {
  eye.setFromMatrixPosition(camera.matrixWorld);
  const out: Seen[] = [];
  for (const s of all) {
    if (s.view.gone) continue;
    const { size, height } = s.view;
    const hidden = [0.12, 0.4, 0.7, 0.95].filter((up) => {
      s.view.centre(point);
      point.y += (height * up - 0.65) * size;
      way.copy(point).sub(eye);
      const far = way.length();
      way.divideScalar(far);
      return all.some((o) => {
        if (o === s || o.view.gone) return false;
        o.view.centre(other).sub(eye);
        const along = other.dot(way);
        return along < far - 0.3 && other.addScaledVector(way, -along).length() < 0.72 * o.view.size;
      });
    });
    if (hidden.length > 1 && out.push(s) >= MOST) break;
  }
  return out;
}
