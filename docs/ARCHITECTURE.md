# Runtime architecture

One Cloudflare Worker serves immutable build assets, same-origin Studio and simulator, and versioned Hono routes. The signed Web widget contains its own JS, fonts and photographs. Backend origin is supplied at build or pairing. No Vite server in production.

- packages/core owns settings, clock arithmetic, sequence selection and a shared DOM renderer. Studio instantiates it inside previews. The TV uses one instance and two image layers. The inactive image decodes before switching. The old layer is released after transition. Widget text is assigned as text, never provider HTML.
- apps/tv persists configuration, token, recent metadata and acknowledgment. Cache Storage is optional and bounded by count, with object URL release after decode. A failed image retains the visible layer. An offline restart can use bundled landscapes. Polling backs off with jitter.
- apps/studio uses React, Vite, Tailwind and Lucide. The service worker preloads only static files. Studio sign-in and edits require network. A build hash invalidates old shells.
- apps/cloud stores token digests, temporary pairs, sessions, devices, commands, source records, collections, image metadata and small uploads in D1. Image delivery checks access before lookup. A scheduled handler cleans expired data and refreshes one due remote source per run. Snapshot writes are batched. API keys and Drive signing keys are environment secrets.
- Per-device version increases on configuration or library changes. Pending commands bypass conditional responses. Persistence of the highest accepted command prevents normal replay. This favors at-most-once execution during a crash. Commands may be lost.

Scope is one trusted household per deployment. Any paired TV can read the household photo catalog. Album choice is a display filter. Use separate deployments for separate trust boundaries. See [security](SECURITY.md).
