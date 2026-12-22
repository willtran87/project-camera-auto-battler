/** Writes zip files, so that packing a release needs no other program. */
import { crc32, deflateRawSync } from 'node:zlib';

/** 1 January 1980, the first day a zip file knows. The same files always give the same zip. */
const DAY = 0x21;

/** `files` is a list of [path, contents]. */
export function zip(files) {
  const parts = [];
  const list = [];
  let at = 0;
  for (const [path, data] of files) {
    const name = Buffer.from(path.replaceAll('\\', '/'), 'utf8');
    const small = deflateRawSync(data, { level: 9 });
    // Pictures and packed models are as small as they get already.
    const packed = small.length < data.length * 0.97;
    const body = packed ? small : data;
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0);
    about.writeUInt16LE(0x800, 2);
    about.writeUInt16LE(packed ? 8 : 0, 4);
    about.writeUInt16LE(DAY, 8);
    about.writeUInt32LE(crc32(data), 10);
    about.writeUInt32LE(body.length, 14);
    about.writeUInt32LE(data.length, 18);
    about.writeUInt16LE(name.length, 22);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), about, name, body);
    const where = Buffer.alloc(14);
    where.writeUInt32LE(at, 10);
    list.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), about, where, name);
    at += 30 + name.length + body.length;
  }
  const index = Buffer.concat(list);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(index.length, 12);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, index, end]);
}
