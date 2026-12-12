import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ButtonHTMLAttributes,
} from "react";
import { X, ChevronRight } from "lucide-react";
import {
  type Config,
  type Photo,
  type Weather,
  type Collection,
  type Device,
} from "../../../packages/core/model";
import { render } from "../../../packages/core/display";
export async function api<T = unknown>(
  path: string,
  data?: unknown,
  method = data ? "POST" : "GET",
  signal?: AbortSignal,
): Promise<T> {
  const form = data instanceof FormData;
  const res = await fetch("/api/v1/" + path, {
    method,
    signal,
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? data : JSON.stringify(data),
  });
  const json = await res.json();
  if (!res.ok) {
    if (
      res.status === 401 &&
      !["login", "google/link", "google/login"].includes(path)
    )
      window.dispatchEvent(new Event("signed-out"));
    throw Error(json.error || "Request failed");
  }
  return json;
}
export const notify = (s: string) =>
  window.dispatchEvent(new CustomEvent("toast", { detail: s }));
export function Button({
  title,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button title={title} aria-label={title} {...props}>
      {children}
    </button>
  );
}
export function Logo() {
  return (
    <div className="logo">
      <svg width="34" height="34" viewBox="0 0 36 36" fill="currentColor">
        <path d="M2 21a16 16 0 1 1 32 0L22 9l-8 9-4-4zM2 26l8-8 4 4 8-9 12 13H2ZM6 29h24l-4 3H10z" />
      </svg>
      AmbientOS
    </div>
  );
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current!.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <Button title="Close" onClick={close}>
          <X />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
type PreviewProps = {
  config: Config;
  photo: Photo;
  still?: boolean;
  live?: boolean;
  compact?: boolean;
};
export function Preview({
  photo,
  ...props
}: Omit<PreviewProps, "photo"> & { photo?: Photo | null }) {
  if (!photo)
    return (
      <div className="preview waiting">
        <small>
          {photo === null ? "Waiting for TV photo…" : "Add photos in Photos"}
        </small>
      </div>
    );
  return <PhotoPreview {...props} photo={photo} />;
}
function PhotoPreview({
  config,
  photo,
  still = true,
  live = false,
  compact = false,
}: PreviewProps) {
  const ref = useRef<HTMLDivElement>(null),
    engine = useRef<ReturnType<typeof render> | null>(null);
  const [fallback, setFallback] = useState(false);
  useEffect(() => {
    engine.current = render(ref.current!);
    return () => engine.current?.destroy();
  }, []);
  useEffect(() => {
    engine.current?.configure(
      live ? { ...config, speed: Math.min(0.25, config.speed) } : config,
    );
    engine.current?.pause(still);
  }, [config, still, live]);
  useEffect(() => {
    let active = true;
    const url = src(photo, !compact);
    setFallback(false);
    const show = async () => {
      try {
        await engine.current?.show(photo, url, photo.mask);
      } catch {
        if (!active) return;
        if (url === photo.thumb && photo.src !== url) {
          try {
            await engine.current?.show(photo, photo.src, photo.mask);
            return;
          } catch {
            /* Keep the last decoded image. */
          }
        }
        if (active) setFallback(true);
      }
    };
    void show();
    return () => {
      active = false;
    };
  }, [photo.id, photo.src, photo.thumb, photo.mask, compact]);
  useEffect(() => {
    let mounted = true;
    const timer = setTimeout(() => {
      if (config.weather)
        api<Weather>(
          "weather?lat=" +
            config.lat +
            "&lon=" +
            config.lon +
            "&unit=" +
            (config.fahrenheit ? "fahrenheit" : "celsius"),
        )
          .then((w) => {
            if (mounted) engine.current?.status(w, true);
          })
          .catch(() => {});
    }, 600);
    return () => {
      mounted = false;
      clearTimeout(timer);
    };
  }, [config.weather, config.lat, config.lon, config.fahrenheit]);
  return (
    <div className="preview">
      <div ref={ref} />
      {fallback && <small>Preview unavailable</small>}
    </div>
  );
}
export function LinkRow({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="linkrow" onClick={onClick}>
      {children}
      <ChevronRight />
    </button>
  );
}
export const src = (p: Photo, large = false) => (!large && p.thumb) || p.src;
export function online(d: Device) {
  return (
    !!d.report.visible &&
    Date.now() - d.seen < Math.max(100000, d.config.poll * 2200)
  );
}
export type Album = { id: string; name: string };
export interface Props {
  family?: boolean;
  devices: Device[];
  device?: Device;
  photo: Photo | null | undefined;
  photos: Photo[];
  collections: Collection[];
  albums: Album[];
  reload: () => Promise<void>;
  apply: (
    cfg: Config,
    name?: string,
    id?: string,
    version?: number,
  ) => Promise<void>;
}
