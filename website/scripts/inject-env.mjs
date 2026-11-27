#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const key = process.env.GOOGLE_MAPS_API_KEY || "";
const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = join(__dirname, "..", "config.js");

writeFileSync(
  outPath,
  `window.BRANDBEACON_CONFIG = Object.freeze({\n  googleMapsApiKey: ${JSON.stringify(key)}\n});\n`
);

if (!key) {
  console.warn(
    "Warning: GOOGLE_MAPS_API_KEY is empty. Spots map features will not load until the env var is set."
  );
} else {
  console.log("Wrote config.js with GOOGLE_MAPS_API_KEY");
}

// Ensure config.js is referenced; no-op read of index for sanity
readFileSync(join(__dirname, "..", "index.html"), "utf8");
