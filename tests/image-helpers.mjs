// Ajutoare comune pentru testele cu imagini (PNG, JPEG, WebP): dimensiunile din antet. Fără sufixul .test.mjs: se importă.

/** Chunk-urile unui WebP în afară de `VP8 ` (EXIF, XMP, ICCP, VP8X etc.); gol = fără metadate. Lungimea RIFF o verifică apelantul. */
export function webpMetadata(buf) {
  const chunks = [];
  for (let i = 12; i + 8 <= buf.length; i += 8 + buf.readUInt32LE(i + 4) + (buf.readUInt32LE(i + 4) % 2)) chunks.push(buf.toString('ascii', i, i + 4));
  return chunks.filter((c) => c !== 'VP8 ');
}

/** Dimensiunile (lățime, înălțime) ale unui PNG, JPEG sau WebP, citite din antet; alt format aruncă. */
export function imageSize(buf) {
  if (buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  if (buf.readUInt16BE(0) === 0xffd8) {
    for (let i = 2; i + 9 < buf.length; ) {
      if (buf[i] !== 0xff) { i += 1; continue; }
      const marker = buf[i + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + buf.readUInt16BE(i + 2);
    }
  }
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
    if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 }; }
  }
  throw new Error('format de imagine neacceptat (PNG, JPEG sau WebP)');
}
