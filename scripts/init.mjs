import { existsSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const path = "apps/cloud/.dev.vars";
if (!existsSync(path))
  writeFileSync(path, "ADMIN_KEY=" + randomBytes(32).toString("hex") + "\n", {
    flag: "wx",
  });
