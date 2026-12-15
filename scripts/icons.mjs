import sharp from "sharp";
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-9 -9 54 54" width="512" height="512"><rect x="-10" y="-10" width="56" height="56" fill="#14231f"/><path fill="#c1f1d5" d="M2 21a16 16 0 1 1 32 0L22 9l-8 9-4-4zM2 26l8-8 4 4 8-9 12 13H2ZM6 29h24l-4 3H10z"/></svg>';
for (const n of [192, 512, 117])
  await sharp(Buffer.from(svg))
    .resize(n)
    .png()
    .toFile(
      n === 117 ? "apps/tv/dist/icon.png" : "apps/studio/public/" + n + ".png",
    );
