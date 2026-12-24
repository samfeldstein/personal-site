/*
  gallery-meta.mjs: the part of photos.mjs that needs no npm package, so tests
  can run it without reading a photo. It turns a photo's ExifTool tags into what the
  gallery shows, and lists what's missing.

  Public: Title, Alt Text (XMP-iptcCore:AltTextAccessibility) and location
  (Sublocation, City, State, Country). Private: the caption (Description),
  which the site never reads.
*/
import { homedir } from "node:os";
import { join } from "node:path";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const defaultPhotosDir = () => join(homedir(), "Pictures/lightroom-photos/website-export");

export const place = (tags) => {
  const city = tags.City;
  const state = tags.State || tags["Province-State"];
  const country = tags.Country || tags["Country-PrimaryLocationName"];
  const venue = tags.Location || tags["Sub-location"];
  return [venue, city, state || (city ? country : ""), state || city ? "" : country].filter(Boolean).join(", ").replace(/'/g, "’");
};

export const shownTitle = (title) => String(title ?? "").trim().replace(/\s+\d+$/, "").replace(/'/g, "’");

export const photoDate = (tags) => tags.CreateDate || tags.DateTimeOriginal || null;

/**
 * When a photo was taken, for sorting, in milliseconds. Most exports leave the
 * time zone out. Those dates are read in Central time, which gives the order
 * the gallery already had, whatever zone the computer is in. A date with no
 * time sorts as the middle of its day.
 */
export const CAMERA_ZONE = "America/Chicago";
export const takenAt = (date) => {
  if (!date?.year) return null;
  if (!date.toDateTime) return Date.UTC(date.year, (date.month || 1) - 1, date.day || 1, 18);
  return (date.hasZone ? date.toDateTime() : date.toDateTime(CAMERA_ZONE)).toMillis();
};

export const altText = (tags) => String(tags.AltTextAccessibility ?? "").trim();

export function missingMeta({ title, alt, place: where }) {
  const missing = [];
  if (!shownTitle(title)) missing.push("title");
  if (!String(alt ?? "").trim()) missing.push("Alt Text");
  if (!String(where ?? "").trim()) missing.push("location");
  return missing;
}
