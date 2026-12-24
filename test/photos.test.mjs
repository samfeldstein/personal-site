import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { ExifTool } from "exiftool-vendored";
import sharp from "sharp";

const script = fileURLToPath(new URL("../scripts/photos.mjs", import.meta.url));
const exiftool = new ExifTool();
let dir;

before(() => {
  dir = mkdtempSync(join(tmpdir(), "photos-"));
});
after(async () => {
  await exiftool.end();
  rmSync(dir, { recursive: true, force: true });
});

const TAGS = { Title: "Barksdale's 2", AltTextAccessibility: "A bar.", City: "Denver", State: "CO", Description: "A private caption", GPSLatitude: 39.7, GPSLatitudeRef: "N", CreateDate: "2025-03-04T10:00:00" };

/** A folder of exports, plus a gallery that already holds one other photo. */
async function setUp(name, photos) {
  const at = (...parts) => join(dir, name, ...parts);
  mkdirSync(at("export"), { recursive: true });
  mkdirSync(at("img"));
  for (const [file, { width = 600, height = 400, ...tags }] of Object.entries(photos)) {
    await sharp({ create: { width, height, channels: 3, background: "#789" } }).jpeg().toFile(at("export", file));
    await exiftool.write(at("export", file), tags, { writeArgs: ["-overwrite_original"] });
  }
  writeFileSync(at("img", "gone-256.webp"), "old");
  writeFileSync(at("photos.json"), '["old"]');
  const { status, stderr } = spawnSync("node", [script], { encoding: "utf8", env: { ...process.env, PHOTOS_DIR: at("export"), PHOTOS_OUT: at("img"), PHOTOS_LIST: at("photos.json") } });
  return { status, stderr, images: readdirSync(at("img")).sort(), at, list: readFileSync(at("photos.json"), "utf8") };
}

test("a photo without Alt Text stops everything, and nothing changes", async () => {
  const { status, stderr, images, list } = await setUp("missing", { "good.jpg": TAGS, "bad.jpg": { ...TAGS, AltTextAccessibility: "" } });
  assert.equal(status, 1);
  assert.match(stderr, /bad\.jpg: no Alt Text/);
  assert.deepEqual(images, ["gone-256.webp"]);
  assert.equal(list, '["old"]');
});

test("a good export writes the images and the list, newest first, and deletes what's gone", async () => {
  const { status, stderr, images, list, at } = await setUp("good", {
    "older.jpg": { ...TAGS, CreateDate: "2024-12-31T23:00:00" },
    "newer.jpg": TAGS,
  });
  assert.equal(status, 0, stderr);
  assert.deepEqual(images, ["newer-256.avif", "newer-480.avif", "newer-600.avif", "older-256.avif", "older-480.avif", "older-600.avif"]);
  const photos = JSON.parse(list);
  assert.deepEqual(photos.map((p) => [p.name, p.month]), [["newer", "Mar 2025"], ["older", "Dec 2024"]]);
  assert.deepEqual(photos[0], { name: "newer", title: "Barksdale’s", place: "Denver, CO", month: "Mar 2025", alt: "A bar.", width: 600, height: 400, widths: [256, 480, 600] });
  assert.equal(list.trim().split("\n").length, 4, "one photo per line");
  const { exif, xmp, format, compression } = await sharp(at("img", "newer-256.avif")).metadata();
  assert.deepEqual([format, compression], ["heif", "av1"]);
  assert.ok(!exif && !xmp, "the image carries metadata");
});

test("no export folder: nothing changes", () => {
  const list = join(dir, "untouched.json");
  const { status, stderr } = spawnSync("node", [script], { encoding: "utf8", env: { ...process.env, PHOTOS_DIR: join(dir, "nowhere"), PHOTOS_OUT: join(dir, "out"), PHOTOS_LIST: list } });
  assert.equal(status, 1);
  assert.match(stderr, /Nothing changed/);
  assert.ok(!existsSync(list) && !existsSync(join(dir, "out")));
});
