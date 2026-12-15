import {
  copyFileSync,
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
const path = "apps/tv/dist/";
copyFileSync(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  path + "inter.woff2",
);
copyFileSync(
  "node_modules/@fontsource-variable/inter/LICENSE",
  path + "OFL.txt",
);
let origin = process.env.AMBIENT_ORIGIN || "";
if (
  origin &&
  (new URL(origin).origin !== origin || !origin.startsWith("https://"))
)
  throw Error("Use an HTTPS origin without trailing slash");
writeFileSync(
  path + "index.html",
  readFileSync("apps/tv/index.html", "utf8").replace("ORIGIN", origin),
);
if (existsSync("apps/tv/config.xml"))
  copyFileSync("apps/tv/config.xml", path + "config.xml");
await import("./icons.mjs");
const html = readFileSync(path + "index.html", "utf8");
writeFileSync(
  path + "index.html",
  html.replace(
    '<script src="./tv.js">',
    '<script src="$WEBAPIS/webapis/webapis.js"></script><script src="./tv.js">',
  ),
);
import { zipSync } from "fflate";
const entries = {};
for (const name of readdirSync(path, {
  recursive: true,
  withFileTypes: true,
})) {
  if (!name.isFile()) continue;
  const key = (name.parentPath.replaceAll("\\", "/") + "/" + name.name)
    .split("dist/")
    .at(-1)
    .replace(/^\/+/, "");
  entries[key] = readFileSync(path + key);
}
mkdirSync("dist", { recursive: true });
writeFileSync("dist/AmbientOS-unsigned.wgt", zipSync(entries, { level: 0 }));
