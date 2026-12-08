// Generates the PWA icons (simple green tile with a white fork-like "F" bar mark) as PNGs, no dependencies.
// Run: node scripts/make-icons.ts
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf: Buffer) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};

function icon(size: number, maskable: boolean) {
  const bg = [0x1f, 0x6f, 0x5c];
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const r = maskable ? 0 : size * 0.18; // corner radius
  const s = maskable ? 0.62 : 0.78; // mark scale (maskable keeps the safe zone)
  const inMark = (x: number, y: number) => {
    // normalised coords in the mark box [0,1]
    const u = (x / size - (1 - s) / 2) / s, v = (y / size - (1 - s) / 2) / s;
    if (u < 0 || u > 1 || v < 0 || v > 1) return false;
    const stem = u > 0.22 && u < 0.38 && v > 0.15 && v < 0.85;
    const top = u > 0.22 && u < 0.78 && v > 0.15 && v < 0.29;
    const mid = u > 0.22 && u < 0.66 && v > 0.44 && v < 0.57;
    return stem || top || mid;
  };
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const dx = Math.max(r - x, 0, x - (size - 1 - r)), dy = Math.max(r - y, 0, y - (size - 1 - r));
      const inside = r === 0 || dx * dx + dy * dy <= r * r;
      const o = row + 1 + x * 4;
      if (!inside) { raw[o + 3] = 0; continue; }
      const white = inMark(x, y);
      raw[o] = white ? 255 : bg[0]; raw[o + 1] = white ? 255 : bg[1]; raw[o + 2] = white ? 255 : bg[2]; raw[o + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('public', { recursive: true });
writeFileSync('public/icon-192.png', icon(192, false));
writeFileSync('public/icon-512.png', icon(512, false));
writeFileSync('public/icon-maskable-512.png', icon(512, true));
writeFileSync('public/icon.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="18" fill="#1f6f5c"/><path fill="#fff" d="M28 23h44v11H40v12h28v10H40v21H28z"/></svg>\n`);
console.log('Icons written to public/');
