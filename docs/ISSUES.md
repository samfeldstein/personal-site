# Issues

Known problems and small cleanups found during a site review on 2026-10-13, updated after the plain HTML rebuild.

## Bugs

- [x] **Font preloads never render.** Pages passed `preloadFonts` to the Astro layout, which never forwarded it to the head, and the 404 page passed `["cormorant, noto-sans"]` as one string. (Fixed in the plain HTML rebuild: each page’s `fonts` list in its page comment becomes preload links.)
- [x] **Empty résumé sections.** Six variants listed plain strings instead of `key:` objects, so their Relevant Experience, Other Experience, and Projects entries rendered empty. (Fixed in the plain HTML rebuild.)
- [x] **Broken "Download PDF" links.** Six variants pointed at PDFs that don’t exist or had leading-slash paths. (Fixed in the plain HTML rebuild: the link only appears when the PDF exists, on 5 of the 13 résumés.)
- [x] **Legacy redirects point to a missing page.** `/web-development-projects` and `/projects` went to `/websites`, which doesn’t exist. (Fixed in the plain HTML rebuild: they go to `/code/`, and `/gallery` to `/photos/`, with trailing slashes.)
- [x] **Project links on the Code page and in the head:** wrong `source` for Little Peaks Pediatric Therapy, mixed `notebook.`/`notes.` domains, and an Atom type on an RSS feed.
- [x] **404 page read "pleaseemail me."** (Fixed in the plain HTML rebuild.)
- [ ] **Search Console: "Duplicate, Google chose different canonical than user."** Reported by Search Console on 2026-12-01 as a new reason some pages aren't indexed. Which pages, and why, is unchecked: start from the [Page indexing report](https://search.google.com/search-console/index?resource_id=sc-domain:samfeldstein.xyz) (the owner opens it and shares the affected URLs).

## Cleanup

- [x] **Unused components, dependencies, and jampack config.** (Fixed in the plain HTML rebuild: none of them were ported.)
- [x] **Gallery sort comment is backwards.** (Fixed in the plain HTML rebuild: the comment is gone; [scripts/photos.mjs](../scripts/photos.mjs) sorts newest first.)
- [x] **Old OSINT log page.** (Fixed in the plain HTML rebuild: not ported.)
- [x] **Committed image cache and slow builds.** `node_modules/.astro/` (about 1,450 processed gallery images) was committed. (Fixed in the plain HTML rebuild: removed, and builds no longer process images. Git history is still about 480 MB; rewriting it is optional.)
- [x] **Unused Bridgy Fed redirects.** (Fixed in the plain HTML rebuild: removed.)
- [x] **Unreferenced résumé PDFs.** (All 10 PDFs deleted on 2026-11-25, with their `_headers` entry.) No résumé page links the customer-success, page-designer, support-specialist, writer-developer, or writer-editor PDFs in [site/static/resumes/](../site/static/resumes/). They’re still public at their URLs. Keep them if you’ve sent those links out; otherwise remove them.
- [x] **Old email address in résumé PDFs.** (Moot: the PDFs were deleted on 2026-11-25.) The site uses sam@samfeldstein.com, but every PDF in [site/static/resumes/](../site/static/resumes/) shows an older address (samfeldstein@pm.me, or sam@samfeldstein.xyz in the support-specialist PDF). Re-export the ones you still use and delete the rest.
- [x] **Decide which résumé variants to keep.** (Résumé pages disabled on 2026-10-17 and kept in [_archive/resumes/](../_archive/resumes/); see [ROADMAP.md](ROADMAP.md).)
- [x] **Web manifest colors.** (Cloth and paper colors since the book redesign.)
- [x] **Fallback font name mismatch.** (Gone with the book redesign: Noto Serif and its fallback are no longer used.)

## Content

- [x] **Typo in the site description.** "Sam Feldstein is human being based in Denver, CO." is missing "a". It’s in `site.description` in [shared/facts.json](../shared/facts.json) and in the home page comment in [site/index.html](../site/index.html). Fix both, then run `node scripts/sync.mjs`.
- [x] **Typo on Published Writing.** The description in the page comment of [site/published-writing/index.html](../site/published-writing/index.html) reads "My publish writing". Fix it, then run `node scripts/sync.mjs`.
- [x] **Home footer wording.** ("Powered by Astro" replaced with a colophon on home and Code, in [shared/credit.html](../shared/credit.html).)
- [x] **Photo locations.** All 89 photos have one (2026-11-25), set in Lightroom; `scripts/photos.mjs` refuses a photo without one.
- [ ] **Gallery image URLs changed.** Photos moved from `/_astro/*` to `/img/photos/*`. Image search will reindex them; old image links won’t resolve.
- [x] **Review the Code page portfolio.** (The list is now generated from public GitHub repositories by `scripts/projects.mjs`, with names approved in `scripts/projects.json`.)

## From the October 2026 audits (owner)

- [x] **GitHub repo description.** (Set 2026-11-25 to "My personal site. Plain HTML, CSS, and JavaScript, hosted on Cloudflare.") personal-site said "built with Astro"; update it on GitHub (the lowercase "rss" in rss-feeds stays). (Renamed to personal-site, shown as "Personal Site".)
- [x] **Private captions** (Sam, 2026-11-25): captions stay private in Lightroom; the site's alt text comes from Lightroom's Alt Text field. Lightroom exports to `~/Pictures/lightroom-photos/website-export`, outside the repo, so exports (with captions and GPS) never reach GitHub; `photos/` is no longer tracked.
- [x] **Automated photo metadata check** (Sam, 2026-11-25): `scripts/photos.mjs` stops before changing anything when a photo has no title, Alt Text, or location, and `scripts/check.mjs` fails the build when a gallery photo on the page lacks one. No build-time check can tell a caption from Alt Text in `alt=`; that rests on photos.mjs reading only Alt Text.
- [x] **Photo alt-text typos.** Fixed in Lightroom's Alt Text (2026-11-25); arches-national-monument was removed and the two Barksdale's photos have their own text.
- [ ] **Presswork's structured data** names its founder as a bare Person; link it to `https://samfeldstein.xyz/#person`. Now Presswork's roadmap item (i) (`docs/handoff.md` in the presswork repo, added 2026-11-25).
- [x] **Favicons.** (Gilt "SF" in Cormorant Garamond on the cover cloth, 2026-10-17.)
- [ ] **Cloudflare dashboard:** keep Web Analytics on (cookieless; Presswork kept it too) and Bot Fight Mode off (its injected script dropped Presswork's Lighthouse Best Practices to 81). The colophon now says only "No cookies."

