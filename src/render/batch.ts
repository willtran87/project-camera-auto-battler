import * as THREE from 'three';
import type { Model, ModelPart } from './modelCodec';
import type { Paint } from './paint';
import type { Shell } from './solid';

export interface Room {
  verts: number;
  indices: number;
}

interface Piece {
  mesh: THREE.BatchedMesh;
  geometry: number;
  node: string;
}

const WHITE = new THREE.Color('#ffffff');

/** Three points on top of each other: gives the buffers their layout, so shaders can compile before any model has arrived. */
const seed: Pick<ModelPart, 'position' | 'normal' | 'paint' | 'index' | 'sphere' | 'uv'> = {
  position: new Float32Array(9),
  normal: new Float32Array(9),
  paint: new Uint8Array(3),
  index: new Uint32Array(3),
  sphere: [0, 0, 0, 0],
  uv: () => new Float32Array(6),
};

/** One model standing on the table: a few moving nodes, each driving its entries in the batch. */
export class Figure {
  readonly root = new THREE.Object3D();
  readonly nodes: Record<string, THREE.Object3D> = {};
  private drives: { mesh: THREE.BatchedMesh; instance: number; node: THREE.Object3D }[] = [];
  /** Whether it is on show. */
  shown = false;

  constructor(readonly model: Model['nodes'], pieces: readonly Piece[], claim: (p: Piece) => number, private readonly gone: (f: Figure) => void = () => {}) {
    for (const [name, at] of Object.entries(model)) {
      const o = (this.nodes[name] = new THREE.Object3D());
      o.position.fromArray(at);
      this.root.add(o);
    }
    this.drives = pieces.map((p) => ({ mesh: p.mesh, instance: claim(p), node: this.nodes[p.node] }));
  }

  /** Copy the nodes' positions to the batch. `top` is the highest parent that moved. */
  sync(visible = true, top: THREE.Object3D = this.root) {
    if (visible) top.updateMatrixWorld();
    this.follow(visible);
  }

  /** The same, for something whose parent has just been updated. */
  follow(visible: boolean) {
    this.shown = visible;
    for (const d of this.drives) {
      d.mesh.setVisibleAt(d.instance, visible);
      if (visible) d.mesh.setMatrixAt(d.instance, d.node.matrixWorld);
    }
  }

  /** Show or hide it without moving it. */
  reveal(visible: boolean) {
    for (const d of this.drives) d.mesh.setVisibleAt(d.instance, visible);
  }

  /** Everything of it that is on show, hidden. Returns how to bring it back. */
  hush(): () => void {
    const on = this.drives.filter((d) => d.mesh.getVisibleAt(d.instance));
    for (const d of on) d.mesh.setVisibleAt(d.instance, false);
    return () => on.forEach((d) => d.mesh.setVisibleAt(d.instance, true));
  }

  /** Colour the whole model. White leaves every authored colour exactly as it is. */
  tint(color: THREE.Color) {
    for (const d of this.drives) d.mesh.setColorAt(d.instance, color);
  }

  show(node: string, visible: boolean) {
    for (const d of this.drives) if (d.node === this.nodes[node]) d.mesh.setVisibleAt(d.instance, visible);
  }

  dispose() {
    for (const d of this.drives) d.mesh.deleteInstance(d.instance);
    this.drives = [];
    this.gone(this);
  }
}

/**
 * Draws any number of models with one call per shader (paint and leather), in the picture and
 * again in the shadow map. Models are added as they arrive and appear as Figures.
 */
export class ModelBatch {
  readonly group = new THREE.Group();
  private readonly meshes: { paint: THREE.BatchedMesh; leather?: THREE.BatchedMesh };
  private readonly models = new Map<string, { nodes: Model['nodes']; pieces: Piece[] }>();
  private readonly figures = new Set<Figure>();
  private readonly own: { paint: THREE.Material; leather: THREE.Material };

  constructor(
    paint: Paint, room: { paint: Room; leather?: Room }, castShadow: boolean, instances: number, material: THREE.Material = paint.paint,
    /** Whether models can be tinted. */
    private readonly tints = castShadow,
  ) {
    const make = (r: Room, material: THREE.Material, textured: boolean) => {
      const m = new THREE.BatchedMesh(instances, r.verts + 3, r.indices + 3, material);
      m.castShadow = castShadow;
      m.receiveShadow = true;
      // The batch as a whole is always on screen; the instances inside it are culled one by one.
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      const blank = m.addInstance(this.put(m, seed, textured));
      // Three adds the tint table, and compiles another shader for it, when a tint is first set. Do that now.
      if (tints) m.setColorAt(blank, WHITE);
      m.deleteInstance(blank);
      this.group.add(m);
      return m;
    };
    this.own = { paint: material, leather: paint.leather };
    this.meshes = { paint: make(room.paint, material, false), leather: room.leather && make(room.leather, paint.leather, true) };
  }

  private put(mesh: THREE.BatchedMesh, p: typeof seed, textured: boolean): number {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(p.normal, 3));
    g.setAttribute('paint', new THREE.BufferAttribute(p.paint, 1, true));
    // Only a normal map needs texture coordinates, so only leather spends graphics memory on them.
    if (textured) g.setAttribute('uv', new THREE.BufferAttribute(p.uv(), 2));
    g.setIndex(new THREE.BufferAttribute(p.index, 1));
    const [x, y, z, r] = p.sphere;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, y, z), r);
    return mesh.addGeometry(g);
  }

  has(id: string) {
    return this.models.has(id);
  }

  /** Copy a model into the shared buffers. */
  define(id: string, model: Model) {
    if (this.has(id)) return;
    const pieces = model.parts.map((p): Piece => {
      const mesh = p.leather ? this.meshes.leather : this.meshes.paint;
      if (!mesh) throw new Error(`${id} has leather parts, but this batch has no room for any.`);
      return { mesh, geometry: this.put(mesh, p, p.leather), node: p.node };
    });
    this.models.set(id, { nodes: model.nodes, pieces });
  }

  /** The triangles of a model as it was built, measured from its body: for whoever has to know its shape. */
  shells(id: string): Shell[] {
    const { nodes, pieces } = this.models.get(id)!;
    return pieces.map(({ mesh, geometry, node }) => {
      const { indexStart, indexCount } = mesh.getGeometryRangeAt(geometry)!;
      const at = nodes[node].map((v, a) => v - nodes.Body[a]) as [number, number, number];
      return { position: mesh.geometry.attributes.position.array, index: mesh.geometry.index!.array, from: indexStart, to: indexStart + indexCount, at };
    });
  }

  spawn(id: string): Figure {
    const m = this.models.get(id);
    if (!m) throw new Error(`Model "${id}" has not been loaded.`);
    const f = new Figure(m.nodes, m.pieces, ({ mesh, geometry }) => {
      if (mesh.instanceCount >= mesh.maxInstanceCount) mesh.setInstanceCount(mesh.maxInstanceCount * 2);
      const i = mesh.addInstance(geometry);
      // Someone else may have left a tint behind in this place.
      if (this.tints) mesh.setColorAt(i, WHITE);
      return i;
    }, (gone) => this.figures.delete(gone));
    this.figures.add(f);
    // Out of sight until someone has given it a place.
    f.sync(false);
    return f;
  }

  /** Every camera on show: whatever has legs of its own. */
  *standing() {
    for (const f of this.figures) if (f.shown && f.nodes.LegL) yield f;
  }

  /** Hide every figure for a moment. Returns a way to bring back exactly what was on show. */
  hush(): () => void {
    const back = [...this.figures].map((f) => f.hush());
    return () => back.forEach((b) => b());
  }

  /** Draw everything with another material, or with its own again. */
  dress(material: THREE.Material | null, leather = material) {
    this.meshes.paint.material = material ?? this.own.paint;
    if (this.meshes.leather) this.meshes.leather.material = leather ?? this.own.leather;
  }

  /** Models on show, counted in batch entries. */
  get instances() {
    return this.meshes.paint.instanceCount + (this.meshes.leather?.instanceCount ?? 0);
  }

  dispose() {
    this.group.removeFromParent();
    this.meshes.paint.dispose();
    this.meshes.leather?.dispose();
    this.models.clear();
  }
}
