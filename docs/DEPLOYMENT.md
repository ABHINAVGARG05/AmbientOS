# Deploy a personal instance

The repository ships without an account, active database ID, production key or public URL. Deployment creates external resources. Review [costs](COSTS.md) and use only a Workers Free account. Skip all R2 prompts for the core path.

1. Create and verify a Cloudflare account. In Workers & Pages choose a workers.dev subdomain. Install Node 24 LTS or later with npm. Run in a fresh PowerShell terminal from the checkout.
2. Prepare assets and authenticate interactively.

~~~powershell
npm ci
npm run build
$c = 'apps/cloud/wrangler.jsonc'
npx wrangler login
npx wrangler whoami
npx wrangler d1 create ambientos --config $c
~~~

3. Replace the zero UUID in the existing DB binding in apps/cloud/wrangler.jsonc with the returned database_id. Keep one binding named DB, migrations_dir migrations, and use distinct names and databases for staging. The relative assets path resolves from the config. Leave R2 unbound.
4. Migrate and validate. Review changes, especially before applying later migrations to existing data.

~~~powershell
npx wrangler d1 migrations apply DB --remote --config $c
npx wrangler deploy --dry-run --config $c
~~~

5. Generate a unique 32-byte random administrator key and save it in your password manager. For example, pipe the following command into Set-Clipboard, paste into the password manager, then paste at the hidden Wrangler prompt. Clear clipboard history afterward. Keep local and production keys separate.

~~~powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))" | Set-Clipboard
npx wrangler secret put ADMIN_KEY --config $c
npm run deploy
~~~

If Wrangler asks to create the Worker while adding the first secret, verify the account and name first. Alternatively deploy the bundle first with the key absent, then set the secret. Sign-in fails closed until it exists. Do not commit .dev.vars, certificates, provider JSON or keys. No Cloudflare login is required for local npm run dev.

6. Confirm HTTPS on the printed URL. The following request should return ok=true.

~~~powershell
$env:AMBIENT_ORIGIN = 'https://ambientos.YOUR-SUBDOMAIN.workers.dev'
Invoke-RestMethod "$env:AMBIENT_ORIGIN/api/v1/health"
~~~

7. Sign into the origin on the phone. Open /tv/ in another browser, approve its pairing code and change the theme. Revoke that test device. Add [Drive](GOOGLE_DRIVE.md) or [custom API](CUSTOM_PHOTO_API.md) secrets if needed. Test manual sync. The scheduled trigger runs every 15 minutes, refreshing one due remote source at a time. Check Workers → Observability for invocation errors and D1 usage. Never log raw request headers.
8. Install the PWA through the phone browser's sharing or install menu. Deploying a new build changes the service worker shell hash. Reload once online to pick up the update. Studio uses the current origin with no separate API configuration. The browser simulator also uses that origin.
9. Follow [Tizen setup](TIZEN_SETUP.md) from the terminal with AMBIENT_ORIGIN set. Only the signed widget and cloud instance are required after installation. Confirm by shutting down the PC.
10. For subsequent releases back up D1, migrate first if compatible, build, dry run and deploy. Revert a Worker via Cloudflare deployment history only after checking schema compatibility. Remove devices before retiring the Worker and delete stored photos, database and secrets through the account dashboard as appropriate.

References include [D1 setup](https://developers.cloudflare.com/d1/get-started/), [Workers secrets](https://developers.cloudflare.com/workers/configuration/secrets/) and [static assets](https://developers.cloudflare.com/workers/static-assets/).

## Google sign-in and family sharing

1. Create a [Google web client](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid). Add each trusted Studio origin, including the exact local port for development, to its authorized JavaScript origins. Omit paths. The popup flow uses an ID token callback.
2. Set GOOGLE_CLIENT_ID to the public web client ID in apps/cloud/.dev.vars for development. Restart local Wrangler. Use the same setting on the Worker only when releasing. The sign-in flow needs no client secret, Drive access or Gmail permission.
3. Apply migrations through 0006_shared_controllers.sql before releasing. Migration 0005 was an unpublished local experiment. Keep review data separate from production.
4. Register a new TV once with the owner's access key. With the 1.0.7 widget running, use [family sharing](../README.md#connect-a-family-account). If the Google web client is in testing, Google may restrict account selection to configured test users.
5. To grant full owner rights to one trusted Google identity, use the key and Settings → Google account → Continue with Google. Keep the key for recovery. Owner and family rights are separate. Review Family access as well when withdrawing access.
