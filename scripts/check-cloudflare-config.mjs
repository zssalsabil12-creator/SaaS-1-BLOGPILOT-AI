import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const configPath = path.join(root, "wrangler.jsonc");
const config = JSON.parse(fs.readFileSync(configPath, "utf8"));

const productionImages = config.images?.binding;
const previewImages = config.previews?.images?.binding;

if (!productionImages) {
  throw new Error("wrangler.jsonc must define images.binding for production.");
}
if (previewImages !== productionImages) {
  throw new Error(
    "wrangler.jsonc must define previews.images.binding as " + JSON.stringify(productionImages) + ".",
  );
}
const workerName = config.name;
const selfReference = config.services?.find(
  (service) => service.binding === "WORKER_SELF_REFERENCE",
);
if (!workerName || selfReference?.service !== workerName) {
  throw new Error("WORKER_SELF_REFERENCE must point to the Worker configured by name.");
}

const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

const requiredScripts = {
  "build:cloudflare": "node scripts/build-cloudflare.mjs",
  "open-next:build": "opennextjs-cloudflare build",
  "preview:cloudflare": "wrangler preview",
  "preview:cloudflare:local": "opennextjs-cloudflare preview",
  "deploy:cloudflare": "opennextjs-cloudflare deploy",
};
for (const [name, expected] of Object.entries(requiredScripts)) {
  if (packageJson.scripts?.[name] !== expected) {
    throw new Error(`package.json script "${name}" must be ${JSON.stringify(expected)}.`);
  }
}
if (config.main !== ".open-next/worker.js" || config.assets?.directory !== ".open-next/assets") {
  throw new Error("wrangler.jsonc must point to the OpenNext Worker and assets output.");
}
if (config.preview_urls !== true) {
  throw new Error("wrangler.jsonc must explicitly enable Preview URLs with preview_urls = true.");
}
const postgresSchema = fs.readFileSync(path.join(root, "prisma", "schema.postgres.prisma"), "utf8");
const generatorBlock = postgresSchema.match(/generator\s+client\s*\{[\s\S]*?\}/)?.[0] ?? "";
if (!/engineType\s*=\s*"client"/.test(generatorBlock)) {
  throw new Error("The PostgreSQL Prisma client must use engineType = client for Cloudflare Workers.");
}
const prismaVersions = ["prisma", "@prisma/client", "@prisma/adapter-pg"].map(
  (name) => packageJson.dependencies?.[name],
);
if (prismaVersions.some((version) => !version) || new Set(prismaVersions).size !== 1) {
  throw new Error("prisma, @prisma/client, and @prisma/adapter-pg must use the same pinned version.");
}
if (!config.compatibility_flags?.includes("nodejs_compat")) {
  throw new Error("wrangler.jsonc must enable nodejs_compat for the PostgreSQL pg driver.");
}

console.log("Cloudflare config check passed: bindings, Worker compatibility, and Prisma PostgreSQL runtime are aligned.");
