import * as THREE from 'three';

/** Somewhere to keep a copy of what has been drawn. Makes a new one if the size has changed. */
export function fit(t: THREE.FramebufferTexture, w: number, h: number) {
  if (t.image.width === w && t.image.height === h) return t;
  t.dispose();
  const next = new THREE.FramebufferTexture(w, h);
  // Smaller copies of itself, for blurs that take only a few points.
  next.generateMipmaps = true;
  next.minFilter = THREE.LinearMipmapLinearFilter;
  next.magFilter = THREE.LinearFilter;
  return next;
}

/** What has just been drawn, with the smaller copies of itself that Three doesn't make for this kind of texture. */
export function copy(r: THREE.WebGLRenderer, t: THREE.FramebufferTexture) {
  r.copyFramebufferToTexture(t);
  const gl = r.getContext();
  r.state.bindTexture(gl.TEXTURE_2D, (r.properties.get(t) as { __webglTexture: WebGLTexture }).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_2D);
  r.state.unbindTexture();
}
