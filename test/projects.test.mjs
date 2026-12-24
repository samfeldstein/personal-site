import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { addSkills, applyLinkToRepo, applyStarted, badStarted, displayName, filterRepos, inFont, missingSkills, repoLink, sectionOf, splitApproved, toEntry, undecidedHomepages } from "../scripts/projects.mjs";

const script = fileURLToPath(new URL("../scripts/projects.mjs", import.meta.url));

const repo = (over) => ({
  name: "thing",
  fork: false,
  archived: false,
  private: false,
  html_url: "https://github.com/samfeldstein/thing",
  homepage: null,
  description: "A thing.",
  created_at: "2024-03-15T12:00:00Z",
  ...over,
});

test("filterRepos drops forks, archived, private and the profile repo", () => {
  const kept = filterRepos([
    repo({ name: "keep" }),
    repo({ name: "forked", fork: true }),
    repo({ name: "old", archived: true }),
    repo({ name: "secret", private: true }),
    repo({ name: "samfeldstein" }),
  ]);
  assert.deepEqual(kept.map((r) => r.name), ["keep"]);
});

test("filterRepos sorts newest first by created_at", () => {
  const kept = filterRepos([
    repo({ name: "middle", created_at: "2023-06-01T00:00:00Z" }),
    repo({ name: "newest", created_at: "2025-01-01T00:00:00Z" }),
    repo({ name: "oldest", created_at: "2020-01-01T00:00:00Z" }),
  ]);
  assert.deepEqual(kept.map((r) => r.name), ["newest", "middle", "oldest"]);
});

test("displayName capitalizes words, upper-cases acronyms and keeps short words lower", () => {
  assert.equal(displayName("rss-feeds"), "RSS Feeds");
  assert.equal(displayName("first-website"), "First Website");
  assert.equal(displayName("shelf-talkers"), "Shelf Talkers");
  assert.equal(displayName("notebook-astro"), "Notebook Astro");
  assert.equal(displayName("presswork-web-co"), "Presswork Web Co");
  assert.equal(displayName("the-art_of-css"), "The Art of CSS");
  assert.equal(displayName("osint-cli-for-the-api"), "OSINT CLI for the API");
});

test("repoLink prefers an http(s) homepage and falls back to html_url", () => {
  assert.equal(repoLink(repo({ homepage: "https://example.com/" })), "https://example.com/");
  assert.equal(repoLink(repo({ homepage: "http://example.com" })), "http://example.com");
  assert.equal(repoLink(repo({ homepage: "" })), "https://github.com/samfeldstein/thing");
  assert.equal(repoLink(repo({ homepage: null })), "https://github.com/samfeldstein/thing");
  assert.equal(repoLink(repo({ homepage: "example.com" })), "https://github.com/samfeldstein/thing");
  assert.equal(repoLink(repo({ homepage: "javascript:alert(1)" })), "https://github.com/samfeldstein/thing");
});

function tempDir() {
  return mkdtempSync(join(tmpdir(), "projects-"));
}

test("descriptions drop characters outside the font subset", () => {
  assert.equal(inFont("Fast 🚀 site — “quoted” → done"), "Fast site — “quoted” done");
});

test("applyStarted replaces the creation date with a YYYY-MM override", () => {
  const [moved, kept, bad] = applyStarted(
    [repo({ name: "old" }), repo({ name: "new" }), repo({ name: "typo" })],
    { old: "2021-04", typo: "April 2021" },
  );
  assert.equal(moved.created_at, "2021-04-01T00:00:00Z");
  assert.equal(kept.created_at, "2024-03-15T12:00:00Z");
  assert.equal(bad.created_at, "2024-03-15T12:00:00Z");
  assert.deepEqual(filterRepos([moved, kept]).map((r) => r.name), ["new", "old"]);
});

test("missingSkills reports main languages missing from the skills, minus notSkills", () => {
  const languages = {
    feeds: { Python: 9000, HTML: 1000 },
    app: { Vue: 400, Astro: 400, SCSS: 150, JavaScript: 50 },
    site: { HTML: 800, Shell: 200, MDX: 100 },
  };
  assert.deepEqual(missingSkills(languages, ["HTML", "javascript", "Astro", "Bash"], ["MDX"]), [
    { skill: "Python", repos: ["feeds"] },
    { skill: "Vue", repos: ["app"] },
  ]);
  assert.deepEqual(missingSkills({ a: { Shell: 1 }, b: { Shell: 1 } }, []), [{ skill: "Bash", repos: ["a", "b"] }]);
});

test("applyLinkToRepo drops the homepage of listed repositories only", () => {
  const out = applyLinkToRepo([repo({ name: "a", homepage: "https://a.example/" }), repo({ name: "b", homepage: "https://b.example/" })], ["a"]);
  assert.equal(repoLink(out[0]), "https://github.com/samfeldstein/thing");
  assert.equal(repoLink(out[1]), "https://b.example/");
});

test("undecidedHomepages finds homepages in neither sites nor linkToRepo", () => {
  const repos = [repo({ name: "a", homepage: "https://a.example/" }), repo({ name: "b", homepage: "https://b.example/" }), repo({ name: "c", homepage: "https://c.example/" }), repo({ name: "d", homepage: "" })];
  assert.deepEqual(undecidedHomepages(repos, { sites: ["a"], linkToRepo: ["b"] }).map((r) => r.name), ["c"]);
});

test("badStarted lists others without a real YYYY-MM date", () => {
  const others = [{ name: "fine", started: "2024-06" }, { name: "none" }, { name: "month", started: "2024-13" }, { name: "text", started: "soon" }];
  assert.deepEqual(badStarted(others).map((o) => o.name), ["none", "month", "text"]);
  assert.deepEqual(badStarted(), []);
});

test("toEntry holds what the Code page shows", () => {
  assert.deepEqual(toEntry(repo({ name: "rss-feeds", description: "Feeds." })), {
    name: "RSS Feeds",
    url: "https://github.com/samfeldstein/thing",
    date: "2024-03",
    section: "personal",
    description: "Feeds",
    kind: "Source code",
  });
  const config = {
    names: { x: "A Better Name" },
    sections: { x: "professional" },
    images: { x: { image: "x.webp", alt: "A shot" } },
  };
  assert.deepEqual(toEntry(repo({ name: "x", homepage: "https://example.com/", description: null }), config), {
    name: "A Better Name",
    url: "https://example.com/",
    date: "2024-03",
    section: "professional",
    description: "",
    kind: "Website",
    image: "x.webp",
    alt: "A shot",
  });
});

test("toEntry takes the month in UTC, as GitHub stores it", () => {
  assert.equal(toEntry(repo({ created_at: "2023-12-31T23:30:00Z" })).date, "2023-12");
  assert.equal(toEntry(repo({ created_at: "2025-01-01T00:00:00Z" })).date, "2025-01");
});

test("toEntry curls apostrophes, drops the closing period and keeps other characters as they are", () => {
  assert.equal(toEntry(repo({ description: `Tom & Jerry's <b>"show"</b> $& $1.` })).description, `Tom & Jerry’s <b>"show"</b> $& $1`);
  assert.equal(toEntry(repo({ description: "   " })).description, "");
});

test("sectionOf defaults to personal", () => {
  assert.equal(sectionOf("a", { a: "professional" }), "professional");
  assert.equal(sectionOf("zzz", {}), "personal");
  assert.equal(sectionOf("a", { a: "bogus" }), "personal");
});

test("splitApproved keeps unapproved repositories apart", () => {
  const { shown, waiting } = splitApproved([repo({ name: "notebook-astro" }), repo({ name: "new-thing" })], { "notebook-astro": "Digital Notebook" });
  assert.deepEqual(shown.map((r) => r.name), ["notebook-astro"]);
  assert.deepEqual(waiting.map((r) => r.name), ["new-thing"]);
});

test("addSkills adds before a closing Claude, or at the end", () => {
  assert.deepEqual(addSkills(["HTML", "CSS", "Claude"], ["Python", "Vue"]), ["HTML", "CSS", "Python", "Vue", "Claude"]);
  assert.deepEqual(addSkills(["HTML", "CSS"], ["Python"]), ["HTML", "CSS", "Python"]);
  assert.deepEqual(addSkills(["HTML"], []), ["HTML"]);
});

/** Runs the script on throwaway files. Its skills and list start as SKILLS and OLD_LIST. */
const SKILLS = '["HTML", "Claude"]';
const OLD_LIST = '["old"]';
function setUp(t, { repos, config }) {
  const dir = tempDir();
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const at = (name) => join(dir, name);
  writeFileSync(at("repos.json"), typeof repos === "string" ? repos : JSON.stringify(repos));
  writeFileSync(at("names.json"), JSON.stringify(config));
  writeFileSync(at("list.json"), OLD_LIST);
  writeFileSync(at("skills.json"), SKILLS);
  return {
    run: (...extra) => {
      const { status, stdout, stderr } = spawnSync("node", [script, "--file", at("repos.json"), "--names", at("names.json"), "--out", at("list.json"), "--skills", at("skills.json"), ...extra], { encoding: "utf8" });
      return { status, stdout, stderr };
    },
    raw: (name) => readFileSync(at(name), "utf8"),
    json: (name) => JSON.parse(readFileSync(at(name), "utf8")),
  };
}

test("a run writes the list, with others merged in by date and their images", (t) => {
  const { run, json, raw } = setUp(t, {
    repos: [
      repo({ name: "old", created_at: "2020-01-01T00:00:00Z" }),
      repo({ name: "new", created_at: "2024-01-01T00:00:00Z" }),
      repo({ name: "nosection", created_at: "2022-01-01T00:00:00Z" }),
      repo({ name: "samfeldstein" }),
      repo({ name: "fork", fork: true }),
    ],
    config: {
      names: { old: "Old", new: "New", nosection: "No Section" },
      sections: { old: "professional", new: "professional" },
      images: { new: { image: "new.webp", alt: "New site" } },
      others: [{ name: "Other", url: "https://other.example/", started: "2023-01", section: "professional", image: "other.webp", alt: "Other site", description: "Other." }],
    },
  });
  const { status, stdout, stderr } = run();
  assert.equal(status, 0);
  assert.match(stdout, /3 repositories/);
  assert.match(stderr, /nosection has no "section"/);
  const list = json("list.json");
  assert.deepEqual(list.map((p) => p.name), ["New", "Other", "No Section", "Old"]);
  assert.deepEqual(list.map((p) => p.section), ["professional", "professional", "personal", "professional"]);
  assert.deepEqual(list[1], { name: "Other", url: "https://other.example/", date: "2023-01", section: "professional", description: "Other", kind: "Website", image: "other.webp", alt: "Other site" });
  assert.deepEqual([list[0].image, list[0].alt], ["new.webp", "New site"]);
  assert.equal(raw("skills.json"), SKILLS);
});

test("bad JSON or no repositories: a warning, exit 0 and nothing changed", async (t) => {
  for (const repos of ["{not json", [repo({ fork: true })]]) {
    const { run, raw } = setUp(t, { repos, config: { names: { thing: "Thing" } } });
    const { status, stdout, stderr } = run();
    assert.equal(status, 0);
    assert.equal(stdout, "");
    assert.match(stderr, /nothing changed/);
    assert.equal(raw("list.json"), OLD_LIST);
    assert.equal(raw("skills.json"), SKILLS);
  }
});

test("an unapproved repository stays off the list and is reported; --approve adds it", (t) => {
  const { run, json } = setUp(t, {
    repos: [repo({ name: "rss-feeds" }), repo({ name: "new-thing", created_at: "2025-01-01T00:00:00Z" })],
    config: { names: { "rss-feeds": "RSS Feeds" } },
  });
  const first = run().stdout;
  assert.match(first, /waiting for your approval/);
  assert.match(first, /new-thing → "New Thing"/);
  assert.deepEqual(json("list.json").map((p) => p.name), ["RSS Feeds"]);
  assert.match(run("--approve").stdout, /approved new-thing as "New Thing"/);
  assert.deepEqual(json("list.json").map((p) => p.name), ["New Thing", "RSS Feeds"]);
  assert.deepEqual(json("names.json").names, { "rss-feeds": "RSS Feeds", "new-thing": "New Thing" });
});
