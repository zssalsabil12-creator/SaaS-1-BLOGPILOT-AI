import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

// SQLite exists only as an isolated build-time database so Prisma can validate
// and prepare the schema without requiring production credentials in CI.
const sqliteBuildEnv = {
  ...process.env,
  DATABASE_PROVIDER: "sqlite",
  DATABASE_URL: "file:./prisma/ci.db",
};

// The Worker runtime uses PostgreSQL. Generate the engine-less PostgreSQL
// client with a harmless build-only URL; the real DATABASE_URL is supplied as
// a Cloudflare Worker secret at runtime and is never needed during bundling.
const postgresBuildEnv = {
  ...process.env,
  DATABASE_PROVIDER: "postgresql",
  DATABASE_URL: "postgresql://build:build@127.0.0.1:5432/blogpilot",
};

function runNpm(args, env) {
  execFileSync(npm, args, {
    cwd: root,
    env,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

console.log("[Cloudflare build] Preparing isolated SQLite build database...");
runNpm(["run", "db:push"], sqliteBuildEnv);

console.log("[Cloudflare build] Generating the PostgreSQL Worker client (no Rust engine)...");
runNpm(["run", "db:pg:schema"], postgresBuildEnv);
runNpm(["run", "db:generate:postgres"], postgresBuildEnv);

console.log("[Cloudflare build] Building the Next.js app and adapting it for Workers...");
runNpm(["run", "open-next:build"], postgresBuildEnv);
