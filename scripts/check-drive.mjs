// Read-only smoke test. Keep the service account JSON outside this repository.
import { readFileSync } from "node:fs";
import { drive, options, ProviderError } from "../apps/cloud/src/providers.ts";

const [file, folder, mode] = process.argv.slice(2);
const parsed = options.safeParse({ folder, recursive: mode !== "--top-only" });
if (!file || !folder || !parsed.success) {
  console.error(
    "Usage: node scripts/check-drive.mjs <service-account.json> <folder-id> [--top-only]",
  );
  process.exit(2);
}
let secret;
try {
  secret = readFileSync(file, "utf8").replace(/^\uFEFF/, "");
} catch {
  console.error("Unable to read the selected JSON file.");
  process.exit(2);
}
try {
  const source = drive({ GOOGLE_SERVICE_ACCOUNT: secret });
  const items = await source.list(parsed.data);
  console.log("Drive listing completed. Supported images:", items.length);
} catch (error) {
  console.error(
    error instanceof ProviderError
      ? error.message
      : "Unable to list the folder. Check the Google account configuration and connection.",
  );
  process.exitCode = 1;
}
