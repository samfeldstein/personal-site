/*
  Adds the Content-Security-Policy to dist/_headers. Runs in `npm run build`,
  after Astro. The inline scripts and styles are allowed by their hashes, which
  change with their text, so the policy is made from the built pages. All pages
  share one policy. Astro's own option writes it to a <meta> tag instead, which
  can't stop other sites from framing the pages, and skips inline scripts.

  - The photo grid's style="--r: …" attributes are why style-src-attr allows
    inline ones; style-src is for browsers without the two newer names.
  - Cloudflare adds its Web Analytics script to the pages on its own. The script
    reports to this site's own /cdn-cgi/rum, but Cloudflare's documentation
    says to allow cloudflareinsights.com as well.
  - The header goes on every file. The only effect seen is that Chrome shows
    the sitemap without its folding arrows; search engines read it as before.
*/
import { createHash } from "node:crypto";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const pages = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith(".html")).map((file) => readFileSync(join(dist, file), "utf8"));

const hashes = (tag, skip = () => false) => {
  const found = pages.flatMap((html) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, "gi"))]);
  const inline = found.filter(([, attrs, text]) => text && !skip(attrs)).map(([, , text]) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`);
  return [...new Set(inline)].sort().join(" ");
};
// Structured data is never run, so the policy doesn't apply to it.
const scripts = hashes("script", (attrs) => attrs.includes("application/ld+json"));

const policy = [
  "default-src 'self'",
  `script-src 'self' ${scripts} https://static.cloudflareinsights.com`,
  "style-src 'self' 'unsafe-inline'",
  `style-src-elem 'self' ${hashes("style")}`,
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self' https://cloudflareinsights.com",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

const line = `  Content-Security-Policy: ${policy}`;
if (line.length > 2000) throw new Error(`csp: the policy is ${line.length} characters, and Cloudflare ignores lines over 2,000`);
appendFileSync(join(dist, "_headers"), `\n/*\n${line}\n`);
