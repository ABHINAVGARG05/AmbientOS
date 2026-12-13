import { excess } from "../../../packages/core/engine";
export const store = {
  get<T>(key: string, initial: T): T {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") ?? initial;
    } catch {
      return initial;
    }
  },
  put(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },
  clear() {
    try {
      for (const k of [
        "token",
        "code",
        "config",
        "list",
        "ack",
        "weather",
        "current",
        "shown",
      ])
        localStorage.removeItem(k);
    } catch {
      /* Storage unavailable */
    }
    void drop();
  },
};
export async function drop() {
  try {
    await caches.delete("ambient-images");
  } catch {
    /* Optional storage */
  }
}
export async function cached(
  key: string,
  limit: number,
  download: () => Promise<Response>,
) {
  let cache: Cache | undefined;
  try {
    if (limit) {
      cache = await caches.open("ambient-images");
      const hit = await cache.match(key);
      if (hit) return hit.blob();
    }
  } catch {
    /* Some Tizen engines have no cache storage */
  }
  const response = await download();
  if (!response.ok) throw Error("Image unavailable");
  const blob = await response.blob();
  if (cache)
    try {
      const keys = await cache.keys();
      for (const k of excess(
        keys.map((k) => k.url),
        limit - 1,
      ))
        await cache.delete(k);
      await cache.put(key, new Response(blob));
    } catch {
      await drop();
    }
  return blob;
}
