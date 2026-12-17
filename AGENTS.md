# AmbientOS contributor guidance

Build a reliable, personal photo display that works without a development PC. Read IMPLEMENTATION_STATUS.md before making changes. Preserve local credentials, user media, database state and editor configuration. Do not reset failed work or overwrite unrelated changes.

- npm workspaces and strict TypeScript. apps/tv is a vanilla Vite IIFE for the Samsung TV profile. apps/studio is React/Tailwind. apps/cloud uses Hono, Zod, Workers and D1. packages/core holds settings and shared renderer. Keep browser and Worker type contexts separate.
- npm ci then npm run dev creates local configuration, builds both clients, migrates local D1 and starts Wrangler. Rebuild clients with npm run build. Check npm run typecheck, npm run lint, npm test and npm run e2e on a disposable local instance. Use Prettier and avoid changing generated or ignored files. Keep migrations additive. See docs/TESTING.md.
- Preserve typed settings and server validation. Gate host APIs, cap storage and retries, and avoid network calls in render ticks. Restore screen protection on pause or exit. Never infer global inactivity from a lack of key presses. Keep manual activation available.
- No direct TV control from cloud, no unapproved deployment, billing or account changes. Use only owner-approved HTTPS photo origins. No provider credentials or signed source URLs in clients, logs or Git. Never enroll R2 by default. Keep the ordinary test suite offline from third-party services.
- Validate the unsigned build with npm run build:tv. Signing and installation require the owner's Samsung profile and physical set. Record simulator results separately. Update status, compatibility notes and run results at every milestone.
