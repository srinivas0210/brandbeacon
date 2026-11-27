#!/usr/bin/env node
/**
 * One-time generator for spots.json using Places API (New) Text Search.
 * Stores only placeId + our area/category assignments — no photos or restricted fields.
 *
 * Usage: GOOGLE_MAPS_API_KEY=... node scripts/fetch-spots.mjs
 */

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const API_KEY = process.env.GOOGLE_MAPS_API_KEY;
if (!API_KEY) {
  console.error("Missing GOOGLE_MAPS_API_KEY");
  process.exit(1);
}

const AREAS = [
  "Indiranagar",
  "Koramangala",
  "HSR Layout",
  "Jayanagar",
  "JP Nagar",
  "BTM Layout",
  "Whitefield",
  "Marathahalli",
  "Bellandur",
  "Malleshwaram",
];

const CATEGORIES = [
  {
    id: "kirana",
    label: "Kirana / general store",
    queries: ["kirana store", "general store", "provision store"],
  },
  {
    id: "supermarket",
    label: "Supermarket",
    queries: ["supermarket", "grocery store"],
  },
  {
    id: "bakery",
    label: "Bakery",
    queries: ["bakery"],
  },
  {
    id: "tea",
    label: "Tea shop",
    queries: ["tea shop", "chai shop"],
  },
  {
    id: "juice",
    label: "Juice shop",
    queries: ["juice shop", "juice centre"],
  },
  {
    id: "pharmacy",
    label: "Pharmacy",
    queries: ["pharmacy", "medical store"],
  },
];

const TARGET_PER_AREA = 20;
const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = "places.id,places.displayName,nextPageToken";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function searchText(textQuery, pageToken) {
  const body = {
    textQuery,
    pageSize: 20,
    regionCode: "IN",
    languageCode: "en",
  };
  if (pageToken) body.pageToken = pageToken;

  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": API_KEY,
      "X-Goog-FieldMask": FIELD_MASK,
      // Browser-restricted keys require an allowed HTTP referrer.
      Referer: process.env.GOOGLE_MAPS_REFERER || "https://brandbeacon.live/",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    const msg = data?.error?.message || res.statusText;
    throw new Error(`Places search failed (${res.status}): ${msg}`);
  }
  return data;
}

function placeIdFromResource(nameOrId) {
  if (!nameOrId) return null;
  // New API returns "places/ChIJ..." in id or name depending on field
  const raw = nameOrId.startsWith("places/")
    ? nameOrId.slice("places/".length)
    : nameOrId;
  return raw || null;
}

async function collectForArea(area) {
  const found = new Map(); // placeId -> { placeId, area, category }

  for (const category of CATEGORIES) {
    if (found.size >= TARGET_PER_AREA) break;

    for (const q of category.queries) {
      if (found.size >= TARGET_PER_AREA) break;

      const textQuery = `${q} in ${area}, Bengaluru, Karnataka`;
      let pageToken;
      let pages = 0;

      do {
        const data = await searchText(textQuery, pageToken);
        pages += 1;
        for (const place of data.places || []) {
          const placeId = placeIdFromResource(place.id);
          if (!placeId || found.has(placeId)) continue;
          found.set(placeId, {
            placeId,
            area,
            category: category.id,
          });
          if (found.size >= TARGET_PER_AREA) break;
        }
        pageToken = data.nextPageToken;
        if (pageToken) await sleep(350);
      } while (pageToken && pages < 3 && found.size < TARGET_PER_AREA);

      await sleep(250);
    }
  }

  return [...found.values()];
}

async function main() {
  const byId = new Map();
  const summary = {};

  for (const area of AREAS) {
    process.stdout.write(`Fetching ${area}... `);
    const spots = await collectForArea(area);
    let added = 0;
    for (const spot of spots) {
      if (byId.has(spot.placeId)) continue;
      byId.set(spot.placeId, spot);
      added += 1;
    }
    summary[area] = added;
    console.log(`${added} unique (running total ${byId.size})`);
    await sleep(400);
  }

  const spots = [...byId.values()];
  const out = {
    generatedAt: new Date().toISOString(),
    city: "Bengaluru",
    note: "Potential advertising locations. Placement is subject to retailer approval. Contains Place IDs and BrandBeacon area/category assignments only.",
    areas: AREAS,
    categories: CATEGORIES.map(({ id, label }) => ({ id, label })),
    spots,
  };

  const __dirname = dirname(fileURLToPath(import.meta.url));
  const outPath = join(__dirname, "..", "spots.json");
  writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`\nWrote ${spots.length} spots to ${outPath}`);
  console.log(JSON.stringify(summary, null, 2));

  if (spots.length < 150) {
    console.warn(
      "Warning: fewer than 150 spots collected. Re-run after confirming Places API (New) quota/results."
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
