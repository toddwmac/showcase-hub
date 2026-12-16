# EDU AI Hub

**A Project by [Center For Applied AI](https://www.centerforappliedai.com)**

A polished, static launch hub that organizes AI learning artifacts for higher-education
faculty and staff. Each artifact appears as a card where visitors can **take personal
notes** and **rate the content** (1–5 stars). Cards cover two kinds of artifacts:

- **Hub Pages** — HTML explainers/briefings hosted in this repository
- **External Links** — resources hosted anywhere on the web

The site is pure HTML/CSS/JavaScript with **no build step and no external
dependencies**, which makes it ideal for GitHub Pages.

---

## Features

| Feature | Detail |
| --- | --- |
| Card grid | Responsive layout with type badge, description, tags, source, and add date |
| Notes | Per-card notepad with automatic saving; a dot marks cards you've annotated |
| Ratings | 1–5 star rating per card; click the active star again to clear it |
| Search & filters | Free-text search, type filter (pages/links), topic tag chips |
| Sorting | Recently added, Title A–Z, Highest rated |
| Data portability | **Export my data / Import** buttons back up and restore notes + ratings as JSON |
| Collection stats | Header shows total resources, your note count, and your average rating |

### Where are notes and ratings stored?

In the visitor's **own browser** via `localStorage` — nothing is uploaded, and there is
no server-side account. This keeps the hub fully static and private, and means:

- Notes/ratings are per browser/device. Use **Export my data** on one device and
  **Import** on another to move them.
- Notes are keyed to each artifact's `id`, so keep ids stable when editing the manifest.

---

## Design

- **Palette** — deep navy (`#12304e`) with a gold accent (`#e5a33d`) on light paper
  (`#f2f5f8`), echoing a professional academic feel and the visual language of the
  explainers it indexes.
- **Typography** — serif display headings (Charter/Palatino/Georgia stack) over a clean
  sans-serif UI, all system fonts — zero webfont requests.
- **Chrome** — sticky top bar (brand + Center For Applied AI link), navy hero panel with
  live collection stats, toolbar with search/filter/sort, card grid, and a footer:
  *© 2025 Center For Applied AI · www.centerforappliedai.com*.
- **Accessibility** — semantic landmarks, `aria-live` regions, keyboard focus states,
  `/` shortcut for search, and `prefers-reduced-motion` support.

### Architecture

```
edu-hub/
├── index.html              # The hub app (shell + card template)
├── assets/
│   ├── styles.css          # All styling; design tokens in :root
│   └── app.js              # Rendering, filters, localStorage, export/import
├── data/
│   ├── artifacts.json      # ★ THE MANIFEST — single source of truth for cards
│   └── schema.json         # JSON Schema for validating manifest entries
├── *.html                  # Hub Pages (the artifacts themselves)
├── .nojekyll               # Serves repo files as-is on GitHub Pages
└── README.md
```

The entire UI is **data-driven**: `index.html` renders whatever
`data/artifacts.json` contains. Adding content never touches HTML or JS.

---

## Update process (adding content)

### A. Add a new Hub Page (hosted in this repo)

1. Create your artifact file, e.g. `my-new-explainer.html`, anywhere in the repo
   (root or a subfolder such as `pages/`).
2. Add an entry to `data/artifacts.json`:

   ```json
   {
     "id": "my-new-explainer",
     "title": "My New Explainer",
     "description": "One or two sentences shown on the card.",
     "type": "page",
     "url": "my-new-explainer.html",
     "source": "ChatGPT",
     "tags": ["AI Literacy", "Teaching"],
     "added": "2026-01-10"
   }
   ```

3. Commit and push — GitHub Pages redeploys automatically.

> **Tip:** the `url` for repo pages must be **repo-relative**
> (e.g. `my-new-explainer.html` or `pages/my-new-explainer.html`), *not* a leading-slash
> path — the site lives at `/edu-hub/` on GitHub Pages.

### B. Add an External Link

Same as above, but set `"type": "link"` and use the full URL:

```json
{
  "id": "educause-ai-landscape",
  "title": "EDUCAUSE AI Landscape Study",
  "description": "Annual benchmark of AI attitudes and adoption in higher education.",
  "type": "link",
  "url": "https://www.educause.edu/ai-landscape-study",
  "source": "EDUCAUSE",
  "tags": ["Trends", "Policy"],
  "added": "2026-01-10"
}
```

### Rules & conventions

- **`id`** — unique kebab-case slug; once published, never change it (visitor notes and
  ratings are keyed to it).
- **`added`** — `YYYY-MM-DD`; drives the default “Recently added” sort.
- **Validate** — check new JSON against `data/schema.json` (any JSON Schema-aware editor
  will do this automatically via the `$schema` reference), or just run:
  `python -c "import json;json.load(open('data/artifacts.json'))"`.
- **Retiring content** — delete its manifest entry (and file, if a page). Old notes on a
  visitor's device are simply ignored.

---

## Hosting on GitHub Pages

This repository is deployed as a **static site from the `main` branch** (repo root).
The `.nojekyll` file tells GitHub Pages to serve everything as-is, no Jekyll processing.

- **Live URL:** `https://toddwmac.github.io/edu-hub/`
- **Settings:** *Repository → Settings → Pages → Source: `main` branch, `/ (root)`*

### Redeployment

Every push to `main` is published automatically within a minute or two — no build or
release step required.

### Local preview

Because the manifest is fetched with `fetch()`, open the site over HTTP rather than via
`file://`:

```bash
# from the repo root
python -m http.server 8080
# then visit http://localhost:8080
```

(or `npx serve`, VS Code Live Server, etc.)

---

## Credits

Artifacts in this collection were produced with a range of AI assistants (ChatGPT,
Gemini, Claude) and curated by the Center For Applied AI for United States University
faculty and staff.

© 2025 Center For Applied AI · [www.centerforappliedai.com](https://www.centerforappliedai.com)
