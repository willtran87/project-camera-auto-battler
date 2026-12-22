import * as THREE from 'three';
import { UNITS, WILD } from '../data/units';
import { decodeModel, unzip } from './modelCodec';
import type { Model } from './modelCodec';
import data from './models.json';
import { breathe } from './pace';

const base = import.meta.env.BASE_URL;
export const portraitUrl = (id: string) => `${base}portraits/${id}.webp`;
export const setUrl = (id: string) => `${base}sets/${id}.webp`;
export const itemUrl = (id: string) => `${base}items/${id}.webp`;

const models = data.models as unknown as Record<string, { v: string; height: number; box?: number[]; shelf?: number[]; lens?: [number, number, number, number] }>;
/** Everything besides the table and the cameras: kit, pins, straps, gold parts, bits that fly off, what abilities bring on, passers-by and the podium. */
export const PROPS = Object.keys(models).filter((id) => /^(kit|sticker|bit|fx|star|move|table|title|win)_|^(applebox|lookstrap)$/.test(id));
/** The props the title screen needs. */
const EARLY = PROPS.filter((id) => id.startsWith('title_'));
/** How far a camera's body reaches: left, right, bottom, top, back, front, and how high it is at three points along the top. */
export const bodyOf = (id: string) => ({ box: models[id].box!, shelf: models[id].shelf! });
/** The rim of a camera's lens, from its body's own origin: x, y, z and how wide it is. */
export const lensOf = (id: string) => models[id].lens!;
/** Top of a model above the table, in metres. */
export const heightOf = (id: string) => models[id].height;
const modelUrl = (id: string) => `${base}models/${id}.bin?v=${models[id].v}`;

async function get(url: string, priority: RequestPriority): Promise<Response> {
  const r = await fetch(url, { priority });
  if (!r.ok || !r.body) throw new Error(`${url}: ${r.status} ${r.statusText}`);
  return r;
}

export interface Sources {
  model(id: string, priority: RequestPriority): Promise<Uint8Array>;
  grain(): Promise<ImageBitmap>;
  portrait(id: string): Promise<ImageBitmap>;
  /** All that can be seen from the middle of a set, for lenses to reflect. */
  around(id: string): Promise<ImageBitmap>;
}

/** Decoded by the browser away from the main thread, unlike an <img>. */
const picture = async (url: string, priority: RequestPriority, options: ImageBitmapOptions = {}) =>
  createImageBitmap(await (await get(url, priority)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...options });

const network: Sources = {
  model: async (id, priority) => unzip((await get(modelUrl(id), priority)).body!),
  grain: () => picture(`${base}models/leather.jpg`, 'high'),
  // WebGL can't turn an ImageBitmap the right way up while uploading it, so it is decoded that way.
  portrait: (id) => picture(portraitUrl(id), 'low', { imageOrientation: 'flipY' }),
  around: (id) => picture(`${base}sets/${id}-around.webp`, 'low', { imageOrientation: 'flipY' }),
};

/**
 * Fetches models in two waves: what the title screen shows, then the rest while it is on show.
 * Files download and unzip side by side, but are unpacked one at a time with pauses in between,
 * so no single frame carries much of it.
 */
export class Assets {
  readonly portraits = new Map<string, THREE.Texture>();
  /** Share of all model files unpacked so far. */
  share = 0;
  private readonly places = new Map<string, Promise<Model>>();
  private readonly total: number;
  private done = 0;

  constructor(
    private readonly define: (id: string, model: Model) => void,
    private readonly setGrain: (image: ImageBitmap) => void,
    private readonly from: Sources = network,
    private readonly ids: readonly string[] = [...UNITS, ...WILD].map((u) => u.id),
    private readonly props: readonly string[] = PROPS,
  ) {
    this.total = ids.length + props.length + 1;
  }

  private async wave(ids: readonly string[], priority: RequestPriority, onProgress?: (share: number) => void) {
    const files = ids.map((id) => this.from.model(id, priority));
    // A failure is reported by the loop below; this stops the ones behind it from counting as unhandled.
    for (const f of files) f.catch(() => {});
    let n = 0;
    for (let i = 0; i < ids.length; i++) {
      this.define(ids[i], decodeModel(await files[i]));
      this.share = ++this.done / this.total;
      onProgress?.(++n / ids.length);
      await breathe();
    }
  }

  /** The table and the first cameras. */
  async first(ids: readonly string[], onProgress: (share: number) => void) {
    const grain = this.from.grain();
    grain.catch(() => {});
    await this.wave(['arena', ...EARLY.filter((id) => this.props.includes(id)), ...ids], 'high', onProgress);
    this.setGrain(await grain);
  }

  /** Every other camera. */
  async rest(shown: readonly string[], onProgress?: (share: number) => void) {
    await this.wave([...this.props.filter((id) => !EARLY.includes(id)), ...this.ids.filter((id) => !shown.includes(id))], 'low', onProgress);
  }

  /** One of the places to shoot in, fetched the first time a run goes there. */
  place(id: string): Promise<Model> {
    let p = this.places.get(id);
    if (!p) {
      p = this.from.model(id, 'low').then(decodeModel);
      this.places.set(id, p);
      // Try again next time.
      p.catch(() => this.places.delete(id));
    }
    return p;
  }

  /** What there is to see around one of those places. */
  around(id: string) {
    return this.from.around(id);
  }

  /** Portraits for the prints that fly about in battle. They can come last: a print without one still works. */
  async loadPortraits(upload: (t: THREE.Texture) => void) {
    for (const id of this.ids) {
      const t = new THREE.Texture(await this.from.portrait(id));
      t.flipY = false;
      t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      upload(t);
      this.portraits.set(id, t);
      await breathe();
    }
  }
}
