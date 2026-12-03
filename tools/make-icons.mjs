// Генерирует иконки PWA из спрайта (без npm-пакетов). node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { SPRITES, PALETTE, SIZE } from '../src/ui/sprites.js';

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

function icon(px, name, bg = '#2f6b2a', pad = 0.1) {
  const buf = Buffer.alloc(px * px * 4);
  const [br, bgc, bb] = hex(bg);
  for (let i = 0; i < px * px; i++) buf.set([br, bgc, bb, 255], i * 4);
  const scale = Math.floor((px * (1 - 2 * pad)) / SIZE);
  const off = Math.floor((px - scale * SIZE) / 2);
  const rows = SPRITES[name];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const ch = rows[y][x];
      if (ch === '.') continue;
      const [r, g, b] = hex(PALETTE[ch]);
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          buf.set([r, g, b, 255], ((off + y * scale + dy) * px + off + x * scale + dx) * 4);
        }
      }
    }
  }
  return png(px, px, buf);
}

mkdirSync('icons', { recursive: true });
writeFileSync('icons/icon-192.png', icon(192, 'cardBack'));
writeFileSync('icons/icon-512.png', icon(512, 'cardBack'));
writeFileSync('icons/icon-maskable-512.png', icon(512, 'cardBack', '#2f6b2a', 0.2));
console.log('icons written');
