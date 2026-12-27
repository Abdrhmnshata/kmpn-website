import "server-only";
import { inflateRawSync } from "node:zlib";

/**
 * The files of a .zip, by path. Enough for the packs the team uploads (no
 * encryption, no zip64); what it cannot read, it throws on.
 */
export function unzip(zip: Buffer): Map<string, Buffer> {
  // The directory of a zip is at its end, behind a comment of up to 64 KB.
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (end < 0) throw new Error("not a zip");
  const out = new Map<string, Buffer>();
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error("broken zip");
    const flags = zip.readUInt16LE(at + 8);
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameSize = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameSize).replace(/\\/g, "/");
    at += 46 + nameSize + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    if (name.endsWith("/")) continue;
    if (flags & 1 || (method !== 0 && method !== 8)) throw new Error(`cannot unzip ${name}`);
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    const packed = zip.subarray(start, start + size);
    out.set(name, method === 8 ? inflateRawSync(packed, { maxOutputLength: 32 * 1024 * 1024 }) : packed);
  }
  return out;
}
