import { cpSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { utimesSync } from "node:fs";
import { createHash } from "node:crypto";
const dir = "apps/studio/dist";
cpSync("apps/tv/dist", dir + "/tv", { recursive: true });
writeFileSync(
  dir + "/tv/index.html",
  readFileSync("apps/tv/index.html", "utf8").replace("ORIGIN", ""),
);
const files = [
  "/",
  "/tv/",
  "/192.png",
  "/512.png",
  "/manifest.webmanifest",
  ...readdirSync(dir + "/assets").map((s) => "/assets/" + s),
  "/tv/tv.css",
  "/tv/tv.js",
  "/tv/inter.woff2",
];
const hash = createHash("sha256");
for (const f of files)
  hash.update(readFileSync(dir + f + (f.endsWith("/") ? "index.html" : "")));
writeFileSync(
  dir + "/sw.js",
  `
const name='shell-${hash.digest("hex").slice(0, 12)}',files=${JSON.stringify(files)}
self.addEventListener('install',e=>e.waitUntil(caches.open(name).then(c=>c.addAll(files)).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('shell-')&&k!==name).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url)
 if(e.request.method==='GET'&&u.origin===location.origin&&files.includes(u.pathname))e.respondWith(fetch(e.request).catch(()=>caches.match(u.pathname)))
})`,
);
// Reload Wrangler's asset index after both Vite and the TV copy finish.
const now = new Date();
utimesSync("apps/cloud/wrangler.jsonc", now, now);
