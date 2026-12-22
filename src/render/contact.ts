import * as THREE from 'three';
import type { ModelBatch } from './batch';
import { Swarm } from './swarm';

const spot = () => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, 64, 64);
  const r = g.createRadialGradient(32, 32, 4, 32, 32, 32);
  for (const [at, grey] of [[0, 255], [0.3, 205], [0.55, 105], [0.78, 34], [1, 0]]) r.addColorStop(at, `rgb(${grey},${grey},${grey})`);
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
};

/**
 * The soft dark patch where a camera meets the table. The light's own shadow falls to one side, and
 * without this the cameras seem to hover. It takes light away rather than painting grey, so the paper keeps its colour.
 */
export class Contact {
  private readonly swarm = new Swarm(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: spot(), transparent: true, depthWrite: false, toneMapped: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor,
    // Leave the canvas itself solid.
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  }), 96);
  private readonly m = new THREE.Matrix4();
  private readonly turn = new THREE.Matrix4();
  private readonly tone = new THREE.Color();
  readonly mesh = this.swarm.mesh;

  constructor() {
    // Under the rings and marks, over the hexagons.
    this.mesh.renderOrder = -1;
  }

  /** One under everything with legs. */
  lay(batch: ModelBatch) {
    this.swarm.begin();
    for (const f of batch.standing()) {
      const { matrixWorld: at, scale, rotation } = f.root;
      const e = at.elements;
      const floor = f.root.parent ? f.root.parent.position.y : 0;
      // Mid-leap, the ground is wherever it was.
      const ground = floor < 0.35 ? floor : 0;
      const high = e[13] - ground;
      const near = Math.max(0, 1 - high / 1.3) * Math.min(1, scale.y * 1.4);
      if (near < 0.03) continue;
      const wide = (1.3 + high * 0.5) * scale.x;
      this.m.makeScale(wide, 1, wide * 0.72).premultiply(this.turn.makeRotationY(rotation.y)).setPosition(e[12], ground + 0.014, e[14]);
      this.swarm.add(this.m, this.tone.setScalar(0.36 * near * near));
    }
    this.swarm.end();
  }
}
