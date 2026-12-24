// The pages read their data through this file, so a photo without a title,
// location or alt text, or a project without a date or its image's alt text,
// fails the build (on Cloudflare too) instead of going live.
import { z } from "astro/zod";
import photosJson from "../data/photos.json";
import projectsJson from "../data/project-list.json";
import skillsJson from "../data/skills.json";
import lighthouseJson from "../data/lighthouse.json";
import { YEAR_MONTH } from "./dates.js";

const text = z.string().trim().min(1);
const score = z.number().int().min(0).max(100);
const size = z.number().int().positive();

const photo = z.strictObject({
  name: text,
  title: text,
  place: text,
  month: z.string(),
  alt: text,
  width: size,
  height: size,
  widths: z.array(size).min(1),
});

const project = z
  .strictObject({
    name: text,
    url: z.url(),
    date: z.string().regex(YEAR_MONTH),
    section: z.enum(["professional", "personal"]),
    description: z.string(),
    kind: z.enum(["Website", "Source code"]),
    image: text.optional(),
    alt: text.optional(),
  })
  .refine((p) => Boolean(p.image) === Boolean(p.alt), "a project needs both an image and its alt text, or neither");

function read(name, schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new Error(`src/data/${name}: ${z.prettifyError(result.error)}`);
  return result.data;
}

export const photos = read("photos.json", z.array(photo).min(1), photosJson);
export const projects = read("project-list.json", z.array(project).min(1), projectsJson);
export const skills = read("skills.json", z.array(text).min(1), skillsJson);
export const lighthouse = read(
  "lighthouse.json",
  z.strictObject({ performance: score, accessibility: score, bestPractices: score, seo: score }),
  lighthouseJson,
);
