import { useEffect, useRef, useState } from "react";
import { api, Button, Modal, notify } from "./ui";

type GoogleId = {
  initialize(options: {
    client_id: string;
    nonce: string;
    auto_select: boolean;
    callback: (res: { credential: string }) => void;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: Record<string, string | number>,
  ): void;
};
let pending: Promise<GoogleId> | undefined;
function loadGoogle() {
  if (!pending) {
    pending = new Promise<GoogleId>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = () => {
        const id = (
          window as Window & { google?: { accounts: { id: GoogleId } } }
        ).google?.accounts.id;
        if (id) resolve(id);
        else reject(Error("Could not load Google sign-in"));
      };
      script.onerror = () => reject(Error("Could not reach Google"));
      document.head.append(script);
    });
    pending.catch(() => {
      pending = undefined;
    });
  }
  return pending;
}

export function GoogleButton({
  link = false,
  done,
}: {
  link?: boolean;
  done: () => Promise<void>;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [busy, setBusy] = useState(false);
  const onDone = useRef(done);
  onDone.current = done;
  useEffect(() => {
    let active = true;
    const el = container.current!;
    async function setup() {
      const google = await loadGoogle();
      if (!active) return;
      const { clientId, nonce } = await api<{
        clientId: string;
        nonce: string;
      }>("google/challenge", {});
      if (!active) return;
      google.initialize({
        client_id: clientId,
        nonce,
        auto_select: false,
        callback: async ({ credential }) => {
          if (!active) return;
          setBusy(true);
          try {
            await api(link ? "google/link" : "google/login", { credential });
            await onDone.current();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        },
      });
      google.renderButton(el, {
        type: "standard",
        size: "large",
        theme: "outline",
        shape: "pill",
        text: link ? "continue_with" : "signin_with",
        width: Math.min(360, Math.floor(el.clientWidth)),
      });
    }
    setup().catch((e) => {
      if (active) setError(e.message);
    });
    return () => {
      active = false;
      el.replaceChildren();
    };
  }, [link, attempt]);
  return (
    <div className="googleButton">
      <div hidden={!!error || busy} ref={container} />
      {busy && <p role="status">Checking your account…</p>}
      {error && (
        <>
          <p role="alert">{error}</p>
          <Button
            type="button"
            onClick={() => {
              setError("");
              retry(attempt + 1);
            }}
          >
            Try again
          </Button>
        </>
      )}
    </div>
  );
}

export function Account({ close }: { close: () => void }) {
  const [status, update] = useState<{
    enabled: boolean;
    email?: string;
    canManage: boolean;
  }>();
  const [error, fail] = useState("");
  async function refresh() {
    update(await api("google/account"));
  }
  useEffect(() => {
    void refresh().catch((e) => fail(e.message));
  }, []);
  return (
    <Modal title="Google account" close={close}>
      {error && <p role="alert">{error}</p>}
      {!status && !error && <p>Checking account…</p>}
      {status &&
        (status.email ? (
          <>
            <strong>{status.email}</strong>
            <p>
              Sign in with this account on your other devices to control the
              same TVs. Each device signs out separately.
            </p>
            {status.canManage ? (
              <Button
                className="danger"
                onClick={async () => {
                  if (
                    !confirm(
                      "Unlink Google and end all Google sessions? Your access key and paired TVs will still work.",
                    )
                  )
                    return;
                  await api("google/account", undefined, "DELETE");
                  await refresh();
                  notify("Google account unlinked");
                }}
              >
                Unlink Google
              </Button>
            ) : (
              <small>Sign in with the access key to unlink this account.</small>
            )}
          </>
        ) : (
          <>
            <p>
              Link your Google account once, then use it on any phone or tablet.
              Your TV stays paired.
            </p>
            {status.enabled && status.canManage ? (
              <GoogleButton
                link
                done={async () => {
                  await refresh();
                  notify("Google account linked");
                }}
              />
            ) : (
              <p className="notice">
                {status.enabled
                  ? "Sign in with your access key first."
                  : "Google sign-in needs a web client ID. You can still use your access key on multiple devices."}
              </p>
            )}
            <small>
              The linked account gets full Studio access. AmbientOS won’t
              request access to your inbox or Drive.
            </small>
          </>
        ))}
    </Modal>
  );
}
