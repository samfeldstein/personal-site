#!/usr/bin/env node
/*
  photos.mjs: builds the gallery on /photos/ from Lightroom's exports.

  Lightroom Classic exports the Website collection to a folder outside this
  repo (PHOTOS_DIR, default ~/Pictures/lightroom-photos/website-export), so
  the exports and their private captions and GPS never reach GitHub. Run it
  after Lightroom exports:

    npm install          (once; installs sharp and exiftool-vendored)
    node scripts/photos.mjs

  It reads each photo's Title, Alt Text, capture date and location
  (Sublocation, City, State, Country) with ExifTool. The caption
  (Description) is private and never read. If any photo lacks a title, Alt
  Text or location, it lists them and stops before changing anything.
  Otherwise it writes AVIF copies at the widths below into
  public/img/photos/ (only the ones that don't exist yet; sharp writes no
  metadata), lists the photos newest first in src/data/photos.json, which the
  Photos page reads, and deletes copies of photos that are gone.

  A changed photo that keeps its file name keeps its old copies; delete
  public/img/photos/<name>-*.avif first to regenerate them.
*/
import { readdirSync, writeFileSync, existsSync, unlinkSync, mkdirSync, statSync } from "node:fs";
import { join, parse, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { ExifTool } from "exiftool-vendored";
import { MONTHS, altText, defaultPhotosDir, missingMeta, photoDate, place, shownTitle } from "./gallery-meta.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const SOURCE = process.env.PHOTOS_DIR || defaultPhotosDir();
const OUT = process.env.PHOTOS_OUT || join(root, "public/img/photos");
const LIST = process.env.PHOTOS_LIST || join(root, "src/data/photos.json");
const WIDTHS = [256, 480, 691, 936, 1150, 1382, 1640, 1850, 2048];

if (!existsSync(SOURCE) || !statSync(SOURCE).isDirectory()) {
  console.error(`photos: no export folder at ${SOURCE}; export the Website collection from Lightroom there, or set PHOTOS_DIR. Nothing changed.`);
  process.exit(1);
}
const files = readdirSync(SOURCE).filter((f) => /\.(jpe?g|png|webp)$/i.test(f)).sort();
if (!files.length) {
  console.error(`photos: no photos found in ${SOURCE}; nothing changed`);
  process.exit(1);
}

const exiftool = new ExifTool();
const photos = [];
const problems = [];
try {
  for (const file of files) {
    const path = join(SOURCE, file);
    let tags;
    try {
      tags = await exiftool.read(path);
    } catch (err) {
      problems.push(`${file}: couldn't read its metadata (${err.message})`);
      continue;
    }
    const date = photoDate(tags);
    const photo = {
      file,
      path,
      name: parse(file).name,
      title: String(tags.Title ?? "").trim(),
      shown: shownTitle(tags.Title),
      month: date?.year ? `${MONTHS[date.month - 1]} ${date.year}` : "",
      date: date || "Unknown date",
      alt: altText(tags),
      place: place(tags),
    };
    const missing = missingMeta(photo);
    if (missing.length) problems.push(`${file}: no ${missing.join(", ")}`);
    photos.push(photo);
  }
} finally {
  await exiftool.end();
}

if (problems.length) {
  console.error(`photos: fix these in Lightroom (Title, Alt Text, and a location: Sublocation, City, State, or Country), export again, and rerun. Nothing changed.\n  ${problems.join("\n  ")}`);
  process.exit(1);
}

mkdirSync(OUT, { recursive: true });
for (const p of photos) {
  const meta = await sharp(p.path).metadata();
  [p.width, p.height] = (meta.orientation ?? 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
  p.widths = WIDTHS.filter((w) => w <= p.width);
  if (p.widths.length < WIDTHS.length && !p.widths.includes(p.width)) p.widths.push(p.width);
  for (const w of p.widths) {
    const out = join(OUT, `${p.name}-${w}.avif`);
    if (existsSync(out)) continue;
    await sharp(p.path).rotate().resize({ width: w }).avif({ quality: 60, chromaSubsampling: "4:2:0" }).toFile(out);
    console.log(`wrote img/photos/${p.name}-${w}.avif`);
  }
}

photos.sort((a, b) => {
  if (a.date === "Unknown date" && b.date === "Unknown date") return 0;
  if (a.date === "Unknown date") return 1;
  if (b.date === "Unknown date") return -1;
  return new Date(b.date) - new Date(a.date);
});

// The list is written before anything is deleted, so it never names a missing file.
const list = photos.map((p) => ({ name: p.name, title: p.shown, place: p.place, month: p.month, alt: p.alt, width: p.width, height: p.height, widths: p.widths }));
writeFileSync(LIST, `[\n${list.map((p) => `  ${JSON.stringify(p)}`).join(",\n")}\n]\n`);

const keep = new Set(photos.flatMap((p) => p.widths.map((w) => `${p.name}-${w}.avif`)));
for (const f of readdirSync(OUT)) {
  if (/\.(avif|webp)$/.test(f) && !keep.has(f)) {
    unlinkSync(join(OUT, f));
    console.log(`deleted img/photos/${f}`);
  }
}
console.log(`photos: ${photos.length} photos in the gallery`);
