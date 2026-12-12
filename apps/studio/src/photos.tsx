import { useRef, useState } from "react";
import {
  Check,
  Heart,
  Plus,
  Ellipsis,
  Search,
  ChevronDown,
  FolderPlus,
  ArrowDownUp,
  Pencil,
  X,
  RefreshCw,
  Trash,
  Upload,
  Cloud,
} from "lucide-react";
import {
  defaults,
  type Photo,
  type Source,
} from "../../../packages/core/model";
import { api, Button, Modal, LinkRow, notify, src, type Props } from "./ui";
import { playlist } from "../../../packages/core/engine";
async function optimize(file: File, quality: number, mime: string) {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const make = async (w: number, h: number, q: number) => {
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, w / img.width, h / img.height);
      canvas.width = Math.max(1, img.width * scale);
      canvas.height = Math.max(1, img.height * scale);
      canvas
        .getContext("2d")!
        .drawImage(img, 0, 0, canvas.width, canvas.height);
      return new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(Error("Cannot encode photo"))),
          mime,
          q,
        ),
      );
    };
    const form = new FormData();
    form.append("photo", await make(1920, 1080, quality), file.name);
    form.append("thumb", await make(400, 240, 0.72), "thumbnail");
    return form;
  } finally {
    img.close();
  }
}
export type LibraryProps = Props & { sources: Source[]; r2: boolean };
export function Photos(p: LibraryProps) {
  const chooser = useRef<HTMLInputElement>(null);
  const drives = p.sources.filter((s) => s.kind === "drive");
  const [syncing, setSyncing] = useState(false);
  const [page, setPage] = useState(0);
  const [picking, setPicking] = useState(false),
    [finding, setFinding] = useState(false);
  function endSelection() {
    select([]);
    setPicking(false);
    modal("");
  }
  function togglePick(id: string) {
    select((prev) =>
      prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id],
    );
  }
  function goPage(i: number) {
    setPage(i);
    window.scrollTo(0, 0);
  }

  const [query, search] = useState(""),
    [selected, select] = useState<string[]>([]),
    [album, filter] = useState(""),
    [sort, order] = useState("Recent");
  const [view, open] = useState<Photo>(),
    [removal, confirmRemoval] = useState<Photo[]>([]),
    [removing, setRemoving] = useState(false),
    [problem, setProblem] = useState(""),
    [dialog, modal] = useState(""),
    [progress, setProgress] = useState(""),
    [quality, setQ] = useState(0.84),
    [mime, format] = useState("image/jpeg"),
    [destination, dest] = useState("direct");
  const collection = p.collections.find((c) => c.id === album),
    ids = collection?.data as string[] | undefined;
  const filtered = playlist(
    p.photos,
    { ...defaults, album, orientation: "All" },
    ids,
  )
    .filter((a) => a.title.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) =>
      sort === "Title"
        ? a.title.localeCompare(b.title)
        : (b.updated || "").localeCompare(a.updated || ""),
    );
  const pages = Math.ceil(filtered.length / 60);
  const current = Math.max(0, Math.min(page, pages - 1));
  async function syncDrive(source: Source) {
    if (syncing || progress) return;
    modal("");
    setSyncing(true);
    try {
      const { count } = await api<{ count: number }>(
        "providers/" + source.id,
        {},
      );
      await p.reload();
      endSelection();
      search("");
      setPage(0);
      filter(source.id);
      notify("Drive synced · " + count + (count === 1 ? " photo" : " photos"));
    } finally {
      setSyncing(false);
    }
  }
  async function upload(files: FileList | null, target = destination) {
    if (!files?.length || progress || syncing) return;
    const selectedFiles = Array.from(files);
    const albumToUpdate = p.family ? undefined : collection;
    const added: string[] = [];
    try {
      for (const file of selectedFiles) {
        setProgress(
          "Uploading " + (added.length + 1) + " of " + selectedFiles.length,
        );
        const data = await optimize(file, quality, mime);
        data.append("destination", target);
        const result = await api<{ id: string }>("upload", data);
        added.push(result.id);
      }
      if (albumToUpdate)
        await api("collections", {
          ...albumToUpdate,
          data: Array.from(new Set([...(ids || []), ...added])),
        });
      setPage(0);
      search("");
      endSelection();
      filter(albumToUpdate ? album : target);
      modal("");
      notify("Upload complete. Duplicates skipped.");
    } finally {
      setProgress("");
      await p.reload();
    }
  }
  async function saveAlbum(create: boolean, replace = false) {
    const name = prompt("Album name", create ? "" : collection?.name);
    if (name) {
      const { id } = await api<{ id: string }>("collections", {
        name,
        kind: "album",
        data: create || replace ? selected : ids || [],
        id: create ? undefined : collection?.id,
      });
      endSelection();
      await p.reload();
      setPage(0);
      search("");
      filter(id);
    }
  }
  const chosen = p.photos.filter((photo) => selected.includes(photo.id));
  const uploads = removal.filter((photo) =>
    ["direct", "r2"].includes(photo.source),
  ).length;
  const countLabel =
    removal.length === 1 ? "1 photo" : removal.length + " photos";
  function reviewRemoval(photos: Photo[]) {
    open(undefined);
    setProblem("");
    confirmRemoval(photos);
  }
  async function remove() {
    if (removing) return;
    setRemoving(true);
    setProblem("");
    try {
      const result = await api<{ removed: number }>("library/remove", {
        ids: removal.map((photo) => photo.id),
      });
      endSelection();
      confirmRemoval([]);
      notify(
        result.removed === 1
          ? "Photo removed"
          : result.removed + " photos removed",
      );
    } catch (error) {
      setProblem(
        error instanceof Error ? error.message : "Could not remove photos",
      );
      return;
    } finally {
      setRemoving(false);
    }
    await p.reload();
  }
  async function change(photo: Photo, fields: unknown) {
    await api("photos/" + photo.id, fields);
    open(undefined);
    await p.reload();
  }
  return (
    <>
      <header>
        <h1>Photos</h1>
        <div className="tools">
          <Button
            title={finding ? "Close search" : "Search photos"}
            className="iconButton"
            onClick={() => {
              if (finding) {
                search("");
                setPage(0);
              }
              setFinding(!finding);
            }}
          >
            {finding ? <X /> : <Search />}
          </Button>
          {!p.family && (
            <>
              <Button
                title="Library options"
                className="iconButton"
                disabled={!!progress || syncing}
                onClick={() => modal("Library options")}
              >
                <Ellipsis />
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="photoActions">
        <Button
          className="primary"
          disabled={!!progress || syncing}
          onClick={() => chooser.current?.click()}
        >
          <Plus />
          Add photos
        </Button>
        <input
          ref={chooser}
          hidden
          type="file"
          multiple
          accept="image/*"
          aria-label="Choose photos"
          onChange={(e) => {
            void upload(e.currentTarget.files, "direct");
            e.currentTarget.value = "";
          }}
        />
        <Button
          disabled={!!progress || syncing || !drives.length}
          onClick={() =>
            drives.length === 1 ? syncDrive(drives[0]) : modal("Sync Drive")
          }
        >
          <RefreshCw />
          {syncing ? "Syncing…" : "Sync Drive"}
        </Button>
      </div>
      {progress && !dialog && <small role="status">{progress}</small>}
      {!drives.length && (
        <small>
          {p.family
            ? "The owner can connect a Drive folder."
            : "Connect Drive in Library options → Photo sources."}
        </small>
      )}
      {finding && (
        <div className="searchBar">
          <input
            autoFocus
            placeholder="Search photos"
            type="search"
            value={query}
            onChange={(e) => {
              setPage(0);
              search(e.target.value);
            }}
          />
        </div>
      )}
      <div className="row libraryBar">
        <label className="albumPicker">
          <span>
            {p.albums.find((a) => a.id === album)?.name || "All photos"}
          </span>
          <ChevronDown />
          <select
            aria-label="Filter album"
            value={album}
            onChange={(e) => {
              setPage(0);
              filter(e.target.value);
            }}
          >
            {p.albums.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <small>{filtered.length}</small>
        <button
          className="text"
          onClick={() => (picking ? endSelection() : setPicking(true))}
        >
          {picking ? "Done" : "Select"}
        </button>
        <label className="sortPicker">
          <ArrowDownUp />
          <select
            aria-label="Sort"
            value={sort}
            onChange={(e) => {
              setPage(0);
              order(e.target.value);
            }}
          >
            <option>Recent</option>
            <option>Title</option>
          </select>
        </label>
      </div>
      {picking && (
        <div className="row selections">
          <button
            className="text"
            disabled={!selected.length}
            onClick={() => select([])}
          >
            {selected.length
              ? "Clear (" + selected.length + ")"
              : "Select photos"}
          </button>
          {!p.family && (
            <button
              className="primary"
              disabled={!selected.length}
              onClick={() => modal("Add to album")}
            >
              Add to album
            </button>
          )}
          <button
            className="danger"
            disabled={
              !chosen.length ||
              chosen.length > 100 ||
              chosen.length !== selected.length
            }
            onClick={() => reviewRemoval(chosen)}
          >
            <Trash size={17} /> Remove
          </button>
          {chosen.length > 100 && (
            <small>Remove up to 100 photos at a time.</small>
          )}
          {chosen.length !== selected.length && (
            <small>
              The library changed. Clear your selection and try again.
            </small>
          )}
        </div>
      )}
      <div className="gallery library">
        {filtered.slice(current * 60, current * 60 + 60).map((a) => (
          <button
            key={a.id}
            aria-label={(picking ? "Select " : "") + a.title}
            aria-pressed={picking ? selected.includes(a.id) : undefined}
            onClick={() => (picking ? togglePick(a.id) : open(a))}
          >
            <img loading="lazy" alt={a.title} src={src(a)} />
            {a.favorite && <Heart className="favorite" fill="currentColor" />}
            {picking && (
              <span className="pick">
                {selected.includes(a.id) && <Check />}
              </span>
            )}
          </button>
        ))}
      </div>
      {pages > 1 && (
        <div className="row">
          <Button disabled={!current} onClick={() => goPage(current - 1)}>
            Previous
          </Button>
          <span>
            {current + 1} / {pages}
          </span>
          <Button
            disabled={current === pages - 1}
            onClick={() => goPage(current + 1)}
          >
            Next
          </Button>
        </div>
      )}
      {!filtered.length && (
        <p>No matching photos. Try another album or upload photos.</p>
      )}
      {view && (
        <Modal title={view.title} close={() => open(undefined)}>
          <img className="large" src={src(view, true)} alt={view.title} />
          <p>
            {p.albums.find((a) => a.id === view.source)?.name} ·{" "}
            {view.width || "—"} × {view.height || "—"}
          </p>
          {!p.family && view.source === "direct" && (
            <>
              <label className="field">
                Lock Screen and Depth Clock foreground
                <input
                  type="file"
                  accept="image/png"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const form = new FormData();
                    form.append("mask", file);
                    await api("foreground/" + view.id, form);
                    open(undefined);
                    await p.reload();
                  }}
                />
              </label>
              <p>Choose a transparent PNG matching this photo, under 950 KB.</p>
              {view.mask && (
                <button
                  onClick={async () => {
                    await api("foreground/" + view.id, undefined, "DELETE");
                    open(undefined);
                    await p.reload();
                  }}
                >
                  Remove foreground
                </button>
              )}
            </>
          )}
          {!p.family && (
            <div className="actions">
              <Button
                title="Favorite"
                onClick={() => change(view, { favorite: !view.favorite })}
              >
                <Heart fill={view.favorite ? "currentColor" : "none"} />
              </Button>
              {["direct", "r2"].includes(view.source) && (
                <>
                  <Button
                    onClick={() => {
                      const title = prompt("Photo title", view.title);
                      if (title) void change(view, { title });
                    }}
                  >
                    Rename
                  </Button>
                  <Button
                    onClick={() => {
                      const weight = Number(
                        prompt("Weight from 1 to 100", "1"),
                      );
                      if (weight) void change(view, { weight });
                    }}
                  >
                    Weight
                  </Button>
                </>
              )}
            </div>
          )}
          <button className="danger" onClick={() => reviewRemoval([view])}>
            <Trash size={18} /> Remove photo
          </button>
        </Modal>
      )}
      {removal.length > 0 && (
        <Modal
          title={"Remove " + countLabel + "?"}
          close={() => {
            if (!removing) confirmRemoval([]);
          }}
        >
          <div className="removalStrip">
            {removal.slice(0, 5).map((photo) => (
              <img key={photo.id} alt={photo.title} src={src(photo)} />
            ))}
            {removal.length > 5 && <small>+{removal.length - 5}</small>}
          </div>
          <p>
            This removes the selection from the shared library, all albums and
            every paired TV.
          </p>
          {uploads > 0 && (
            <p>
              <strong>
                {uploads === 1
                  ? "One upload will be permanently deleted."
                  : uploads + " uploads will be permanently deleted."}
              </strong>{" "}
              This can’t be undone.
            </p>
          )}
          {uploads < removal.length && (
            <p>
              Originals stay in Drive or their source folder. Sync will skip
              these photos in the future.
            </p>
          )}
          {problem && <p role="alert">{problem}</p>}
          <div className="actions removeActions">
            <button disabled={removing} onClick={() => confirmRemoval([])}>
              Cancel
            </button>
            <button
              className="confirmRemove"
              disabled={removing}
              onClick={remove}
            >
              {removing ? "Removing…" : "Remove " + countLabel}
            </button>
          </div>
        </Modal>
      )}
      {dialog && (
        <Modal title={dialog} close={() => modal("")}>
          {dialog === "Sync Drive" ? (
            <>
              <p>Choose a folder to sync.</p>
              {drives.map((s) => (
                <LinkRow key={s.id} onClick={() => void syncDrive(s)}>
                  <Cloud />
                  {s.name}
                </LinkRow>
              ))}
            </>
          ) : dialog === "Library options" ? (
            <>
              <LinkRow onClick={() => modal("Upload photos")}>
                <Upload />
                Upload options
              </LinkRow>
              <LinkRow onClick={() => modal("Photo sources")}>
                <Cloud />
                Photo sources
              </LinkRow>
              <LinkRow onClick={() => saveAlbum(true)}>
                <FolderPlus />
                New album
              </LinkRow>
              {collection && (
                <>
                  <LinkRow onClick={() => saveAlbum(false)}>
                    <Pencil />
                    Rename album
                  </LinkRow>
                  <Button
                    className="linkrow danger"
                    onClick={async () => {
                      if (
                        confirm(
                          "Delete album? Original photos stay in the library.",
                        )
                      ) {
                        await api("collections/" + album, undefined, "DELETE");
                        filter("");
                        endSelection();
                        await p.reload();
                      }
                    }}
                  >
                    <Trash /> Delete album
                  </Button>
                </>
              )}
            </>
          ) : dialog === "Add to album" ? (
            <>
              <LinkRow onClick={() => saveAlbum(true)}>
                <FolderPlus />
                New album
              </LinkRow>
              {p.collections
                .filter((c) => c.kind === "album")
                .map((c) => (
                  <button
                    className="linkrow"
                    key={c.id}
                    onClick={async () => {
                      await api("collections", {
                        ...c,
                        data: Array.from(
                          new Set([...(c.data as string[]), ...selected]),
                        ),
                      });
                      endSelection();
                      await p.reload();
                    }}
                  >
                    <Plus /> {c.name}
                  </button>
                ))}

              {collection && (
                <LinkRow onClick={() => saveAlbum(false, true)}>
                  <RefreshCw />
                  Replace album selection
                </LinkRow>
              )}
            </>
          ) : dialog === "Photo sources" ? (
            <Sources {...p} />
          ) : (
            <>
              <p>
                Resize to 1920 × 1080 and remove metadata.{" "}
                {collection
                  ? "Adding to " + collection.name
                  : "Choose an album in Photos before uploading to assign it."}
              </p>
              <label className="field">
                Destination
                <select
                  value={destination}
                  onChange={(e) => dest(e.target.value)}
                >
                  <option value="direct">Uploads</option>
                  {p.r2 && <option value="r2">R2 (metered)</option>}
                </select>
              </label>
              <label className="field">
                Format
                <select value={mime} onChange={(e) => format(e.target.value)}>
                  <option value="image/jpeg">JPEG</option>
                  <option value="image/webp">WebP</option>
                </select>
              </label>
              <label className="field">
                Quality {Math.round(quality * 100)}%
                <input
                  type="range"
                  min=".5"
                  max=".95"
                  step=".01"
                  value={quality}
                  onChange={(e) => setQ(+e.target.value)}
                />
              </label>
              <label
                className="drop"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void upload(e.dataTransfer.files);
                }}
              >
                {progress || "Drop photos or choose files"}
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  disabled={!!progress}
                  onChange={(e) => upload(e.target.files)}
                />
              </label>
            </>
          )}
        </Modal>
      )}
    </>
  );
}
function Sources(p: LibraryProps) {
  const [kind, set] = useState("drive");
  return (
    <>
      {p.sources.map((s) => (
        <div className="card" key={s.id}>
          <b>{s.name}</b> · {s.kind} ·{" "}
          {p.photos.filter((a) => a.source === s.id).length} photos
          {["custom", "drive"].includes(s.kind) && (
            <>
              <p>
                {s.error || new Date(s.synced).toLocaleString()} · every{" "}
                {s.options.interval} min
              </p>
              <div className="actions">
                <Button
                  onClick={async () => {
                    try {
                      await api("providers/" + s.id, {});
                      notify("Source updated");
                    } finally {
                      await p.reload();
                    }
                  }}
                >
                  <RefreshCw />
                  Test & sync
                </Button>
                <Button
                  onClick={async () => {
                    if (confirm("Remove this source and its indexed photos?")) {
                      await api("providers/" + s.id, undefined, "DELETE");
                      await p.reload();
                    }
                  }}
                >
                  Disconnect
                </Button>
              </div>
            </>
          )}
        </div>
      ))}
      <details
        className="connect"
        open={!p.sources.some((s) => s.kind === "drive" || s.kind === "custom")}
      >
        <summary>
          <Plus />
          Connect a source
        </summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            await api("providers", {
              name: f.get("name"),
              kind,
              options: {
                folder: f.get("folder") || undefined,
                recursive: f.has("recursive"),
                interval: Number(f.get("interval")),
                endpoint: f.get("endpoint") || undefined,
                headers: f.get("headers") || undefined,
              },
            });
            await p.reload();
            notify("Source connected");
          }}
        >
          <select
            aria-label="Provider"
            value={kind}
            onChange={(e) => set(e.target.value)}
          >
            <option value="drive">Google Drive</option>
            <option value="custom">Custom REST API</option>
          </select>
          <input required placeholder="Source name" name="name" />
          {kind === "drive" ? (
            <>
              <p>
                Share a folder with the configured service account as Viewer.
              </p>
              <input required name="folder" placeholder="Folder ID" />
              <label className="field">
                Include subfolders
                <input type="checkbox" name="recursive" />
              </label>
            </>
          ) : (
            <>
              <p>
                Use an approved HTTPS origin. Credentials stay in Worker
                secrets.
              </p>
              <input
                name="endpoint"
                required
                type="url"
                placeholder="https://photos.example.com/list"
              />
              <input name="headers" placeholder="Optional header profile" />
            </>
          )}
          <label className="field">
            Sync every (minutes)
            <input
              name="interval"
              type="number"
              min="15"
              max="10080"
              defaultValue="60"
            />
          </label>
          <button className="primary">Connect & sync</button>
        </form>
        <p>
          Google Photos requires Ambient access. For Apple Shared Albums, save
          selected photos and use Upload. Public links may expose your album to
          anyone.
        </p>
        <p>
          Direct uploads are available. R2{" "}
          {p.r2
            ? "enabled with possible usage fees."
            : "is off by default and requires billing setup."}
        </p>
      </details>
    </>
  );
}
