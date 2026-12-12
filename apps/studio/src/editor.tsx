import { useState } from "react";
import {
  Check,
  RotateCcw,
  Save,
  Trash,
  Ellipsis,
  Undo2,
  ChevronRight,
} from "lucide-react";
import {
  themes,
  isPhotoTheme,
  photoThemes,
  bounds,
  choices,
  defaults,
  type Config,
} from "../../../packages/core/model";
import { api, notify, Preview, Button, Modal, LinkRow, type Props } from "./ui";
const groups: Record<string, (keyof Config)[]> = {
  Clock: [
    "clock",
    "analog",
    "hour12",
    "period",
    "seconds",
    "zone",
    "position",
    "size",
    "font",
    "weight",
    "spacing",
    "color",
    "opacity",
    "contrast",
    "shadow",
    "outline",
  ],
  Date: ["date", "dateStyle", "dateSize", "below"],
  "Photos & motion": [
    "album",
    "duration",
    "transition",
    "speed",
    "order",
    "orientation",
    "fit",
    "x",
    "y",
    "mat",
    "dim",
    "blur",
  ],
  Widgets: [
    "artist",
    "location",
    "message",
    "countdown",
    "session",
    "connection",
    "widgetPosition",
    "widgetSize",
    "widgetOpacity",
  ],
  Weather: ["weather", "lat", "lon", "fahrenheit", "feels", "highLow"],
  "Schedule & power": [
    "night",
    "start",
    "end",
    "nightColor",
    "maxMinutes",
    "saver",
  ],
  Device: ["poll", "cache"],
};
const labels: Partial<Record<keyof Config, string>> = {
  clock: "Show clock",
  size: "Clock size",
  period: "AM / PM",
  hour12: "12-hour clock",
  zone: "Time zone",
  weight: "Font weight",
  spacing: "Letter spacing",
  contrast: "Extra clock contrast",
  dim: "Photo dimming (%)",
  date: "Show date",
  below: "Date below clock",
  duration: "Photo duration (sec)",
  speed: "Transition (sec)",
  x: "Horizontal focus",
  y: "Vertical focus",
  mat: "Gallery mat",
  location: "Photo location",
  message: "Custom text",
  session: "Session duration",
  connection: "Connection status",
  weather: "Show weather",
  lat: "Latitude",
  lon: "Longitude",
  highLow: "High and low",
  feels: "Feels like",
  night: "Scheduled night clock",
  maxMinutes: "Rest after (min, 0 = off)",
  start: "Night begins",
  end: "Night ends",
  saver: "Suppress screensaver during playback",
  poll: "Check for updates (sec)",
  cache: "Cached images",
};
export function Editor(p: Props & { section: string }) {
  const [tab, changeTab] = useState(
    p.section === "Presets" ? "Presets" : p.section ? "Customize" : "Gallery",
  );
  const [group, expand] = useState(p.section);
  const [options, menu] = useState(false);
  const [busy, sending] = useState(false);
  const presets = p.collections.filter((c) => c.kind === "preset");
  const [draft, edit] = useState<{ config: Config; version?: number }>(),
    [extra, select] = useState<string[]>([]);
  const cfg = draft?.config || p.device?.config || defaults;
  const changed = !!draft && draft.version !== p.device?.version;
  const set = (config: Config) =>
    edit({ config, version: draft?.version ?? p.device?.version });
  let validZone = true;
  try {
    new Intl.DateTimeFormat("en", { timeZone: cfg.zone });
  } catch {
    validZone = false;
  }
  const preview = validZone ? cfg : { ...cfg, zone: defaults.zone };
  const photoFirst = isPhotoTheme(cfg.theme);
  const gallery = [...photoThemes, ...themes.filter((t) => !isPhotoTheme(t))];
  const hints: Partial<Record<Config["theme"], string>> = {
    "Pure Photo": "Full brightness with no clock, date or widgets.",
    "Corner Date":
      "A small digital clock and date. The rest of the photo stays clear.",
    "Quiet Dial": "A slim analog clock over the original photo.",
    "Depth Clock":
      "The time slips behind a clear outline in your photo. When the outline is unclear, the clock stays in front. The photo stays still between slides.",
  };
  function field(k: keyof Config) {
    const v = cfg[k],
      r = bounds[k],
      list = choices[k],
      label =
        labels[k] ||
        k[0].toUpperCase() +
          k.slice(1).replace(/[A-Z]/g, (s) => " " + s.toLowerCase());
    const change = (value: unknown) => set({ ...cfg, [k]: value });
    const range =
      r && r[1] <= 900 && k !== "lat" && k !== "lon" && k !== "poll";
    return (
      <label key={k} className="field">
        {label}
        {k === "album" ? (
          <select value={v as string} onChange={(e) => change(e.target.value)}>
            {p.albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        ) : list ? (
          <select value={String(v)} onChange={(e) => change(e.target.value)}>
            {list.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : typeof v === "boolean" ? (
          <input
            type="checkbox"
            checked={v}
            onChange={(e) => change(e.target.checked)}
          />
        ) : typeof v === "number" ? (
          <span>
            {range && <output>{v}</output>}
            <input
              aria-label={label}
              type={range ? "range" : "number"}
              step={r?.[2] || 1}
              min={r?.[0]}
              max={r?.[1]}
              value={v}
              onChange={(e) => change(Number(e.target.value))}
            />
          </span>
        ) : (
          <input
            value={v}
            onChange={(e) => change(e.target.value)}
            type={
              /color/i.test(k)
                ? "color"
                : k === "countdown"
                  ? "date"
                  : k === "start" || k === "end"
                    ? "time"
                    : "text"
            }
          />
        )}
      </label>
    );
  }
  async function save() {
    const name = prompt("Preset name", cfg.theme);
    if (name) {
      await api("collections", { kind: "preset", name, data: cfg });
      await p.reload();
      notify("Preset saved");
    }
  }
  return (
    <>
      <div className="editor">
        <div className="sticky">
          <Preview
            config={preview}
            photo={p.photo}
            still={false}
            live
            compact
          />
          {changed && (
            <div className="conflict" role="alert">
              Settings changed on another device.{" "}
              <button onClick={() => edit(undefined)}>Load latest</button>
            </div>
          )}
          {!validZone && (
            <p role="alert">
              Enter a valid IANA time zone, such as Asia/Kolkata.
            </p>
          )}
          <div className="editBar">
            <strong>{cfg.theme}</strong>
            <Button
              className="iconButton"
              title="Theme options"
              onClick={() => menu(true)}
            >
              <Ellipsis />
            </Button>
            {p.device && (
              <Button
                className="primary"
                disabled={!validZone || busy || changed}
                onClick={async () => {
                  sending(true);
                  try {
                    await p.apply(cfg, undefined, undefined, draft?.version);
                    edit(undefined);
                    for (const id of extra)
                      await p.apply(
                        cfg,
                        p.devices.find((d) => d.id === id)?.name,
                        id,
                      );
                  } finally {
                    sending(false);
                  }
                }}
              >
                Apply
              </Button>
            )}
          </div>
        </div>
        <div className="editOptions">
          <div
            className="segments"
            style={p.family ? { gridTemplateColumns: "1fr 1fr" } : undefined}
            role="group"
            aria-label="Theme tools"
          >
            {(p.family
              ? ["Gallery", "Customize"]
              : ["Gallery", "Customize", "Presets"]
            ).map((name) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => changeTab(name)}
              >
                {name}
              </button>
            ))}
          </div>
          {tab === "Gallery" ? (
            <>
              {" "}
              <div className="gallery themes">
                {gallery.map((theme) => (
                  <button
                    key={theme}
                    aria-pressed={theme === cfg.theme}
                    aria-label={theme}
                    onClick={() => {
                      set({ ...cfg, theme });
                      window.scrollTo(0, 0);
                    }}
                  >
                    <Preview
                      config={{
                        ...preview,
                        theme,
                        night: false,
                        weather: false,
                      }}
                      photo={p.photo || p.photos[0]}
                      compact
                    />
                    <span>{theme}</span>
                    {theme === cfg.theme && <Check />}
                  </button>
                ))}
              </div>
            </>
          ) : tab === "Presets" ? (
            <>
              <Button
                className="savePreset"
                onClick={save}
                disabled={!validZone}
              >
                <Save /> Save preset
              </Button>
              {!presets.length && (
                <p>Save your current look to use it again later.</p>
              )}
              {presets.map((c) => (
                <div className="row card" key={c.id}>
                  <button
                    onClick={() => {
                      set(c.data as Config);
                      window.scrollTo(0, 0);
                    }}
                  >
                    {c.name}
                  </button>
                  <button
                    onClick={async () => {
                      const name = prompt("Rename", c.name);
                      if (name) {
                        await api("collections", { ...c, name });
                        await p.reload();
                      }
                    }}
                  >
                    Rename
                  </button>
                  <Button
                    title="Delete preset"
                    onClick={async () => {
                      if (!confirm("Delete this preset?")) return;
                      await api("collections/" + c.id, undefined, "DELETE");
                      await p.reload();
                    }}
                  >
                    <Trash />
                  </Button>
                </div>
              ))}
            </>
          ) : (
            <div className="fields">
              {field("theme")}
              {photoFirst && <p className="themeNote">{hints[cfg.theme]}</p>}
              {Object.entries(groups).map(([title, keys], i) =>
                photoFirst &&
                (title === "Widgets" ||
                  title === "Weather" ||
                  (title === "Clock" && cfg.theme === "Pure Photo") ||
                  (title === "Date" &&
                    !["Corner Date", "Depth Clock"].includes(
                      cfg.theme,
                    ))) ? null : (
                  <section key={title} className="section">
                    <button
                      type="button"
                      aria-expanded={group === title}
                      onClick={() => expand(group === title ? "" : title)}
                    >
                      {title}
                      <ChevronRight />
                    </button>
                    {group === title && (
                      <div className="groupFields">
                        {keys
                          .filter(
                            (k) =>
                              !photoFirst ||
                              (!["dim", "blur", "mat", "analog"].includes(k) &&
                                !(
                                  cfg.theme === "Depth Clock" &&
                                  [
                                    "position",
                                    "seconds",
                                    "period",
                                    "below",
                                  ].includes(k)
                                ) &&
                                !(
                                  cfg.theme === "Quiet Dial" &&
                                  [
                                    "font",
                                    "weight",
                                    "spacing",
                                    "period",
                                    "hour12",
                                    "outline",
                                  ].includes(k)
                                ) &&
                                !(
                                  cfg.theme === "Corner Date" && k === "below"
                                )),
                          )
                          .map(field)}
                        {title === "Photos & motion" &&
                          cfg.fit === "Full photo" && (
                            <p>
                              The entire photo fits inside the 16:9 frame. A
                              blurred background fills any extra space. Pan and
                              zoom stay off.
                            </p>
                          )}
                        {i === 4 && (
                          <p>
                            Weather by{" "}
                            <a href="https://open-meteo.com/">Open-Meteo</a>.
                            Use decimal coordinates.
                          </p>
                        )}
                        {i === 5 && (
                          <p>
                            Only while running. Rest switches to a dim clock.
                            Software dimming leaves the LCD backlight on.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                ),
              )}
            </div>
          )}
        </div>
      </div>
      {options && (
        <Modal title="Theme options" close={() => menu(false)}>
          <LinkRow
            onClick={() => {
              edit(undefined);
              select([]);
              menu(false);
            }}
          >
            <Undo2 />
            Discard changes
          </LinkRow>
          <LinkRow
            onClick={() => {
              set(defaults);
              menu(false);
            }}
          >
            <RotateCcw />
            Reset to defaults
          </LinkRow>
          {!p.family && (
            <Button
              className="linkrow"
              onClick={async () => {
                await save();
                menu(false);
              }}
              disabled={!validZone}
            >
              <Save />
              Save preset
            </Button>
          )}
          {p.devices
            .filter((d) => d !== p.device)
            .map((d) => (
              <label key={d.id} className="field">
                Also apply to {d.name}
                <input
                  type="checkbox"
                  checked={extra.includes(d.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...extra, d.id]
                        : extra.filter((x) => x !== d.id),
                    )
                  }
                />
              </label>
            ))}
        </Modal>
      )}
    </>
  );
}
