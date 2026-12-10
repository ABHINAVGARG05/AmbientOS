import type { Photo, Config, Action } from "./model";
export function clock(c: Config, d: Date) {
  const options = { timeZone: c.zone };
  const parts = new Intl.DateTimeFormat("en-US", {
    ...options,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(d);
  const get = (key: string) => parts.find((p) => p.type === key)!.value;
  const h = Number(get("hour")),
    m = get("minute"),
    s = get("second");
  const hm = get("hour") + ":" + m;
  const digital =
    (c.hour12 ? h % 12 || 12 : get("hour")) +
    ":" +
    m +
    (c.seconds ? ":" + s : "") +
    (c.hour12 && c.period ? (h < 12 ? " AM" : " PM") : "");
  const date = d.toLocaleDateString("en-US", {
    ...options,
    ...(c.dateStyle === "Numeric"
      ? ({ dateStyle: "short" } as const)
      : {
          weekday: c.dateStyle === "Short" ? "short" : "long",
          month: c.dateStyle === "Short" ? "short" : "long",
          day: "numeric",
          year: c.dateStyle === "Full" ? "numeric" : undefined,
        }),
  });
  const night =
    c.night &&
    (c.start < c.end
      ? hm >= c.start && hm < c.end
      : hm >= c.start || hm < c.end);
  return { date, digital, h, m: +m, s: +s, night };
}
export function playlist(photos: Photo[], c: Config, ids?: string[]) {
  const membership = ids ? new Set(ids) : undefined;
  return photos.filter(
    (p) =>
      (membership
        ? membership.has(p.id)
        : !c.album ||
          p.source === c.album ||
          (c.album === "favorites" && p.favorite)) &&
      (c.orientation === "All" ||
        (c.orientation === "Landscape"
          ? (p.width || 1920) >= (p.height || 1080)
          : (p.width || 1920) < (p.height || 1080))),
  );
}
export class Sequence {
  history: string[] = [];
  shown = new Set<string>();
  failed = new Map<string, number>();
  unavailable(id: string) {
    this.failed.set(id, (this.failed.get(id) || 0) + 1);
  }
  lastComplete = 0;
  rounds = 0;

  reconcile(items: Photo[]) {
    const valid = new Set(items.map((p) => p.id));
    this.shown = new Set([...this.shown].filter((id) => valid.has(id)));
    this.history = this.history.filter((id) => valid.has(id));
    this.failed.clear();
  }

  pick(
    items: Photo[],
    order: string,
    current: string,
    action: Action = "next",
  ) {
    const index = items.findIndex((p) => p.id === current);
    if (action === "previous") {
      const back = this.history.pop();
      return (
        items.find((p) => p.id === back) ||
        items[(index + items.length - 1) % items.length]
      );
    }
    if (action !== "shuffle" && order === "Sequential")
      return items[(index + 1) % items.length];
    // Only successful displays advance a round. Avoid the last slide on
    // the first draw of a new round, but keep it eligible for later draws.
    const unseen = items.filter((p) => !this.shown.has(p.id));
    const candidates = unseen.length ? unseen : items;
    let pool = candidates.filter((p) => !this.failed.has(p.id));
    if (!pool.length) {
      // Retry an unavailable slide after the other unseen photos. If the
      // retry also fails, continue playback without claiming a full round.
      pool = candidates.filter((p) => (this.failed.get(p.id) || 0) < 2);
      if (!pool.length) {
        this.shown.clear();
        this.failed.clear();
        pool = items;
      }
    }
    if (pool.length > 1) pool = pool.filter((p) => p.id !== current);
    const weight = (p: Photo) => (order === "Weighted" ? p.weight || 1 : 1);
    let r = Math.random() * pool.reduce((n, p) => n + weight(p), 0);
    return pool.find((p) => (r -= weight(p)) <= 0) || pool[pool.length - 1];
  }

  commit(current: string, action: Action, displayed: string, total: number) {
    if (current && current !== displayed && action !== "previous")
      this.history = [...this.history.slice(-31), current];
    if (
      this.shown.size >= total &&
      action !== "previous" &&
      (current !== displayed || total === 1)
    )
      this.shown.clear();
    this.failed.delete(displayed);
    if (this.shown.has(displayed)) return;
    this.shown.add(displayed);
    if (this.shown.size === total) {
      this.lastComplete = total;
      this.rounds++;
    }
  }
}
export function fresh(
  id: number,
  expires: number,
  ack: number,
  now = Date.now(),
) {
  return id > ack && expires > now;
}
export function estimate(tvs: number, hours: number, poll = 12, duration = 30) {
  // Configuration checks, one uncached photo per slide, and display
  // reports at slide changes or the one-minute heartbeat for long slides.
  const reports = Math.ceil(duration / 60);
  return Math.ceil(tvs * hours * 3600 * (1 / poll + (1 + reports) / duration));
}
export function retry(n: number) {
  return (
    Math.min(300000, 2000 * 2 ** Math.min(n, 7)) * (0.85 + 0.3 * Math.random())
  );
}
export function transitionTime(c: Config) {
  return c.transition === "Instant" ? 0 : Math.min(c.duration / 2, c.speed);
}
export const excess = (keys: string[], limit: number) =>
  keys.slice(0, Math.max(0, keys.length - limit));
