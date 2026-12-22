import * as THREE from 'three';

/**
 * Many copies of one flat shape in a single draw call, laid out afresh every frame: rings under
 * cameras, cracks over lenses. Call begin(), add() for each, then end().
 */
export class Swarm {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private readonly m = new THREE.Matrix4();
  private readonly c = new THREE.Color();

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly most: number) {
    const mesh = (this.mesh = new THREE.InstancedMesh(geometry, material, most));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    // Three compiles a different shader once colours are used, so use them from the start.
    mesh.setColorAt(0, this.c.set('#fff'));
  }

  begin() {
    this.n = 0;
  }

  /** A colour given as numbers is used as it is. */
  add(matrix: THREE.Matrix4, color: THREE.ColorRepresentation = '#fff') {
    if (this.n >= this.most) return;
    this.mesh.setMatrixAt(this.n, matrix);
    this.mesh.setColorAt(this.n++, this.c.set(color));
  }

  /** A flat shape lying on the table. */
  lay(at: THREE.Vector3, size: number, color: THREE.ColorRepresentation, height = 0.03) {
    this.add(this.m.makeScale(size, 1, size).setPosition(at.x, at.y + height, at.z), color);
  }

  end() {
    const { mesh } = this;
    if (!this.n && !mesh.count) return;
    mesh.count = this.n;
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }
}
