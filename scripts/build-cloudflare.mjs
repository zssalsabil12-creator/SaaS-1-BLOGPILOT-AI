import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// Match the CI build environment. This temporary SQLite database is used
// only while generating the Next.js/OpenNext build output; runtime database
// credentials must be configured separately on the deployed Worker.
const env = {
  ...process.env,
  DATABASE_PROVIDER: "sqlite",
  DATABASE_URL: "file:./prisma/ci.db",
};

function runNpm(args) {
  execFileSync(npm, args, {
    cwd: root,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

console.log("[Cloudflare build] Preparing isolated SQLite build database...");
runNpm(["run", "db:push"]);

console.log("[Cloudflare build] Building the Next.js app and adapting it for Workers...");
runNpm(["run", "open-next:build"]);
