import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { ExifDate, ExifDateTime } from "exiftool-vendored";
import { altText, missingMeta, photoDate, place, shownTitle, takenAt } from "../scripts/gallery-meta.mjs";

test("place puts Lightroom's Sublocation before the city and state", () => {
  assert.equal(place({ Location: "Fillmore Auditorium", City: "Denver", State: "CO" }), "Fillmore Auditorium, Denver, CO");
  assert.equal(place({ "Sub-location": "Robert's Western World", City: "Nashville", "Province-State": "TN" }), "Robert’s Western World, Nashville, TN");
});

test("place shows a park with a state and no city, or a region alone", () => {
  assert.equal(place({ Location: "Custer State Park", State: "SD" }), "Custer State Park, SD");
  assert.equal(place({ Location: "Southern California" }), "Southern California");
  assert.equal(place({ City: "Paris", Country: "France" }), "Paris, France");
  assert.equal(place({}), "");
});

test("shownTitle drops a trailing number and curls apostrophes", () => {
  assert.equal(shownTitle("Barksdale's 2"), "Barksdale’s");
  assert.equal(shownTitle("  Andrew Bird  "), "Andrew Bird");
  assert.equal(shownTitle("3"), "3");
  assert.equal(shownTitle(undefined), "");
});

test("photoDate falls back to DateTimeOriginal when CreateDate is missing", () => {
  const original = { year: 2021, month: 1 };
  assert.equal(photoDate({ DateTimeOriginal: original }), original);
  assert.equal(photoDate({ CreateDate: "c", DateTimeOriginal: original }), "c");
  assert.equal(photoDate({}), null);
});

test("altText reads Alt Text, never the private caption", () => {
  assert.equal(altText({ AltTextAccessibility: "  A cat. " }), "A cat.");
  assert.equal(altText({ Description: "Taken at my parents' house." }), "");
});

test("missingMeta lists each empty field", () => {
  assert.deepEqual(missingMeta({ title: "Cat", alt: "A cat.", place: "Marfa, TX" }), []);
  assert.deepEqual(missingMeta({ title: " ", alt: "", place: "" }), ["title", "Alt Text", "location"]);
  assert.deepEqual(missingMeta({ title: "Cat 2", alt: "  ", place: "Marfa, TX" }), ["Alt Text"]);
});

test("takenAt reads a date without a zone in Central time, whatever zone the computer is in", () => {
  const script = `
    import { ExifDateTime } from "exiftool-vendored";
    import { takenAt } from "./scripts/gallery-meta.mjs";
    console.log(["2022:09:30 21:21:19", "2022:09:30 20:43:49-05:00", "2022:09:30 20:39:37"].map((date) => takenAt(ExifDateTime.from(date))).join());`;
  const run = (TZ) => execFileSync(process.execPath, ["--input-type=module", "-e", script], { env: { ...process.env, TZ }, cwd: new URL("..", import.meta.url), encoding: "utf8" }).trim();
  const expected = ["2022-10-01T02:21:19Z", "2022-10-01T01:43:49Z", "2022-10-01T01:39:37Z"].map((time) => Date.parse(time)).join();
  assert.equal(run("UTC"), expected);
  assert.equal(run("Asia/Tokyo"), expected);
});

test("takenAt handles a date with no time, and no date", () => {
  assert.equal(takenAt(ExifDate.from("2022:09:30")), Date.parse("2022-09-30T18:00:00Z"));
  assert.ok(takenAt(ExifDateTime.from("2022:09:30 23:00:00")) > takenAt(ExifDate.from("2022:09:30")));
  assert.equal(takenAt(null), null);
  assert.equal(takenAt("Unknown"), null);
});
