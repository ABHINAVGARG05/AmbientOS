import { readFileSync } from "node:fs";
import { unzipSync, strFromU8 } from "fflate";
import { strict as assert } from "node:assert";
const files = unzipSync(readFileSync("dist/AmbientOS-unsigned.wgt"));
const required = [
  "config.xml",
  "icon.png",
  "index.html",
  "tv.css",
  "tv.js",
  "inter.woff2",
  "OFL.txt",
];
assert.deepEqual(Object.keys(files).sort(), required.sort());
const xml = strFromU8(files["config.xml"]);
assert.match(xml, /id="AmbientOS1.Display" package="AmbientOS1"/);
assert.match(xml, /profile name="tv-samsung"/);
for (const key of ["index.html", "tv.js", "config.xml"])
  assert.doesNotMatch(
    strFromU8(files[key]),
    /localhost|127\.0\.0\.1|BEGIN PRIVATE KEY|ADMIN_KEY=/,
  );
assert.match(strFromU8(files["index.html"]), /\$WEBAPIS\/webapis\/webapis.js/);
console.log("Unsigned widget layout verified,", required.length, "entries");
