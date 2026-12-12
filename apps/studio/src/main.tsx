import { createRoot } from "react-dom/client";
import { useState, useEffect, useRef } from "react";
import { Account, GoogleButton } from "./google";
import {
  Home as House,
  Images,
  Palette,
  Settings,
  Plus,
  Sun,
  CircleUserRound,
  Moon,
  Pause,
  Play,
  SkipForward,
  SkipBack,
  Shuffle,
  RefreshCw,
  Monitor,
  Maximize,
  ArrowUpRight,
  LogOut,
  ChevronDown,
  Clock3,
  Download,
} from "lucide-react";
import {
  defaults,
  type Device,
  type Collection,
  type Config,
  type Photo,
  type Source,
} from "../../../packages/core/model";
import { estimate, playlist } from "../../../packages/core/engine";
import {
  api,
  Button,
  LinkRow,
  Logo,
  Modal,
  notify,
  online,
  Preview,
  type Props,
} from "./ui";
import { Photos } from "./photos";
import { Editor } from "./editor";
import "./style.css";
const pages = ["Home", "Photos", "Themes", "Settings"];
const icons = [House, Images, Palette, Settings];
const pairingCode = () =>
  joinCode() ||
  new URLSearchParams(location.search).get("pair")?.match(/^\d{8}$/)?.[0] ||
  "";
const joinCode = () =>
  new URLSearchParams(location.hash.slice(1))
    .get("join")
    ?.match(/^\d{8}$/)?.[0] || "";
function SignIn({ load }: { load: () => Promise<void> }) {
  const [error, set] = useState("");
  const [google, enable] = useState<boolean>(),
    [backup, reveal] = useState(false);
  useEffect(() => {
    void api<{ enabled: boolean }>("google/status")
      .then((s) => enable(s.enabled))
      .catch(() => enable(false));
  }, []);
  return (
    <div className="login">
      <div className="art" aria-hidden="true" />
      <div className="signin">
        <Logo />
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api("login", {
                key: new FormData(e.currentTarget).get("key"),
              });
              await load();
            } catch (e) {
              set((e as Error).message);
            }
          }}
        >
          <h1>{pairingCode() ? "Sign in to pair your TV" : "Welcome home"}</h1>
          <p>
            {pairingCode()
              ? "You’ll confirm the TV code after signing in."
              : "Sign in with Gmail, then enter the code from your TV."}
          </p>
          {google && <GoogleButton done={load} />}
          {google === undefined && !backup && (
            <small role="status">Checking sign-in options…</small>
          )}
          {google !== false && !backup ? (
            <Button type="button" className="text" onClick={() => reveal(true)}>
              Use access key
            </Button>
          ) : (
            <>
              <label>
                Access key
                <input
                  type="password"
                  name="key"
                  autoComplete="current-password"
                  placeholder="Access key"
                  required
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary">
                Sign in <ArrowUpRight />
              </button>
            </>
          )}
        </form>
        <small>
          You’ll stay signed in on this device. Sign out in Settings if you
          share it.
        </small>
      </div>
    </div>
  );
}
function Home(
  p: Props & { nav: (i: number, section?: string) => void; pair: () => void },
) {
  const d = p.device,
    cfg = d?.config || defaults,
    live = d && online(d);
  const [expanded, set] = useState(false);
  const [previousTheme, remember] = useState<Config["theme"]>("Lock Screen");
  const [pending, wait] = useState(false);
  const album =
    p.albums.find((a) => a.id === cfg.album)?.name || "Choose album";
  const ids = p.collections.find(
    (c) => c.kind === "album" && c.id === cfg.album,
  )?.data as string[] | undefined;
  const count = playlist(p.photos, cfg, ids).length;
  const controls = [
    ["shuffle", Shuffle],
    ["previous", SkipBack],
    [d?.report.paused ? "resume" : "pause", d?.report.paused ? Play : Pause],
    ["next", SkipForward],
    ["refresh", RefreshCw],
  ] as const;
  const preview = (
    <div className="heroImage">
      <Preview
        config={cfg}
        photo={p.photo}
        still={d?.report.paused}
        live
        compact
      />
      <Button
        title="Expand preview"
        className="expand"
        onClick={() => set(true)}
      >
        <Maximize />
      </Button>
    </div>
  );
  return (
    <>
      <div className="hero">
        {preview}
        {d ? (
          <div className="player">
            <label className="albumPicker">
              <span>{album}</span>
              <ChevronDown />
              <select
                aria-label="Album"
                value={cfg.album}
                onChange={(e) => p.apply({ ...cfg, album: e.target.value })}
              >
                {p.albums.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="meta">
              {live ? (
                <>
                  {d.report.paused ? "Paused · " : ""}
                  {count} {count === 1 ? "photo" : "photos"} · {cfg.order}
                </>
              ) : d.seen ? (
                "Last seen " +
                new Date(d.seen).toLocaleString([], {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              ) : (
                "Waiting for TV"
              )}
            </div>
            <div className="controls" role="group" aria-label="Playback">
              {controls.map(([a, Icon], i) => (
                <Button
                  key={a}
                  className={i === 2 ? "primary" : ""}
                  title={a}
                  disabled={!live || pending}
                  onClick={async () => {
                    wait(true);
                    try {
                      await api("devices/" + d.id + "/commands", { action: a });
                      notify("Sent to " + d.name);
                    } finally {
                      wait(false);
                    }
                  }}
                >
                  <Icon fill={i > 0 && i < 4 ? "currentColor" : "none"} />
                </Button>
              ))}
            </div>
            {!live && (
              <p className="offline">
                Open AmbientOS on your TV to use the remote.
              </p>
            )}
            <div className="list">
              <LinkRow onClick={() => p.nav(2)}>
                <Palette />
                Theme<span>{cfg.theme}</span>
              </LinkRow>
              <LinkRow onClick={() => p.nav(2, "Photos & motion")}>
                <Clock3 />
                Slideshow
                <span>
                  {cfg.duration}s · {cfg.transition}
                </span>
              </LinkRow>
              <label className="linkrow">
                <Moon />
                Night clock
                <input
                  type="checkbox"
                  checked={cfg.theme === "Night Clock"}
                  onChange={(e) => {
                    if (e.target.checked) remember(cfg.theme);
                    void p.apply({
                      ...cfg,
                      theme: e.target.checked ? "Night Clock" : previousTheme,
                    });
                  }}
                />
              </label>
            </div>
          </div>
        ) : (
          <div className="empty">
            <h1>Connect your TV</h1>
            <p>
              Open AmbientOS on your TV, then enter the eight digits on screen.
            </p>
            <Button className="primary" onClick={p.pair}>
              <Plus /> Pair TV
            </Button>
            <a href="/tv/" target="_blank" rel="noreferrer">
              Open simulator <ArrowUpRight />
            </a>
          </div>
        )}
      </div>
      {expanded && (
        <Modal
          title={live ? "Display preview" : "Last preview"}
          close={() => set(false)}
        >
          <Preview config={cfg} photo={p.photo} still={d?.report.paused} live />
        </Modal>
      )}
    </>
  );
}
async function signOut() {
  await api("logout", {});
  location.replace("/");
}
function ConnectTV({
  email,
  connected,
}: {
  email: string;
  connected: (id: string) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, fail] = useState("");
  return (
    <form
      className="connectTV"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        fail("");
        try {
          const result = await api<{ id: string }>("join", {
            code: new FormData(e.currentTarget).get("code"),
          });
          await connected(result.id);
        } catch (e) {
          fail((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      <small>{email}</small>
      <p>
        {joinCode() ? (
          "Check that this code matches your TV."
        ) : (
          <>
            In AmbientOS on the TV, press <strong>↓ Down</strong> and choose{" "}
            <strong>Add device</strong>.
          </>
        )}
      </p>
      <input
        aria-label="TV code"
        placeholder="8-digit code"
        name="code"
        inputMode="numeric"
        autoComplete="off"
        maxLength={8}
        pattern="[0-9]{8}"
        defaultValue={joinCode()}
        required
      />
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        {busy ? "Connecting…" : "Connect TV"}
      </button>
      <small>
        This account can control this TV and add or remove photos for everyone
        in the shared library.
      </small>
    </form>
  );
}
function Members({ devices, close }: { devices: Device[]; close: () => void }) {
  const [members, setMembers] =
    useState<{ id: string; email: string; device: string }[]>();
  async function refresh() {
    setMembers(await api("members"));
  }
  useEffect(() => {
    void refresh();
  }, []);
  return (
    <Modal title="Family access" close={close}>
      <p>
        On the TV, press Down and choose Add device to share controls and
        photos.
      </p>
      {!members ? (
        <p>Loading…</p>
      ) : members.length === 0 ? (
        <p>No family accounts paired yet.</p>
      ) : (
        members.map((m) => (
          <div className="memberRow" key={m.id}>
            <div>
              <strong>{m.email}</strong>
              <br />
              <small>{devices.find((d) => d.id === m.device)?.name}</small>
            </div>
            <button
              className="danger"
              onClick={async () => {
                if (confirm("Remove this account’s access to this TV?")) {
                  await api("members/" + m.id, undefined, "DELETE");
                  await refresh();
                }
              }}
            >
              Remove
            </button>
          </div>
        ))
      )}
    </Modal>
  );
}
function App() {
  const [controller, identify] = useState<string | null>(null),
    [members, showMembers] = useState(false);
  const [devices, set] = useState<Device[]>(),
    [ready, done] = useState(false),
    [page, setPage] = useState(0),
    [section, setSection] = useState(""),
    [id, pick] = useState(localStorage.displayId || ""),
    [account, showAccount] = useState(false),
    [pair, show] = useState(!!pairingCode());
  function closePair() {
    show(false);
    if (pairingCode()) history.replaceState(null, "", "/");
  }
  const [photos, images] = useState<Photo[]>([]),
    [sources, connect] = useState<Source[]>([]),
    [r2, storage] = useState(false),
    [collections, group] = useState<Collection[]>([]);
  const [toast, message] = useState(""),
    [light, toggle] = useState(localStorage.light !== "false");
  function nav(i: number, nextSection = "") {
    setPage(i);
    setSection(nextSection);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    if (id) localStorage.displayId = id;
  }, [id]);
  const reload = async () => {
    const [c, s] = await Promise.all([
      api<Collection[]>("collections"),
      api<{ sources: Source[]; r2: boolean }>("providers"),
    ]);
    group(c);
    connect(s.sources);
    storage(s.r2);
    const all: Photo[] = [];
    let after = "";
    do {
      const data = await api<{ photos: Photo[]; after: string }>(
        "library?after=" + encodeURIComponent(after),
      );
      all.push(...data.photos);
      after = data.after;
    } while (after && all.length < 20000);
    images(all);
  };
  const libraryStamp = useRef("");
  const requestNo = useRef(0);
  const refreshDevices = async (
    force = false,
    afterLogin = false,
    watch = "",
    signal?: AbortSignal,
  ) => {
    const ticket = ++requestNo.current;
    const { devices: list, controller: email } = await api<{
      devices: Device[];
      controller: string | null;
    }>("devices?studio=1" + watch, undefined, "GET", signal);
    if (signal?.aborted || requestNo.current !== ticket) return;
    identify(email);
    if (afterLogin) {
      nav(0);
      show(!list.length || !!pairingCode());
    }
    set(list);
    if (email && !list.length) {
      libraryStamp.current = "";
      images([]);
      group([]);
      connect([]);
      storage(false);
      return;
    }
    const stamp = list.map((tv) => tv.id + ":" + tv.libraryVersion).join(",");
    if (force || stamp !== libraryStamp.current) {
      await reload();
      libraryStamp.current = stamp;
    }
  };
  const load = () => refreshDevices(true);
  useEffect(() => {
    const out = () => {
      requestNo.current++;
      set(undefined);
      identify(null);
      showMembers(false);
      showAccount(false);
      show(false);
      images([]);
      connect([]);
      group([]);
    };
    const error = (e: PromiseRejectionEvent) => {
      e.preventDefault();
      message(e.reason?.message || "Unable to connect");
    };
    const onToast = (e: Event) => message((e as CustomEvent).detail);
    window.addEventListener("signed-out", out);
    window.addEventListener("unhandledrejection", error);
    window.addEventListener("toast", onToast);
    void load()
      .catch(() => {})
      .finally(() => done(true));
    return () => {
      window.removeEventListener("signed-out", out);
      window.removeEventListener("unhandledrejection", error);
      window.removeEventListener("toast", onToast);
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("light", light);
    localStorage.light = String(light);
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", light ? "#f7f8f5" : "#121615");
  }, [light]);
  useEffect(() => {
    const t = setTimeout(() => message(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  const signed = !!devices;
  const selected = devices?.find((v) => v.id === id) || devices?.[0];
  const watchId =
    (page === 0 || page === 2) && selected && online(selected)
      ? selected.id
      : "";
  const latestSeen = useRef(0);
  latestSeen.current = selected?.seen || 0;
  useEffect(() => {
    if (!signed) return;
    let timer = 0,
      active: AbortController | undefined,
      closed = false;
    const refresh = async (immediate = false) => {
      if (closed || document.hidden) return;
      const controller = new AbortController();
      active = controller;
      const start = Date.now();
      let delay = 8000;
      const watch =
        watchId && !immediate && latestSeen.current
          ? "&watch=" +
            encodeURIComponent(watchId) +
            "&since=" +
            latestSeen.current
          : "";
      const deadline = window.setTimeout(() => controller.abort(), 14000);
      try {
        await refreshDevices(false, false, watch, controller.signal);
        // Keep one wait open at a time. Throttle early returns from old servers.
        if (watchId) delay = Math.max(100, 700 - (Date.now() - start));
      } catch {
        if (!controller.signal.aborted) message("Studio offline");
      } finally {
        clearTimeout(deadline);
        if (!closed && !document.hidden && active === controller)
          timer = window.setTimeout(() => void refresh(), delay);
      }
    };
    const onVisibility = () => {
      clearTimeout(timer);
      active?.abort();
      if (!document.hidden) void refresh(true);
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (watchId) void refresh();
    else timer = window.setTimeout(() => void refresh(), 8000);
    return () => {
      closed = true;
      clearTimeout(timer);
      active?.abort();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [signed, watchId, page]);
  if (!ready)
    return (
      <div className="loading">
        <Logo />
      </div>
    );
  if (!devices) return <SignIn load={() => refreshDevices(true, true)} />;
  const connected = async (deviceId: string) => {
    pick(deviceId);
    closePair();
    nav(0);
    await load();
  };
  if (controller && !devices.length)
    return (
      <div className="login">
        <div className="art" aria-hidden="true" />
        <div className="signin">
          <Logo />
          <div>
            <h1>Pair your TV</h1>
            <ConnectTV email={controller} connected={connected} />
          </div>
          <Button className="text" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    );
  const d = selected,
    photo =
      d && photos.length
        ? (photos.find((p) => p.id === d.report.photo) ?? null)
        : photos[0];
  const albums = [
    { id: "", name: "All photos" },
    { id: "favorites", name: "Favorites" },
    ...sources,
    ...collections.filter((c) => c.kind === "album"),
  ];
  const apply = async (
    config: Config,
    name = d?.name,
    target = d?.id,
    version = devices.find((v) => v.id === target)?.version,
  ) => {
    try {
      await api("devices/" + target, { name, config, version });
    } finally {
      await refreshDevices();
    }
    notify("Saved · syncs at next check-in");
  };
  const props = {
    family: !!controller,
    device: d,
    devices,
    photo,
    photos,
    albums,
    apply,
    reload,
    collections,
    sources,
    r2,
  };
  const usage = devices.reduce(
    (n, x) => n + estimate(1, 24, x.config.poll, x.config.duration),
    0,
  );
  return (
    <div className="shell">
      <aside>
        <Logo />
        <nav>
          {pages.map((s, i) => {
            const Icon = icons[i];
            return (
              <Button
                aria-current={page === i ? "page" : undefined}
                className={page === i ? "active" : ""}
                key={s}
                onClick={() => {
                  nav(i);
                }}
              >
                <Icon />
                {s}
              </Button>
            );
          })}
        </nav>
        <footer>
          {!controller && (
            <a href="/tv/" target="_blank" rel="noreferrer">
              <Monitor />
              TV simulator <ArrowUpRight />
            </a>
          )}
          <Button
            onClick={async () => {
              await api("logout", {});
              location.assign("/");
            }}
          >
            <LogOut />
            Sign out
          </Button>
        </footer>
      </aside>
      <main className={"page-" + page}>
        {page !== 1 && (
          <header>
            {page === 0 ? <Logo /> : <h1>{pages[page]}</h1>}
            {d && (page === 0 || page === 2) && (
              <label
                className="target"
                title={online(d) ? "Online" : "Offline"}
              >
                <span
                  className={"dot " + (online(d) ? "on" : "")}
                  aria-label={online(d) ? "Online" : "Offline"}
                />
                <span>{d.name}</span>
                {devices.length > 1 && <ChevronDown />}
                <select
                  aria-label="Display"
                  value={d.id}
                  disabled={devices.length === 1}
                  onChange={(e) => pick(e.target.value)}
                >
                  {devices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </header>
        )}
        {page === 0 ? (
          <Home key={d?.id} {...props} nav={nav} pair={() => show(true)} />
        ) : page === 1 ? (
          <Photos {...props} />
        ) : page === 2 ? (
          <Editor key={d?.id} {...props} section={section} />
        ) : (
          <>
            <h2 className="sectionLabel">Displays</h2>
            <div className="list devices">
              {devices.map((v) => (
                <details key={v.id}>
                  <summary>
                    <Monitor />
                    {v.name}
                    <span className="deviceState">
                      {online(v) ? "Online" : "Offline"}
                    </span>
                  </summary>

                  <p>
                    Last report ·{" "}
                    {v.seen
                      ? new Date(v.seen).toLocaleString()
                      : "Waiting for TV"}
                  </p>
                  {!controller && (
                    <div className="actions">
                      <button
                        onClick={() => {
                          const name = prompt("Device name", v.name);
                          if (name) void apply(v.config, name, v.id);
                        }}
                      >
                        Rename
                      </button>
                      <a
                        download="diagnostics.json"
                        href={
                          "data:application/json;charset=utf-8," +
                          encodeURIComponent(JSON.stringify(v.report, null, 2))
                        }
                      >
                        <Download />
                        Diagnostics
                      </a>
                      <button
                        onClick={async () => {
                          if (confirm("Revoke and remove " + v.name + "?")) {
                            await api("devices/" + v.id, undefined, "DELETE");
                            await load();
                          }
                        }}
                      >
                        Revoke
                      </button>
                    </div>
                  )}
                </details>
              ))}
              <LinkRow onClick={() => show(true)}>
                <Plus />
                Pair TV
              </LinkRow>
              {!controller && (
                <LinkRow onClick={() => showMembers(true)}>
                  <CircleUserRound />
                  Family access
                </LinkRow>
              )}
            </div>
            <h2 className="sectionLabel">Preferences</h2>
            <div className="list">
              <label className="linkrow">
                <Sun />
                Dark mode
                <input
                  aria-label="Dark mode"
                  type="checkbox"
                  checked={!light}
                  onChange={() => toggle(!light)}
                />
              </label>
              {d && (
                <LinkRow onClick={() => nav(2, "Schedule & power")}>
                  <Moon />
                  Schedule & power
                </LinkRow>
              )}
              {!controller && (
                <LinkRow onClick={() => nav(2, "Presets")}>
                  <Palette />
                  Saved presets
                </LinkRow>
              )}
            </div>
            <h2 className="sectionLabel">Studio</h2>
            <div className="list">
              {controller ? (
                <p className="familyEmail">{controller}</p>
              ) : (
                <>
                  <LinkRow onClick={() => showAccount(true)}>
                    <CircleUserRound />
                    Google account
                  </LinkRow>
                  <a
                    className="linkrow"
                    href="/tv/"
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Monitor />
                    TV simulator
                    <ArrowUpRight />
                  </a>
                  <details className="usage">
                    <summary>
                      <Clock3 />
                      Cloud usage
                    </summary>
                    <p>
                      About {usage.toLocaleString()} display requests per day if
                      playback runs for 24 hours, before Studio and retries.{" "}
                      {usage > 75000
                        ? "Near the free tier limit. Increase polling and slide intervals."
                        : ""}
                    </p>
                  </details>
                </>
              )}
              <Button
                className="linkrow"
                onClick={async () => {
                  await api("logout", {});
                  location.assign("/");
                }}
              >
                <LogOut />
                Sign out
              </Button>
            </div>
          </>
        )}
      </main>
      {account && <Account close={() => showAccount(false)} />}
      {members && !controller && (
        <Members devices={devices} close={() => showMembers(false)} />
      )}
      {pair && controller ? (
        <Modal title="Pair your TV" close={closePair}>
          <ConnectTV email={controller} connected={connected} />
        </Modal>
      ) : pair && joinCode() ? (
        <Modal title="Family access" close={closePair}>
          <p>
            You’re already signed in as the owner. Sign in with the family
            member’s Gmail account on their device to share this TV.
          </p>
        </Modal>
      ) : (
        pair && (
          <Modal title="Pair your TV" close={closePair}>
            <p>
              {pairingCode()
                ? "Check that these eight digits match the code on your TV."
                : "Open AmbientOS on your TV and enter the eight digits shown there."}
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const { id } = await api<{ id: string }>(
                  "approve",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
                pick(id);
                closePair();
                nav(0);
                await load();
              }}
            >
              <input
                required
                aria-label="Pairing code"
                name="code"
                placeholder="Pairing code"
                inputMode="numeric"
                pattern="[0-9]{8}"
                defaultValue={pairingCode()}
              />
              <input
                name="name"
                aria-label="Device name"
                required
                defaultValue="Living Room"
              />
              <button className="primary">Approve pairing</button>
            </form>
          </Modal>
        )
      )}
      {toast && (
        <div
          popover="manual"
          ref={(el) => {
            if (el?.showPopover && !el.matches(":popover-open"))
              el.showPopover();
          }}
          role="status"
          className="toast"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator)
  void navigator.serviceWorker.register("/sw.js");
