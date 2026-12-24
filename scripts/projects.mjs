#!/usr/bin/env node
/*
  projects.mjs: writes the list of projects on /code/ to
  src/data/project-list.json, and new skills to src/data/skills.json.

    node scripts/projects.mjs             update the list, report repositories waiting for approval
    node scripts/projects.mjs --approve   also approve the waiting ones under their suggested names
    --yes                     add missing languages to the skills without asking
    --file repos.json         read the repositories from a file instead of GitHub
    --names path/to/names.json, --out path/to/list.json, --skills path/to/skills.json
                              use other files

  Fetches the public repositories of samfeldstein from the GitHub API
  (a GITHUB_TOKEN environment variable is used if set) and leaves out forks,
  archived and private repositories and the profile README repository.
  Only repositories listed in scripts/projects.json are shown, under the name
  given there; that is the owner's approval of each name. New repositories
  stay off the page and are reported with a suggested name until approved,
  either with --approve or by adding them to scripts/projects.json by hand.
  The list is newest first; the Code page splits it into Professional and
  Personal. scripts/projects.json gives every project a section ("sections" by
  repository name, or "section" on an "others" entry); one without a section
  goes under Personal with a warning. An optional "image" (file in
  public/img/projects/) and "alt" per project ("images" by name, or on an
  "others" entry) adds a picture to the entry.
  A repository's date is its GitHub creation month unless scripts/projects.json
  gives another under "started" (YYYY-MM), for projects older than their
  repository. A repository's entry links to its GitHub homepage field when set,
  unless "linkToRepo" lists it (for sites that are only a rendered list); one
  with a homepage that is in neither "sites" nor "linkToRepo" gets a warning,
  so each link target is decided on purpose. Sites that are not GitHub
  repositories go under "others" (name, url, started, description) and are
  merged into the list by date.
  It also checks the languages GitHub counts in each listed repository: any
  that makes up at least a fifth of one and is missing from the skills is added
  to them (before Claude, if it's last), unless "notSkills" lists it. It asks
  first, in a terminal; with no terminal it only reports it, unless --yes is
  given. Move it where it belongs by hand.

  If GitHub can't be reached or no approved repositories remain, it prints a
  warning and exits 0 with nothing changed. Characters outside the site's font
  subset (emoji, for example) are dropped from descriptions. This script uses
  no npm packages, because the monthly GitHub Action runs it without any in the
  job that can write to the repository.
*/
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { YEAR_MONTH } from "../src/lib/dates.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const LIST_FILE = join(root, "src/data/project-list.json");
const SKILLS_FILE = join(root, "src/data/skills.json");
const BOOK_CSS = join(root, "src/styles/book.css");
const NAMES_FILE = join(here, "projects.json");
const API = "https://api.github.com/users/samfeldstein/repos?per_page=100&type=owner&sort=pushed";
const PROFILE = "samfeldstein";
const ACRONYMS = new Set(["rss", "css", "html", "js", "ui", "api", "cli", "csa", "osint"]);
const SMALL = new Set(["a", "an", "and", "the", "of", "for", "to", "in", "on"]);
const MAIN_LANGUAGE = 0.2;
const LANGUAGE_SKILL = { Shell: "Bash", SCSS: "Sass" };

export function filterRepos(repos) {
  return repos
    .filter((r) => r && !r.fork && !r.archived && !r.private && r.name?.toLowerCase() !== PROFILE)
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

export function applyStarted(repos, started = {}) {
  return repos.map((repo) =>
    YEAR_MONTH.test(started[repo?.name] ?? "") ? { ...repo, created_at: `${started[repo.name]}-01T00:00:00Z` } : repo,
  );
}

export function badStarted(others = []) {
  return others.filter((other) => !YEAR_MONTH.test(other.started ?? ""));
}

export function missingSkills(languages, skills, skip = []) {
  const known = new Set([...skills, ...skip].map((s) => s.toLowerCase()));
  const missing = new Map();
  for (const [repo, counts] of Object.entries(languages)) {
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    for (const [language, bytes] of Object.entries(counts)) {
      const skill = LANGUAGE_SKILL[language] ?? language;
      if (bytes / total < MAIN_LANGUAGE || known.has(skill.toLowerCase()) || known.has(language.toLowerCase())) continue;
      missing.set(skill, [...(missing.get(skill) ?? []), repo]);
    }
  }
  return [...missing].map(([skill, repos]) => ({ skill, repos }));
}

export function addSkills(skills, add) {
  return skills.at(-1) === "Claude" ? [...skills.slice(0, -1), ...add, "Claude"] : [...skills, ...add];
}

async function confirm(question) {
  if (process.argv.includes("--yes")) return true;
  if (!process.stdin.isTTY) return false;
  const { createInterface } = await import("node:readline/promises");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(`${question} [Y/n] `);
  rl.close();
  return !/^n/i.test(answer.trim());
}

export function displayName(name) {
  return String(name)
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word, i) => {
      const lower = word.toLowerCase();
      if (ACRONYMS.has(lower)) return lower.toUpperCase();
      if (i > 0 && SMALL.has(lower)) return lower;
      return word[0].toUpperCase() + word.slice(1);
    })
    .join(" ");
}

export function applyLinkToRepo(repos, linkToRepo = []) {
  return repos.map((repo) => (linkToRepo.includes(repo?.name) ? { ...repo, homepage: null } : repo));
}

export function undecidedHomepages(repos, { linkToRepo = [], sites = [] } = {}) {
  return repos.filter((repo) => /^https?:\/\/\S+$/i.test((repo.homepage ?? "").trim()) && !linkToRepo.includes(repo.name) && !sites.includes(repo.name));
}

export function repoLink(repo) {
  const home = (repo.homepage ?? "").trim();
  return /^https?:\/\/\S+$/i.test(home) ? home : repo.html_url;
}

const FONT_RANGES = [...readFileSync(BOOK_CSS, "utf8").matchAll(/unicode-range:\s*([^;]+);/g)].flatMap((m) =>
  m[1].split(",").map((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, "").split("-");
    return [parseInt(a, 16), parseInt(b ?? a, 16)];
  }),
);
if (!FONT_RANGES.length) throw new Error(`no unicode-range in ${BOOK_CSS}`);

export const inFont = (text) =>
  [...text]
    .filter((ch) => FONT_RANGES.some(([a, b]) => ch.codePointAt(0) >= a && ch.codePointAt(0) <= b))
    .join("")
    .replace(/\s+/g, " ")
    .trim();

const SECTIONS = ["professional", "personal"];

export const sectionOf = (key, sections = {}) => (SECTIONS.includes(sections[key]) ? sections[key] : "personal");

/** One entry of src/data/project-list.json. The page shows "kind" only when there is no description. */
export function toEntry(repo, { names = {}, sections = {}, images = {} } = {}) {
  const picture = images[repo.name];
  return {
    name: names[repo.name] ?? displayName(repo.name),
    url: repoLink(repo),
    date: new Date(repo.created_at).toISOString().slice(0, 7),
    section: sectionOf(repo.name, sections),
    description: inFont(repo.description ?? "").replace(/'/g, "\u2019").replace(/[.\s]+$/, ""),
    kind: /^https?:\/\//i.test(repo.homepage ?? "") ? "Website" : "Source code",
    ...(picture?.image ? { image: picture.image, alt: picture.alt } : {}),
  };
}

export function splitApproved(repos, names) {
  return {
    shown: repos.filter((repo) => Object.hasOwn(names, repo.name)),
    waiting: repos.filter((repo) => !Object.hasOwn(names, repo.name)),
  };
}

function nextLink(header) {
  for (const part of (header ?? "").split(",")) {
    const match = part.match(/<([^>]+)>\s*;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

const headers = { Accept: "application/vnd.github+json", "User-Agent": "samfeldstein.xyz" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function get(url) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}${response.headers.get("x-ratelimit-remaining") === "0" ? " (rate limited)" : ""}`);
  return response;
}

async function fetchLanguages(repos) {
  const languages = {};
  for (const repo of repos) languages[repo.name] = await (await get(repo.languages_url)).json();
  return languages;
}

async function fetchRepos() {
  const repos = [];
  for (let url = API; url; ) {
    const response = await get(url);
    const page = await response.json();
    if (!Array.isArray(page)) throw new Error("GitHub returned something other than a list");
    repos.push(...page);
    url = nextLink(response.headers.get("link"));
  }
  return repos;
}

function readRepos(file) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(data)) throw new Error(`${file} is not a JSON array`);
  return data;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (flag) => {
    const i = args.indexOf(flag);
    if (i === -1) return null;
    if (!args[i + 1]) {
      console.error(`projects: ${flag} needs a path`);
      process.exit(1);
    }
    return args[i + 1];
  };
  const file = option("--file");
  const listFile = option("--out") ?? LIST_FILE;
  const skillsFile = option("--skills") ?? SKILLS_FILE;
  const namesFile = option("--names") ?? NAMES_FILE;
  let config, names;
  try {
    config = JSON.parse(readFileSync(namesFile, "utf8"));
    names = config.names;
    if (!names || typeof names !== "object") throw new Error('it needs a "names" object');
  } catch (err) {
    console.error(`projects: can't read the approved names in ${namesFile} (${err.message})`);
    process.exit(1);
  }

  const skills = JSON.parse(readFileSync(skillsFile, "utf8"));

  let repos;
  try {
    repos = filterRepos(applyStarted(file ? readRepos(file) : await fetchRepos(), config.started));
    for (const repo of undecidedHomepages(repos.filter((r) => Object.hasOwn(names, r.name)), config)) {
      console.warn(`projects: warning: ${repo.name} has a homepage (${repo.homepage}); list it under "sites" in scripts/projects.json to link to it, or under "linkToRepo" to link to the GitHub repository`);
    }
    repos = applyLinkToRepo(repos, config.linkToRepo);
  } catch (err) {
    console.error(`projects: warning: couldn't get the repositories (${err.message}); nothing changed`);
    process.exit(0);
  }
  let { shown, waiting } = splitApproved(repos, names);
  if (waiting.length && args.includes("--approve")) {
    for (const repo of waiting) names[repo.name] = displayName(repo.name);
    writeFileSync(namesFile, JSON.stringify({ ...config, names }, null, 2) + "\n");
    console.log(`projects: approved ${waiting.map((r) => `${r.name} as "${names[r.name]}"`).join(", ")}`);
    ({ shown, waiting } = splitApproved(repos, names));
  }
  if (waiting.length) {
    console.log("projects: waiting for your approval (not on the site yet):");
    for (const repo of waiting) console.log(`  ${repo.name} → "${displayName(repo.name)}"`);
    console.log("  Approve these names with `node scripts/projects.mjs --approve`, or add them to scripts/projects.json with the names you want.");
  }
  if (!shown.length) {
    console.error("projects: warning: no approved repositories; nothing changed");
    process.exit(0);
  }

  const undated = badStarted(config.others);
  if (undated.length) {
    console.error(`projects: ${undated.map((other) => other.name).join(", ")} in "others" needs a "started" of YYYY-MM; nothing changed`);
    process.exit(1);
  }
  const extras = (config.others ?? []).map((other) => ({ name: other.name, homepage: other.url, description: other.description, created_at: `${other.started}-01T00:00:00Z` }));
  const sections = { ...(config.sections ?? {}) };
  const images = { ...(config.images ?? {}) };
  for (const other of config.others ?? []) {
    if (other.section) sections[other.name] = other.section;
    if (other.image || other.alt) images[other.name] = { image: other.image, alt: other.alt };
  }
  for (const extra of extras) names[extra.name] = extra.name;
  const listed = [...shown, ...extras].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  for (const entry of listed) {
    if (!SECTIONS.includes(sections[entry.name])) console.warn(`projects: warning: ${entry.name} has no "section" in scripts/projects.json; listing it under Personal`);
  }
  const add = [];

  if (!file) {
    try {
      for (const { skill, repos } of missingSkills(await fetchLanguages(shown), skills, config.notSkills)) {
        const where = `${skill} is a main language of ${repos.join(", ")} but not in the Code page's skills`;
        if (await confirm(`projects: ${where}. Add it?`)) {
          add.push(skill);
          console.log(`projects: added ${skill} to src/data/skills.json; move it where it belongs, or list it under "notSkills" in scripts/projects.json`);
        } else {
          console.log(`projects: left ${skill} out; list it under "notSkills" in scripts/projects.json to stop this question`);
        }
      }
    } catch (err) {
      console.error(`projects: warning: couldn't check the languages (${err.message})`);
    }
  }

  const list = listed.map((entry) => toEntry(entry, { names, sections, images }));
  writeFileSync(listFile, JSON.stringify(list, null, 2) + "\n");
  if (add.length) writeFileSync(skillsFile, `[${addSkills(skills, add).map((skill) => JSON.stringify(skill)).join(", ")}]\n`);
  console.log(`projects: ${shown.length} repositories in the list`);
}
