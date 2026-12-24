#!/usr/bin/env node
/*
  lighthouse.mjs: updates the Lighthouse panel in every page's colophon.

    node scripts/lighthouse.mjs 97 100 100 100
    node scripts/lighthouse.mjs

  With numbers (the performance, accessibility, best practices, and SEO
  scores), writes them as given, e.g. from a Lighthouse run in Chrome DevTools
  (mobile). Without them, runs PageSpeed Insights (mobile) on the live home
  page; a PSI_KEY environment variable is used if set. Either way it writes
  src/data/lighthouse.json; then commit and deploy. If the request fails,
  nothing changes.
*/
import { writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import config from "../site.config.json" with { type: "json" };

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const FILE = join(root, "src/data/lighthouse.json");
// PageSpeed Insights' name for each score, and ours.
const CATEGORIES = [
  ["performance", "performance"],
  ["accessibility", "accessibility"],
  ["best-practices", "bestPractices"],
  ["seo", "seo"],
];

async function fromPageSpeed() {
  const url = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  url.searchParams.set("url", `${config.siteUrl}/`);
  for (const [id] of CATEGORIES) url.searchParams.append("category", id.toUpperCase().replace("-", "_"));
  if (process.env.PSI_KEY) url.searchParams.set("key", process.env.PSI_KEY);
  const response = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!response.ok) {
    console.error(`lighthouse: PageSpeed Insights answered ${response.status}; nothing changed`);
    process.exit(1);
  }
  const { lighthouseResult: lh } = await response.json();
  if (CATEGORIES.some(([id]) => typeof lh?.categories?.[id]?.score !== "number")) {
    console.error("lighthouse: PageSpeed Insights sent no full Lighthouse result; nothing changed");
    process.exit(1);
  }
  return CATEGORIES.map(([id]) => Math.round(lh.categories[id].score * 100));
}

const args = process.argv.slice(2);
if (args.length && (args.length !== 4 || args.some((a) => !/^\d{1,3}$/.test(a) || Number(a) > 100))) {
  console.error("lighthouse: give all four scores, 0 to 100, e.g. node scripts/lighthouse.mjs 97 100 100 100");
  process.exit(1);
}
const scores = args.length ? args : await fromPageSpeed();

const result = Object.fromEntries(CATEGORIES.map(([, key], i) => [key, Number(scores[i])]));
writeFileSync(FILE, JSON.stringify(result, null, 2) + "\n");
console.log("lighthouse:", result);
