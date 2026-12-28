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
    `wrangler.jsonc must define previews.images.binding as "${productionImages}".`,
  );
}
const workerName = config.name;
const selfReference = config.services?.find(
  (service) => service.binding === "WORKER_SELF_REFERENCE",
);
if (!workerName || selfReference?.service !== workerName) {
  throw new Error("WORKER_SELF_REFERENCE must point to the Worker configured by name.");
}

console.log("Cloudflare config check passed: production/preview Images and self-reference bindings are aligned.");
