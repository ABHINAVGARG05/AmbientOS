export function inspect(b: Uint8Array) {
  const d = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let width = 0,
    height = 0,
    type = "";
  if (b.length < 30) return;
  if (
    d.getUint32(0) === 0x89504e47 &&
    d.getUint32(4) === 0x0d0a1a0a &&
    d.getUint32(12) === 0x49484452
  ) {
    width = d.getUint32(16);
    height = d.getUint32(20);
    type = "image/png";
  } else if (d.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 9 < b.length && b[i] === 255;) {
      const marker = b[i + 1];
      if ([192, 193, 194].includes(marker)) {
        height = d.getUint16(i + 5);
        width = d.getUint16(i + 7);
        type = "image/jpeg";
        break;
      }
      if (marker === 218) break;
      i += 2 + d.getUint16(i + 2);
    }
  } else if (d.getUint32(0) === 0x52494646 && d.getUint32(8) === 0x57454250) {
    type = "image/webp";
    const kind = d.getUint32(12);
    if (kind === 0x56503820 && d.getUint16(23) === 0x9d01) {
      width = d.getUint16(26, true) & 16383;
      height = d.getUint16(28, true) & 16383;
    }
    if (kind === 0x5650384c && b[20] === 47) {
      const n = d.getUint32(21, true);
      width = 1 + (n & 16383);
      height = 1 + ((n >>> 14) & 16383);
    }
  }
  if (
    width &&
    height &&
    width <= 8192 &&
    height <= 8192 &&
    width * height <= 20000000
  )
    return { width, height, type };
}
