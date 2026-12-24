/*
  Checks the built site in dist/, so run `npm run build` first (the pre-push
  hook and CI do). It covers what's particular to this site, and that every
  link and file resolves; the static-site-stack skill's check.mjs covers the
  rest (titles, canonicals, sitemap, script and host rules, size budgets).
*/
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import config from "../site.config.json" with { type: "json" };
import about from "../src/data/about.json" with { type: "json" };
import approved from "../scripts/projects.json" with { type: "json" };

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = process.env.SITE_DIST ?? join(root, "dist");
const inDist = (path) => join(dist, path);

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0", copy: "©" };
const decode = (text) =>
  text.replace(/&(#x[\da-f]+|#\d+|[a-z][a-z\d]*);/gi, (all, ref) => {
    if (ref[0] !== "#") {
      assert.ok(ref in ENTITIES, `${all} isn't in ENTITIES in test/site.test.mjs; add it, or type the character itself`);
      return ENTITIES[ref];
    }
    return String.fromCodePoint(/^#x/i.test(ref) ? parseInt(ref.slice(2), 16) : Number(ref.slice(1)));
  });

function tagsIn(html) {
  return [...html.matchAll(/<([a-z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi)].map(([, name, rest]) => ({
    name: name.toLowerCase(),
    attrs: Object.fromEntries(
      [...rest.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)].map((m) => [m[1].toLowerCase(), decode(m[2] ?? m[3] ?? m[4] ?? "")]),
    ),
  }));
}

const pages = [];

before(() => {
  assert.ok(existsSync(inDist("index.html")), "There is no built site in dist/. Run `npm run build`, then the tests.");
  if (!process.env.SITE_DIST) {
    const built = statSync(inDist("index.html")).mtimeMs;
    const newer = readdirSync(join(root, "src"), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name))
      .find((file) => statSync(file).mtimeMs > built);
    assert.ok(!newer, `dist/ is older than ${newer}. Run \`npm run build\`, then the tests.`);
  }
  for (const name of readdirSync(dist, { recursive: true }).filter((file) => file.endsWith(".html"))) {
    const html = readFileSync(inDist(name), "utf8");
    const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
    const markup = html.replace(/(<(script|style)\b[^>]*>)[\s\S]*?(<\/\2>)/gi, "$1$3");
    const tags = tagsIn(markup);
    pages.push({
      path: `/${name.replace(/index\.html$/, "")}`,
      html,
      styles,
      markup,
      tags,
      ids: tags.flatMap((tag) => tag.attrs.id ?? []),
      text: decode(markup.replace(/^[\s\S]*?<body\b[^>]*>/i, "").replace(/<[^>]*>/g, " ")),
    });
  }
});

const page = (path) => pages.find((p) => p.path === path);

/** Fails with every problem found, one per line. */
const none = (problems) => assert.equal(problems.join("\n"), "");

test("the five pages are there, and only the 404 page is kept out of search", () => {
  assert.deepEqual(pages.map((p) => p.path).sort(), ["/", "/404.html", "/code/", "/photos/", "/published-writing/"]);
  const noindex = pages.filter((p) => p.tags.some((t) => t.name === "meta" && t.attrs.name === "robots" && /noindex/.test(t.attrs.content)));
  assert.deepEqual(noindex.map((p) => p.path), ["/404.html"]);
});

test("each page has one main for the skip link, no repeated ids, no link inside a link, and alt text on every image", () => {
  none(
    pages.flatMap((p) => {
      const mains = p.tags.filter((t) => t.name === "main");
      return [
        ...(mains.length === 1 && mains[0].attrs.id === "main-content" ? [] : [`${p.path} needs exactly one <main id="main-content">`]),
        ...p.ids.filter((id, i) => p.ids.indexOf(id) !== i).map((id) => `${p.path} repeats the id ${id}`),
        ...(p.markup.match(/<a\s(?:(?!<\/a>)[\s\S])*?<a\s[^>]*>/g) ?? []).map((link) => `${p.path} has a link inside a link: ${link.slice(-80)}`),
        ...p.tags.filter((t) => t.name === "img" && t.attrs.alt === undefined).map((t) => `${p.path} has no alt on ${t.attrs.src}`),
      ];
    }),
  );
});

test("every link, image and file reference on the site resolves, and page links end in a slash", () => {
  const problems = [];
  const check = (from, raw) => {
    if (/^(mailto:|tel:|data:)/i.test(raw)) return;
    const base = new URL(from.path ?? "/", config.siteUrl);
    const url = new URL(raw, base);
    if (url.origin !== base.origin) return;
    const path = decodeURIComponent(url.pathname);
    const target = page(path);
    if (!target && existsSync(inDist(join(path, "index.html")))) problems.push(`${base.pathname}: ${raw} should end in a slash`);
    else if (!target && !(existsSync(inDist(path)) && statSync(inDist(path)).isFile())) problems.push(`${base.pathname}: ${raw} doesn't exist`);
    const id = decodeURIComponent(url.hash.slice(1));
    if (target && id && !target.ids.includes(id)) problems.push(`${base.pathname}: ${raw} points at an id that isn't there`);
  };
  for (const p of pages) {
    for (const { name, attrs } of p.tags) {
      for (const attr of ["href", "src", "poster", "action"]) if (attrs[attr]) check(p, attrs[attr]);
      for (const candidate of (attrs.srcset ?? "").split(",").filter(Boolean)) check(p, candidate.trim().split(/\s+/)[0]);
      if (name === "meta" && /^(og:image|og:url|twitter:image)$/.test(attrs.property ?? attrs.name)) check(p, attrs.content);
    }
    for (const [, url] of p.styles.matchAll(/url\(\s*['"]?([^'")]+)/g)) if (!url.startsWith("#")) check(p, url);
  }
  for (const icon of JSON.parse(readFileSync(inDist("site.webmanifest"), "utf8")).icons) check({}, icon.src);
  none(problems);
});

test("every character shown is in the site's fonts, the quotes included", () => {
  const ranges = [...page("/").styles.matchAll(/unicode-range:([^;}]+)/g)].flatMap(([, list]) =>
    list.split(",").map((part) => part.trim().replace(/^U\+/i, "").split("-").map((n) => parseInt(n, 16))),
  );
  assert.ok(ranges.length, "no unicode-range in the page's CSS");
  const missing = (text) => [...new Set(text)].filter((ch) => /[^\s\p{Cc}\u00ad]/u.test(ch) && !ranges.some(([a, b = a]) => ch.codePointAt(0) >= a && ch.codePointAt(0) <= b));
  const texts = [...pages.map((p) => [p.path, p.text]), ["src/scripts/quote.js", readFileSync(join(root, "src/scripts/quote.js"), "utf8")]];
  none(texts.flatMap(([where, text]) => missing(text).map((ch) => `${where}: ${ch} (U+${ch.codePointAt(0).toString(16).toUpperCase()}) isn't in the fonts`)));
});

test("every email address on the site is an approved one", () => {
  none(pages.flatMap((p) => (p.markup.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []).filter((email) => !about.emails.includes(email)).map((email) => `${p.path}: ${email}`)));
});

test("pages carry no HTML comments, and their JSON is valid", () => {
  none(pages.filter((p) => p.markup.includes("<!--")).map((p) => p.path));
  for (const p of pages) for (const [, json] of p.html.matchAll(/<script\b[^>]*type="(?:application\/ld\+json|speculationrules)"[^>]*>([\s\S]*?)<\/script>/g)) assert.doesNotThrow(() => JSON.parse(json), p.path);
});

test("the stylesheets close every brace, which the build doesn't check", () => {
  const dir = join(root, "src/styles");
  const count = (css, brace) => css.split(brace).length - 1;
  none(
    readdirSync(dir).filter((name) => {
      const css = readFileSync(join(dir, name), "utf8").replace(/\/\*[\s\S]*?\*\/|"[^"\n]*"|'[^'\n]*'/g, "");
      return count(css, "{") !== count(css, "}");
    }),
  );
});

test("each page's CSS runs base, then book, then its own", () => {
  const own = { "/": ".cover{", "/404.html": ".erratum{", "/code/": ".hire{", "/photos/": ".gallery{", "/published-writing/": "" };
  for (const p of pages) {
    const order = ["overflow-y:scroll", "@font-face", own[p.path]].filter(Boolean).map((rule) => p.styles.indexOf(rule));
    assert.ok(!order.includes(-1), `${p.path}: a stylesheet is missing`);
    assert.deepEqual(order, order.toSorted((a, b) => a - b), `${p.path}: the stylesheets are out of order`);
  }
});

test("the Code page shows only approved projects, with their approved images and dates", () => {
  const code = page("/code/");
  const others = approved.others ?? [];
  const names = [...Object.values(approved.names), ...others.map((o) => o.name)];
  const shown = [...code.markup.matchAll(/<cite class="work-title">([^<]*)<\/cite>/g)].map((m) => decode(m[1]));
  assert.ok(shown.length, "no projects on the page");
  none(shown.filter((name) => !names.includes(name)).map((name) => `${name} isn't an approved name`));

  const pictures = [...Object.values(approved.images), ...others].filter((p) => p.image).map((p) => `/img/projects/${p.image} ${p.alt}`);
  const images = code.tags.filter((t) => t.name === "img" && t.attrs.src.startsWith("/img/projects/"));
  assert.ok(images.length, "no project images on the page");
  none(images.map((t) => `${t.attrs.src} ${t.attrs.alt}`).filter((picture) => !pictures.includes(picture)));
  none(code.tags.filter((t) => t.name === "time" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(t.attrs.datetime)).map((t) => `datetime ${t.attrs.datetime}`));
  none(code.tags.filter((t) => t.name === "a" && /\.github\.io(?:[/:?#]|$)/i.test(t.attrs.href)).map((t) => `${t.attrs.href} is a GitHub Pages site; link to its repository ("linkToRepo" in scripts/projects.json)`));
});

test("the skills are plain names, with no \"and\"", () => {
  const line = page("/code/").markup.match(/<section class="skills"[\s\S]*?<p>([^<]*)<\/p>/)?.[1];
  assert.ok(line, "no skills on the Code page");
  assert.doesNotMatch(line, /(?:^|[\s,])and\s/i);
});

test("every project image and gallery photo is used, and project images stay under 80 KB", () => {
  const used = new Set(pages.flatMap((p) => p.tags.flatMap(({ attrs }) => [attrs.src, attrs.href, ...(attrs.srcset ?? "").split(",").map((part) => part.trim().split(/\s+/)[0])])));
  const files = (dir) => readdirSync(inDist(dir)).filter((name) => !name.startsWith(".")).map((name) => `/${dir}/${name}`);
  none([...files("img/projects"), ...files("img/photos")].filter((file) => !used.has(file)).map((file) => `${file} isn't used on any page`));
  none(files("img/projects").filter((file) => statSync(inDist(file)).size > 80 * 1024).map((file) => `${file} is over 80 KB`));
});

test("each image's width and height in the HTML have the shape of its files", async () => {
  const images = new Map();
  for (const p of pages) {
    for (const { name, attrs } of p.tags) {
      if (name !== "img" || !attrs.src?.startsWith("/")) continue;
      for (const url of [attrs.src, ...(attrs.srcset ?? "").split(",").map((part) => part.trim().split(/\s+/)[0])].filter(Boolean)) {
        images.set(`${url} ${attrs.width}x${attrs.height}`, { page: p.path, url, width: Number(attrs.width), height: Number(attrs.height) });
      }
    }
  }
  assert.ok(images.size > 0, "no images found");
  const problems = await Promise.all(
    [...images.values()].map(async ({ page: path, url, width, height }) => {
      const file = await sharp(inDist(url)).metadata();
      if (!width || !height) return url.endsWith(".svg") ? null : `${path}: ${url} has no width or height`;
      // Resizing rounds the height, by up to 2 pixels when sharp shrinks a JPEG as it loads.
      return Math.abs((file.width * height) / width - file.height) <= 2 ? null : `${path}: ${url} is ${file.width}x${file.height}, but the HTML says ${width}x${height}`;
    }),
  );
  none(problems.filter(Boolean));
});

test("the redirects stay under Cloudflare's limits, lead to real files, and hide none that the site serves", () => {
  const rules = readFileSync(inDist("_redirects"), "utf8").split("\n").map((line) => line.trim()).filter((line) => line && !line.startsWith("#")).map((line) => line.split(/\s+/));
  // Cloudflare counts every rule after the first one with a placeholder, and ignores those past 100.
  const first = rules.findIndex(([from]) => /[*]|:[A-Za-z]/.test(from));
  const dynamic = first < 0 ? 0 : rules.length - first;
  assert.ok(dynamic <= 100, `${dynamic} redirects from the first one with a placeholder on, and Cloudflare ignores those after 100`);
  none(rules.filter(([, to]) => to.startsWith("/") && !to.includes(":")).filter(([, to]) => !existsSync(inDist(to.endsWith("/") ? `${to}index.html` : to))).map(([from, to]) => `${from} leads to ${to}, which isn't there`));
  const served = readdirSync(dist, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => `/${relative(dist, join(entry.parentPath, entry.name))}`);
  const addresses = [...served, ...served.filter((file) => file.endsWith("/index.html")).map((file) => file.slice(0, -"index.html".length))];
  for (const [from] of rules) {
    const pattern = new RegExp(`^${from.split(/(\*|:[A-Za-z]\w*)/).map((part, i) => (i % 2 ? (part === "*" ? ".*" : "[^/]+") : part.replace(/[.\\+?^${}()|[\]]/g, "\\$&"))).join("")}$`);
    none(addresses.filter((address) => pattern.test(address)).map((address) => `${from} hides ${address}`));
  }
});

test("the Content-Security-Policy is the one we chose, and allows each inline script and style by its hash", () => {
  const headers = readFileSync(inDist("_headers"), "utf8");
  assert.equal(headers.match(/Content-Security-Policy/gi)?.length, 1, "dist/_headers should have one Content-Security-Policy; scripts/csp.mjs writes it in the build");
  const policy = headers.match(/^\/\*\n {2}Content-Security-Policy: (.+)$/m)?.[1];
  assert.ok(policy, "the Content-Security-Policy isn't under /*, so it doesn't cover every page");
  assert.deepEqual(policy.replace(/ 'sha256-[^']+'/g, "").split("; "), [
    "default-src 'self'",
    "script-src 'self' https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline'",
    "style-src-elem 'self'",
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "connect-src 'self' https://cloudflareinsights.com",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ]);
  const directive = (name) => policy.split("; ").find((part) => part.startsWith(`${name} `));
  const allowed = { script: directive("script-src"), style: directive("style-src-elem") };
  for (const p of pages) {
    const inline = [...p.html.matchAll(/<(script|style)([^>]*)>([^]*?)<\/\1>/g)].filter(([, , attrs, text]) => text && !attrs.includes("ld+json"));
    assert.ok(inline.length >= 3, `${p.path}: found only ${inline.length} inline scripts and styles`);
    none(inline.filter(([, tag, , text]) => !allowed[tag].includes(`'sha256-${createHash("sha256").update(text).digest("base64")}'`)).map(([, tag, , text]) => `${p.path}: the policy has no hash for the ${tag} that starts ${text.trim().slice(0, 60)}`));
  }
});
