import type { Config } from "./model";

// Work on a small copy of the displayed crop. Coordinates below are in this
// raster, independent of screen resolution and Studio preview size.
const width = 640;
export type Outline = {
  line: Int16Array;
  height: number;
  cutout: boolean;
};

export function trace(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  cutout = false,
): Outline | undefined {
  const line = new Int16Array(w);
  if (cutout) {
    line.fill(h);
    let count = 0;
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (data[(y * w + x) * 4 + 3] < 128) continue;
        line[x] = y;
        count++;
        break;
      }
    }
    return count ? { line, height: h, cutout } : undefined;
  }

  // Find a continuous upper silhouette. Reward boundaries that persist
  // across scales, penalizing isolated texture and abrupt changes of slope.
  const first = Math.max(5, Math.round(0.07 * h));
  const end = Math.min(h - 5, Math.round(0.69 * h));
  const paths = new Int8Array(w * end);
  const edges = new Float32Array(w * end);
  let previous = new Float32Array(end),
    next = new Float32Array(end);
  function difference(i: number, j: number) {
    return (
      (Math.abs(data[i] - data[j]) +
        Math.abs(data[i + 1] - data[j + 1]) +
        Math.abs(data[i + 2] - data[j + 2])) /
      3
    );
  }
  const stride = w * 4;
  for (let x = 0; x < w; x++) {
    for (let y = first; y < end; y++) {
      const i = (y * w + x) * 4;
      const near = difference(i - stride, i);
      const far = difference(i - 5 * stride, i + 4 * stride);
      const mid = difference(i - 2 * stride, i + stride);
      const edge = 0.45 * near + 0.35 * mid + 0.2 * far;
      const index = x * end + y;
      edges[index] = edge;
      let best = previous[y],
        step = 0;
      for (
        let d = Math.max(-4, first - y);
        d <= Math.min(4, end - 1 - y);
        d++
      ) {
        const score = previous[y + d] - Math.abs(d) * 5 - d * d * 1.5;
        if (score > best) {
          best = score;
          step = d;
        }
      }
      paths[index] = step;
      // Preserve the exact boundary even when the wider contrast saturates.
      next[y] =
        best +
        Math.min(85, edge) +
        0.12 * Math.max(0, near - 85) -
        Math.abs(y / h - 0.32) * 32;
    }
    const swap = previous;
    previous = next;
    next = swap;
  }
  let row = first;
  for (let y = first + 1; y < end; y++)
    if (previous[y] > previous[row]) row = y;
  let supported = 0,
    run = 0,
    longest = 0;
  for (let x = w - 1; x >= 0; x--) {
    line[x] = row;
    const index = x * end + row;
    if (edges[index] > 19) {
      supported++;
      longest = Math.max(longest, ++run);
    } else run = 0;
    row += paths[index];
  }
  return supported > w * 0.32 || longest > w * 0.12
    ? { line, height: h, cutout }
    : undefined;
}

export function analyze(
  img: HTMLImageElement,
  cfg: Config,
  aspect: number,
  cutout = false,
) {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    const h = (canvas.height = Math.min(
      640,
      Math.max(120, Math.round(width / aspect)),
    ));
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const scale = (cfg.fit === "Contain" ? Math.min : Math.max)(
      width / img.naturalWidth,
      h / img.naturalHeight,
    );
    const wDraw = img.naturalWidth * scale,
      hDraw = img.naturalHeight * scale;
    const left = ((width - wDraw) * cfg.x) / 100,
      top = ((h - hDraw) * cfg.y) / 100;
    ctx.drawImage(img, left, top, wDraw, hDraw);
    // Exclude letterboxing so the border cannot become a false horizon.
    const x = Math.max(0, Math.ceil(left)),
      y = Math.max(0, Math.ceil(top));
    const w = Math.min(width, Math.floor(left + wDraw)) - x;
    const rows = Math.min(h, Math.floor(top + hDraw)) - y;
    if (rows < 32 || w < 32) return;
    const result = trace(ctx.getImageData(x, y, w, rows).data, w, rows, cutout);
    if (!result) return;
    const line = new Int16Array(width).fill(h);
    result.line.forEach((v, i) => {
      line[i + x] = v + y;
    });
    return { line, height: h, cutout };
  } catch {
    // A blocked canvas read must never interrupt playback.
    return;
  }
}

// Try a few horizontal anchors. Let a peak rise into the lower part of
// the digits, leaving the date and most of each digit legible.
export function placement(
  outline: Outline,
  textWidth: number,
  textHeight: number,
  inset: number,
) {
  const { line, height: h, cutout } = outline;
  const w = line.length;
  const half = Math.ceil((textWidth * w) / 2);
  const glyph = textHeight * h * 0.74;
  const baseline = inset * h + textHeight * h * 0.86;
  if (!glyph || !half) return;
  let chosen:
    { left: number; top: number; score: number; scale: number } | undefined;
  for (const scale of [1, 0.9, 0.8, 0.7, 0.6]) {
    const radius = Math.ceil(half * scale);
    for (const center of [
      0.5, 0.46, 0.54, 0.42, 0.58, 0.38, 0.62, 0.34, 0.66,
    ]) {
      const x = Math.round(center * w);
      if (x - radius < w * 0.035 || x + radius > w * 0.965) continue;
      const span = line.slice(x - radius, x + radius);
      const peak = Math.min(...span);
      if (peak >= h * 0.67) continue;
      const bottom = peak + glyph * scale * 0.3;
      const top = bottom - baseline * scale;
      if (top < h * 0.036 || top > h * 0.5) continue;
      let covered = 0;
      let jumps = 0;
      for (let i = 0; i < span.length; i++) {
        const y = span[i];
        covered += Math.max(0, bottom - y) / (glyph * scale);
        if (i && y <= bottom && Math.abs(y - span[i - 1]) >= 4) jumps++;
      }
      covered /= span.length;
      if (covered < 0.024 || covered > 0.16 || (!cutout && jumps > 5)) continue;
      const score =
        Math.abs(covered - 0.085) +
        Math.abs(center - 0.5) * 0.26 +
        (1 - scale) * 0.12 +
        Math.abs(top / h - 0.12) * 0.09;
      if (!chosen || score < chosen.score)
        chosen = { left: center, top: top / h, score, scale };
    }
  }
  if (!chosen) return;
  const points = [];
  if (!cutout)
    for (let i = 0; i < w; i++) {
      if (i > 0 && i < w - 1 && line[i - 1] + line[i + 1] === line[i] * 2)
        continue;
      points.push(
        (((i + 0.5) * 100) / w).toFixed(2) +
          "% " +
          ((line[i] * 100) / h).toFixed(2) +
          "%",
      );
    }
  return {
    ...chosen,
    clip: cutout
      ? "none"
      : "polygon(0 0, 0 " +
        (line[0] * 100) / h +
        "%, " +
        points.join(", ") +
        ", 100% " +
        (line[w - 1] * 100) / h +
        "%, 100% 0)",
  };
}
