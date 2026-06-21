import { writeFileSync } from 'node:fs';
import zlib from 'node:zlib';

// CRC32
const crcTable = (() => {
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
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}
function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

const BG = [28, 25, 23, 255];      // #1c1917
const FG = [250, 250, 249, 255];   // #fafaf9

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx, cy = ay + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function makeIcon(size, maskable = false) {
  const rgba = Buffer.alloc(size * size * 4);
  // Maskable icons are full-bleed (the platform applies the mask) and keep the
  // glyph inside the central safe zone; regular icons get rounded corners.
  const radius = maskable ? 0 : size * 0.22;
  const scale = maskable ? 0.72 : 1;
  const off = (1 - scale) / 2;
  const stroke = size * 0.085 * scale;
  // W polyline in normalized coords
  const pts = [
    [0.16, 0.28], [0.34, 0.74], [0.5, 0.46], [0.66, 0.74], [0.84, 0.28],
  ].map(([x, y]) => [(off + x * scale) * size, (off + y * scale) * size]);

  const inCorner = (x, y) => {
    // returns alpha multiplier 0..1 for rounded-corner anti-aliasing
    if (radius <= 0) return 1; // full-bleed (maskable): every pixel is opaque
    const cx = Math.min(Math.max(x, radius), size - radius);
    const cy = Math.min(Math.max(y, radius), size - radius);
    const d = Math.hypot(x - cx, y - cy);
    if (d <= radius - 1) return 1;
    if (d >= radius + 1) return 0;
    return (radius + 1 - d) / 2;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const px = x + 0.5, py = y + 0.5;
      const cornerA = inCorner(px, py);
      if (cornerA <= 0) { rgba[i] = 0; rgba[i + 1] = 0; rgba[i + 2] = 0; rgba[i + 3] = 0; continue; }
      // distance to W strokes
      let dmin = Infinity;
      for (let k = 0; k < pts.length - 1; k++) {
        const d = distToSegment(px, py, pts[k][0], pts[k][1], pts[k + 1][0], pts[k + 1][1]);
        if (d < dmin) dmin = d;
      }
      const half = stroke / 2;
      // letter alpha (anti-aliased)
      let letterA = 0;
      if (dmin <= half - 1) letterA = 1;
      else if (dmin < half + 1) letterA = (half + 1 - dmin) / 2;
      // blend FG over BG by letterA, then apply corner alpha to overall
      const r = Math.round(BG[0] + (FG[0] - BG[0]) * letterA);
      const g = Math.round(BG[1] + (FG[1] - BG[1]) * letterA);
      const b = Math.round(BG[2] + (FG[2] - BG[2]) * letterA);
      rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b;
      rgba[i + 3] = Math.round(255 * cornerA);
    }
  }
  return encodePNG(size, size, rgba);
}

writeFileSync('public/icon-192x192.png', makeIcon(192));
writeFileSync('public/icon-512x512.png', makeIcon(512));
writeFileSync('public/icon-512x512-maskable.png', makeIcon(512, true));
writeFileSync('src/app/apple-icon.png', makeIcon(180));
console.log('icons generated');
