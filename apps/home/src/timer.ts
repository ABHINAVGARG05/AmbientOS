// This is a screen timer. The separate system idle detector has stricter requirements.
export const HOME_MS = 300_000;
export const DAY = 86_400_000;
export type Status = Record<
  string,
  Record<string, { value?: unknown; timestamp?: string }>
>;
export type Screen = "off" | "other" | "media" | "unknown" | "stale" | "home";
export const isOn = (s: Status) => s?.switch?.switch?.value === "on";
export function classify(s: Status, requested: number, now: number): Screen {
  if (!isOn(s)) return s?.switch?.switch?.value === "off" ? "off" : "unknown";
  const label = s.tvChannel?.tvChannelName;
  if (!label?.value) return "unknown";
  if (label.value !== "com.samsung.tv.csfs") return "other";
  if (s.tvChannel?.tvChannel?.value !== "") return "media";
  if (s["samsungvd.mediaInputSource"]?.inputSource?.value !== "dtv")
    return "unknown";
  const input = s.mediaInputSource?.inputSource?.value;
  if (input && input !== "dtv") return "media";
  const playback = s.mediaPlayback?.playbackStatus?.value;
  if (playback != null && playback !== "" && playback !== "stopped")
    return "media";
  const at = Date.parse(label.timestamp || "");
  // A successful refresh command acknowledges receipt only. Never extend a
  // countdown from an old Home value while a new app might be playing.
  if (
    !Number.isFinite(at) ||
    at < requested ||
    at > now + 1000 ||
    now - at > 15000
  )
    return "stale";
  return "home";
}
export type Progress = { since?: number; last?: number; latched?: boolean };
export function advance(p: Progress, screen: Screen, at: number): Progress {
  if (screen !== "home")
    return p.latched && !["off", "other"].includes(screen)
      ? { latched: true }
      : {};
  if (p.latched) return { latched: true };
  if (p.last !== undefined && at <= p.last) return p;
  const since =
    p.last === undefined || at - p.last > 85_000 ? at : (p.since ?? at);
  return { since, last: at, latched: at - since >= HOME_MS };
}
