export const themes = [
  "Lock Screen",
  "Ambient",
  "Cinematic",
  "Art Gallery",
  "Minimal",
  "Smart Display",
  "Night Clock",
  "Pure Photo",
  "Corner Date",
  "Quiet Dial",
  "Depth Clock",
] as const;
export const photoThemes = [
  "Pure Photo",
  "Corner Date",
  "Quiet Dial",
  "Depth Clock",
] as const;
export function isPhotoTheme(theme: string) {
  return photoThemes.some((name) => name === theme);
}
export const commands = [
  "next",
  "previous",
  "pause",
  "resume",
  "shuffle",
  "refresh",
] as const;
export type Action = (typeof commands)[number];
export const positions = [
  "Auto",
  "Top left",
  "Top center",
  "Top right",
  "Center left",
  "Center center",
  "Center right",
  "Bottom left",
  "Bottom center",
  "Bottom right",
];
export const defaults = {
  theme: themes[0] as (typeof themes)[number],
  album: "",
  size: 13,
  zone: "Asia/Kolkata",
  duration: 30,
  poll: 12,
  clock: true,
  analog: false,
  hour12: false,
  seconds: false,
  period: true,
  font: "Inter",
  weight: 620,
  spacing: -6,
  color: "#ffffff",
  opacity: 100,
  position: "Auto",
  shadow: true,
  outline: false,
  contrast: true,
  date: true,
  dateStyle: "Long",
  dateSize: 2.1,
  below: false,
  nightColor: "#ed9a61",
  mat: 6,
  dim: 0,
  blur: 0,
  fit: "Cover",
  x: 50,
  y: 50,
  transition: "Crossfade",
  speed: 1.5,
  order: "Sequential",
  orientation: "All",
  cache: 12,
  weather: false,
  lat: 12.97,
  lon: 77.59,
  fahrenheit: false,
  highLow: true,
  feels: true,
  // Kept for backward compatibility with earlier TVs and saved presets.
  caption: false,
  artist: false,
  location: false,
  message: "",
  countdown: "",
  session: false,
  connection: false,
  widgetPosition: "Auto",
  widgetSize: 1.55,
  widgetOpacity: 88,
  night: false,
  start: "22:00",
  end: "06:30",
  maxMinutes: 0,
  saver: false,
};
export const choices: Partial<
  Record<keyof typeof defaults, readonly string[]>
> = {
  theme: themes,
  font: ["Inter", "Georgia", "monospace", "sans-serif"],
  position: positions,
  widgetPosition: positions,
  dateStyle: ["Long", "Short", "Full", "Numeric"],
  fit: ["Cover", "Contain", "Full photo"],
  transition: [
    "Crossfade",
    "Fade to black",
    "Ken Burns",
    "Zoom",
    "Pan",
    "Instant",
  ],
  order: ["Sequential", "Shuffle", "Weighted"],
  orientation: ["All", "Landscape", "Portrait"],
};
export const bounds: Partial<Record<keyof typeof defaults, number[]>> = {
  size: [2, 22, 0.5],
  duration: [5, 86400],
  poll: [6, 45],
  weight: [200, 900, 10],
  spacing: [-10, 15],
  opacity: [0, 100],
  dateSize: [1, 6, 0.1],
  mat: [1, 12],
  dim: [0, 95],
  blur: [0, 3, 0.1],
  x: [0, 100],
  y: [0, 100],
  speed: [0, 4, 0.1],
  cache: [0, 36],
  lat: [-90, 90, 0.0001],
  lon: [-180, 180, 0.0001],
  widgetSize: [1, 5, 0.1],
  widgetOpacity: [5, 100],
  maxMinutes: [0, 1440],
};
export type Weather = {
  temp: string;
  condition: string;
  feels: string;
  range: string;
};
export type Collection = {
  id: string;
  name: string;
  kind: "album" | "preset";
  data: string[] | Config;
};
export type Source = {
  id: string;
  name: string;
  kind: string;
  synced: number;
  error: string | null;
  options: { interval: number; recursive?: boolean; folder?: string };
};
export type Config = typeof defaults;
export type Photo = {
  id: string;
  title: string;
  src: string;
  mask?: string;
  source: string;
  width?: number;
  height?: number;
  artist?: string;
  location?: string;
  weight?: number;
  updated?: string;
  thumb?: string;
  favorite?: boolean;
};
export type Device = {
  id: string;
  name: string;
  version?: number;
  libraryVersion?: number;
  config: Config;
  seen: number;
  report: {
    photo?: string;
    paused?: boolean;
    visible?: boolean;
    diagnostics?: unknown;
  };
};
