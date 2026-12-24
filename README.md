# Sam Feldstein’s Personal Site

The source for [samfeldstein.com](https://samfeldstein.com), home to my published writing, photography, and coding projects.

I keep this repo public mainly as a code sample. You’re welcome to read it, borrow from it, or fork it. The content is mine.

## The idea

The site is set like an old book. The home page is a cloth-bound cover, and scrolling turns to a contents page, with dotted leaders running to page numbers. Each section is a chapter: Code is a list of projects pulled from GitHub, Photography is a mosaic of photos you can open full screen, and Published Writing is a list of works. Every page ends with an epigraph (a random quote from my collection) and a colophon. The 404 page is an erratum slip.

Everything is set in Cormorant Garamond, with real small caps, old-style figures, and historical ligatures. The colors are aged paper, iron-gall ink, and a little vermilion. The site follows your system’s light or dark setting.

## Stack

- [Astro](https://astro.build), with static output: every page is plain HTML. Plain CSS, and two small scripts.
- A few small Node scripts that update the project list, the photos, and the Lighthouse scores, and tests that check the built pages.
- Cloudflare Workers static assets for hosting. Cloudflare builds and deploys from GitHub on every push.

The site ran on Astro until October 2026. I rebuilt it as plain files, the same way I rebuilt [presswork.dev](https://github.com/samfeldstein/presswork-web-co), and then redesigned it as a book. That story is in [docs/makeover-report.md](docs/makeover-report.md). In December 2026 I moved the book back to Astro, with the same design and the same addresses.

## How it works

### Shared parts

Pages live in `src/pages/`. Anything that appears on more than one page is a component or part of the layout: [Base.astro](src/layouts/Base.astro) holds the head tags, the running head, and the end matter, and `src/components/` holds the chapter opener, a list entry, the gallery, and the epigraph and colophon. Astro builds them into `dist/`, inlines each page’s CSS, gives the scripts hashed names so they can be cached for good, and writes the sitemaps.

The shared book styles are in [src/styles/book.css](src/styles/book.css), and a page gets its own stylesheet only when it needs one. The photos, projects, skills, and scores are JSON files in `src/data/`, and the build stops if one of them is missing something a page needs, like a photo’s alt text.

### Checks

Before anything is pushed, a git hook builds the site and checks the result, and GitHub runs the tests again on every push. Between them they check that:

- every page has one `<h1>`, one `<main>`, a title and a description, and every image has alt text;
- internal links and asset paths resolve;
- every character on every page is covered by the font subset I ship;
- each page stays under a gzipped size budget;
- scripts load as modules, and nothing loads from a host that isn’t on an allowlist;
- only projects I’ve approved are on the Code page.

The hook and its general checks are shared by all my sites, so they aren’t in this repo. What’s particular to this site is in [test/site.test.mjs](test/site.test.mjs).

### Projects from GitHub

The Code page lists my public GitHub repositories, plus a few client sites. [scripts/projects.mjs](scripts/projects.mjs) fetches the repositories and writes the list, newest first. I run it on my computer and commit the result, and once a month a GitHub Action runs it and opens a pull request. Cloudflare never runs it. Before a new repository appears, I approve its display name in [projects.json](scripts/projects.json). Until then, the script reports it with a suggested name, and the page goes on without it. A project older than its repository gets its real start month in `scripts/projects.json`. The script also flags any language that makes up a fifth or more of a repository but is missing from the skills line and adds it, asking me first when I run it myself. I put it in order by hand. If GitHub can’t be reached, the list stays as it was.

### Photo gallery

The Photography page is built from what I export from Lightroom. The exports stay outside this repo, and [scripts/photos.mjs](scripts/photos.mjs) reads each photo’s title, alt text, date, and location with ExifTool, writes AVIF copies at several widths into `public/img/photos/`, and lists them, newest first, in `src/data/photos.json`. I write alt text once in Lightroom and it carries through to the site, while captions stay private. If a photo is missing a title, alt text, or location, the script stops and lists it.

The gallery is a justified mosaic: each row fills the width at one height, and every photo keeps its own shape. Hovering or focusing a photo shows its title, location, and date. Clicking opens it full screen in a `<dialog>`, with arrow keys to move through photos and Escape to close. Without JavaScript, each photo is still a plain link to the full image.

### Quote generator

The epigraph shows a random quote from my collection of lines from books, comics, films, poems, and songs. [quote.js](src/scripts/quote.js) picks one in the browser and builds the attribution from whichever fields the quote has. Titles of short works like poems and songs get quotation marks instead of italics.

### Lighthouse scores

The colophon shows the site’s own Lighthouse scores. I run Lighthouse (mobile) and pass the numbers to [scripts/lighthouse.mjs](scripts/lighthouse.mjs), which writes them into `src/data/lighthouse.json`. Without numbers, it calls the PageSpeed Insights API instead.

### Hosting

- **Build.** Cloudflare runs `npm run build` on every push and deploys the `dist/` folder. A build that fails never deploys.
- **Prefetch.** Speculation Rules prefetch internal links in Chromium, and a small script adds `<link rel="prefetch">` elsewhere. Cross-document view transitions smooth out page changes.
- **Caching.** [public/_headers](public/_headers) caches fonts and scripts for good, and images for a shorter time.
- **Old URLs.** [public/_redirects](public/_redirects) keeps links to earlier versions of the site working.

## Project structure

```text
├── src/
│   ├── pages/          index, code, photos, published-writing, 404, robots.txt
│   ├── layouts/        Base.astro, the frame of every page
│   ├── components/     Chapter opener, list entry, gallery, end matter
│   ├── data/           Photos, projects, skills, scores, name and emails (JSON)
│   ├── lib/            Dates, image sizes, and the checks on the data
│   ├── scripts/        quote.js, gallery.js
│   └── styles/         base.css, book.css, and one file per page that needs it
├── public/             Copied as is: photos, fonts, icons, _headers, _redirects
├── scripts/            projects.mjs + projects.json (the Code page's project list and approved names),
│                       photos.mjs (builds the gallery from my Lightroom exports),
│                       lighthouse.mjs (writes the scores), screenshots.mjs (project pictures)
│                       csp.mjs and version.mjs (run by the build: the security header, the commit)
├── test/               Tests for the scripts and the built pages
├── docs/               History (plan, report, old issues) and the backup script
├── _archive/           Pages taken off the site but kept (résumés)
├── astro.config.mjs
└── site.config.json    Address, time zone, and settings for the checks
```

## Running it locally

```bash
npm install
npm run dev
```

`npm run preview` builds the site and serves it the way Cloudflare does, with its redirects and headers.

Before committing:

```bash
npm run build && npm test
```

After exporting from Lightroom:

```bash
npm run photos
```

To refresh the project list, and see any new repositories waiting for a name:

```bash
npm run projects
```

## Reuse

The code is here to learn from and borrow. The writing and photos are mine, so please don’t republish them as your own.
