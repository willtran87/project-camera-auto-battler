import * as THREE from 'three';

const VERTEX = `uniform float depth;
varying vec2 at;
void main() {
  at = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, depth, 1.0);
}`;

/** Forty points spread over a disc, like the opening of a lens. Bright ones count for more, so lamps turn into round spots. */
const FRAGMENT = `uniform sampler2D map;
uniform vec2 reach;
uniform float coarse;
varying vec2 at;
void main() {
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = 0; i < 40; i++) {
    float r = sqrt((float(i) + 0.5) / 40.0);
    float a = float(i) * 2.39996323;
    vec3 c = texture2D(map, at + vec2(cos(a), sin(a)) * r * reach, coarse).rgb;
    float w = 1.0 + 14.0 * pow(min(c.r, min(c.g, c.b)), 9.0);
    sum += c * w;
    total += w;
  }
  gl_FragColor = vec4(sum / total, 1.0);
}`;

/** Where on the table each step of blur begins, and how wide it is, in pixels of a window 900 high. */
const STEPS = [[0, 1.6], [1.1, 3.2], [2.3, 5.2], [3.8, 7.6], [5.6, 10], [8, 12.5]] as const;

/**
 * A shallow depth of field for the group portraits. The place is drawn once without the cameras, small,
 * and laid blurred behind them, on panes standing further and further back. The cameras themselves are
 * drawn as always, so their edges stay as smooth as they were.
 */
export class SoftFocus {
  private map = new THREE.FramebufferTexture(1, 1);
  private whole = new THREE.FramebufferTexture(1, 1);
  private readonly shape = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  private readonly scene = new THREE.Scene();
  private readonly front = new THREE.Scene();
  private readonly panes: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[];
  private readonly pane: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly size = new THREE.Vector2();
  private readonly dir = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  /** How soft the background is, from 0 for not at all. */
  amount = 0;
  /** How far the whole picture is out of focus. */
  pull = 0;

  constructor() {
    // The furthest first. Each marks the pixels it has done, so that every pixel is blurred only once.
    this.panes = STEPS.map(() => this.make({ stencilWrite: true, stencilRef: 200, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
    [...this.panes].reverse().forEach((p, i) => {
      p.renderOrder = i;
      this.scene.add(p);
    });
    this.pane = this.make({ depthTest: false });
    this.front.add(this.pane);
  }

  private make(how: THREE.ShaderMaterialParameters) {
    const m = new THREE.Mesh(this.shape, new THREE.ShaderMaterial({
      uniforms: { map: { value: null }, depth: { value: 0 }, reach: { value: new THREE.Vector2() }, coarse: { value: 0 } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, depthWrite: false, toneMapped: false, ...how,
    }));
    m.frustumCulled = false;
    m.matrixAutoUpdate = false;
    return m;
  }

  /** What has to be compiled ahead of time. */
  get samples() {
    return this.scene;
  }

  private fit(t: THREE.FramebufferTexture, w: number, h: number) {
    if (t.image.width === w && t.image.height === h) return t;
    t.dispose();
    const next = new THREE.FramebufferTexture(w, h);
    // Smaller copies of itself fill the gaps between the forty points.
    next.generateMipmaps = true;
    next.minFilter = THREE.LinearMipmapLinearFilter;
    next.magFilter = THREE.LinearFilter;
    return next;
  }

  /** What has just been drawn, with the smaller copies of itself that Three doesn't make for this kind of texture. */
  private copy(r: THREE.WebGLRenderer, t: THREE.FramebufferTexture) {
    r.copyFramebufferToTexture(t);
    const gl = r.getContext();
    r.state.bindTexture(gl.TEXTURE_2D, (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_2D);
    r.state.unbindTexture();
  }

  /** Before the picture: draw the place by itself at half size, and keep a copy. */
  behind(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    r.getDrawingBufferSize(this.size);
    const [w, h] = [Math.max(1, this.size.x >> 1), Math.max(1, this.size.y >> 1)];
    this.map = this.fit(this.map, w, h);
    const k = 1 / r.getPixelRatio();
    const { autoUpdate } = r.shadowMap;
    // The shadows of the last picture will do.
    r.shadowMap.autoUpdate = false;
    r.setViewport(0, 0, w * k, h * k);
    r.render(scene, camera);
    this.copy(r, this.map);
    r.setViewport(0, 0, this.size.x * k, this.size.y * k);
    r.shadowMap.autoUpdate = autoUpdate;
  }

  /** After the picture: put the blur behind whoever stands nearer than `z` on the table. */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, z: number) {
    r.autoClear = false;
    if (this.amount > 0.01) {
      camera.getWorldDirection(this.dir);
      const { near, far } = camera;
      this.panes.forEach((p, i) => {
        const [back, wide] = STEPS[i];
        const d = this.spot.set(0, 0, z - back).sub(camera.position).dot(this.dir);
        const u = p.material.uniforms;
        u.map.value = this.map;
        u.depth.value = (far + near) / (far - near) - (2 * far * near) / ((far - near) * d);
        this.spread(u, wide * this.amount);
      });
      r.render(this.scene, camera);
    }
    if (this.pull > 0.01) {
      r.getDrawingBufferSize(this.size);
      this.whole = this.fit(this.whole, this.size.x, this.size.y);
      this.copy(r, this.whole);
      const u = this.pane.material.uniforms;
      u.map.value = this.whole;
      this.spread(u, 26 * this.pull);
      r.render(this.front, camera);
    }
    r.autoClear = true;
  }

  private spread(u: Record<string, THREE.IUniform>, px: number) {
    u.reach.value.set((px / 900) * (innerHeight / innerWidth), px / 900);
    // About as far apart as the points are, in pixels of the copy.
    u.coarse.value = Math.max(0, Math.log2((px / 900) * u.map.value.image.height * 0.4));
  }

  /** Give the memory back when nobody needs it. */
  rest() {
    if (this.map.image.width > 1) this.map = this.fit(this.map, 1, 1);
    if (this.whole.image.width > 1) this.whole = this.fit(this.whole, 1, 1);
  }
}
