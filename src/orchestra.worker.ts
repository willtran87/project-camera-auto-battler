/** Records the instruments on a thread of its own, so that no picture has to wait for them. */
import { hall, record } from './orchestra';
import type { Hit, Who } from './orchestra';

/** What to record: a note, or the hall for a sound card that plays so many dots a second. */
export type Wanted = readonly [who: Who | Hit | 'hall', midi: number];
/** The recording: one for each speaker, or one for both. */
export interface Recorded {
  who: Wanted[0];
  midi: number;
  sound: Float32Array<ArrayBuffer>[];
}

const here = self as unknown as { onmessage: (e: MessageEvent<Wanted>) => void; postMessage: (what: Recorded, give: Transferable[]) => void };
here.onmessage = ({ data: [who, midi] }) => {
  const sound = who === 'hall' ? hall(midi) : (record(who, midi).sound as Float32Array<ArrayBuffer>[]);
  here.postMessage({ who, midi, sound }, sound.map((x) => x.buffer));
};
