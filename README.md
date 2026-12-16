# Applied AI Labs - Showcase Hub

**A Project by [Center For Applied AI](https://www.centerforappliedai.com)**

A polished, static launch hub that organizes AI learning artifacts for higher-education
faculty and staff. Each artifact appears as a card where visitors can **take personal
notes** and **rate the content** (1–5 stars). Cards cover two kinds of artifacts:

- **Internal Links** — HTML explainers/briefings hosted in this repository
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
| Data portability | **My Notes pane** exports notes & ratings as readable **Markdown / HTML / plain-text** documents; JSON backup/import moves data between browsers |
| Collection stats | Header shows total resources, your note count, and your average rating |
| My Notes pane | Visible **“My notes”** button opens a reader pane: every noted/rated card in one scrollable view with inline editing, jump-to-card, and document exports |
| Brief comparisons | Cards produced for the same client brief carry a **Comparison · N AI designs** chip that filters the grid to that brief’s designs side by side |
| Staging signage | Hero chip (**Client review staging · PCU demonstration**) opens a step-by-step reviewer guide |
| Curator Mode | Hidden local card editor (add/edit/delete drafts with export for repo publishing — see below) |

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
│   ├── app.js              # Rendering, filters, localStorage, note persistence
│   ├── editor.css          # Drawer design system (Curator + My Notes panes)
│   ├── editor.js           # Curator Mode: local card draft editor + change-set export
│   └── notes.js            # My Notes pane: reviewer guide, exports, aggregation input
├── tools/
│   └── aggregate-reviews.py  # Merges reviewer exports into one decision report
├── data/
│   ├── artifacts.json      # ★ THE MANIFEST — single source of truth for cards
│   └── schema.json         # JSON Schema for validating manifest entries
├── *.html                  # Internal pages (the artifacts themselves)
├── .nojekyll               # Serves repo files as-is on GitHub Pages
└── README.md
```

The entire UI is **data-driven**: `index.html` renders whatever
`data/artifacts.json` contains. Adding content never touches HTML or JS.

---

## Update process (adding content)

### A. Add a new Internal Link (hosted page)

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
  visitor's device are simply ignored (they key to ids that no longer render).

---

## Hosting on GitHub Pages

This repository is deployed as a **static site from the `main` branch** (repo root).
The `.nojekyll` file tells GitHub Pages to serve everything as-is, no Jekyll processing.

- **Live URL:** `https://toddwmac.github.io/showcase-hub/`
- **Settings:** *Repository → Settings → Pages → Source: `main` branch, `/ (root)`*

### Redeployment

Every push to `main` is published automatically within a minute or two — no build or
release step required.

### OneDrive backup

A backup script creates a dated zip of the entire repository (including git history)
into OneDrive:

```powershell
powershell -ExecutionPolicy Bypass -File tools\backup-to-onedrive.ps1
```

Backups land in `C:\Users\toddw\OneDrive\Dev_Projects\beelink-dev-proj-backups` as
`showcase-hub-<date>_<time>_<commit>.zip`. Run it manually whenever you want a snapshot.

### Cache busting

Static assets are loaded with version query strings (e.g. `assets/app.js?v=13`). When
you modify any JS/CSS, bump every `?v=` value in `index.html` (and the matching
`DATA_URL` in `assets/app.js`) so returning visitors' browsers fetch the fresh files
instead of serving stale cached copies, which can otherwise cause version mismatches
between the HTML and the scripts.

---

## Migration & local setup (December 2026)

This project began as the **EDU AI Hub** (`edu-hub`), built for United States University
staff, and was rebranded to the **Applied AI Labs - Showcase Hub** (`showcase-hub`) as
its scope broadened to a general PCU demonstration environment for client engagements.

- **Primary working copy:** `C:\beelink-local-dev-projects\showcase-hub` — a native
  git clone, deliberately located **outside OneDrive** so `.git` is never touched by a
  sync engine.
- **Backups:** run `tools/backup-to-onedrive.ps1` (see above) to snapshot the whole
  repository, including history, into OneDrive as dated zips.
- **Former OneDrive home** (`...\OneDrive\Projects and Orgs\Applied AI\Client_Content\
  USU stuff\Staff Explainers`) is retired and kept only as a frozen archive. Its git
  remote still points at the old `edu-hub` URL — GitHub redirects git traffic, but do
  not push from that folder.
- **URL changes from the rename:** repository web links (`github.com/toddwmac/edu-hub`)
  redirect automatically; the old Pages URL (`toddwmac.github.io/edu-hub/`) does **not**
  — update any bookmarks or shared links to the new `showcase-hub/` address.
- **Internal identifiers unchanged on purpose:** `edu-hub.*` localStorage keys and the
  `edu-hub-review` export marker keep existing reviewer notes/ratings working across
  the rename. New code should not add further `edu-hub` identifiers.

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

## My Notes pane (reading, editing & exporting your notes)

The **“✎ My notes”** button in the toolbar (shortcut **Alt+N**) opens a drawer that
aggregates everything the visitor has noted or rated:

- **Read** — every noted/rated card in one place, sorted by last-updated, with star
  ratings, timestamps, tags, and links to open the original resource.
- **Edit inline** — notes can be rewritten right in the pane; card faces, snippets, and
  the header stats stay in sync (autosave, same `localStorage` store as the cards).
- **Jump to card** — “Open on card ↧” closes the pane, scrolls to the card, and focuses
  its notes panel.
- **Export as documents** (filenames date-stamped, e.g. `showcase-hub-review-2026-01-10`):

  | Format | File | Best for |
  | --- | --- | --- |
  | **Markdown** | `.md` | Pasting into Notion/Obsidian/GitHub, long-term notes |
  | **HTML** | `.html` | A standalone, styled, printable document (opens in any browser) |
  | **Plain text** | `.txt` | Universal fallback, email-friendly |

  JSON no longer appears in the export flow — it survives only as a small
  **Download JSON backup / Import JSON backup** pair inside the pane, for moving notes
  between browsers (exports above are for humans; JSON is for machines).

On the cards themselves, taking notes got lighter too: a saved note shows a two-line
**gold-edged snippet** on the card face — click it to jump straight back into the note.

---

## Reviewer workflow (client staging)

The hub doubles as a staging area where client staff review competing AI-produced
designs for the same brief. PCU (Park City University) is a fictitious institution used
by Center For Applied AI / Applied AI Labs for these demonstrations; per-artifact look
and feel stays intentionally unique because the variation itself is the showcase.

**For reviewers** — the hero chip (**Client review staging · PCU demonstration**) and
the guide at the top of the My Notes pane walk through it:

1. Browse the cards; each is a different AI model's response to the same brief
   (the **Comparison · N AI designs** chip on a card filters the grid to that brief).
2. Open artifacts, rate with stars, leave notes.
3. Type your name in the My Notes pane, click **Download Markdown** — the document is
   your finished review (human-readable, with a machine-readable appendix at the end).
4. Send it to your Center For Applied AI contact.

**For the maintainer** — collect the reviewer packets (or JSON backups) and run:

```bash
python tools/aggregate-reviews.py reviews/*.md reviews/*.json -o review-report.md
```

The tool (stdlib-only Python) parses each packet — both the Markdown appendix and the
JSON backups work — merges votes and comments by artifact id, and writes a Markdown
decision report: a ranking table (average rating, vote count) followed by every
reviewer's rating and comments per design. Duplicate reviewers: the later file wins.

### Review metadata in the manifest

Optional per-artifact fields (see `data/schema.json`):

- `briefId` — groups artifacts produced for the same client brief (briefs are defined
  in the manifest's top-level `briefs` object with a title and short text).
- `reviewStatus` — `draft`, `under-review`, `shortlisted`, `selected`, or `rejected`.
- `clientVisible` — set `false` to hide an artifact from visitors entirely (selective
  exposure per client engagement). Defaults to `true`.

---

## Curator Mode (hidden local card editor)

A drafting layer for the site maintainer: **add, edit, and delete cards from the running
hub**, preview changes instantly, then export a JSON change set to be merged into the
repo. It is deliberately hidden — no visible button — and completely local:

- **Open it:** append `#editor` to the site URL, press **Ctrl+Alt+E** anywhere on the page,
  or click the small **✎ pencil icon** in the foot of the My Notes pane.
- **Where drafts live:** `localStorage` key `edu-hub.editor.v1` — an ops list
  (`upsert` entries carrying the full artifact, `delete` entries by id). The hub renders
  a merged catalog (published manifest + drafts), so search, filters, tags, and stats
  all reflect your edits live. Nothing is ever written to the repo from the browser.
- **Local data controls:** the drawer footer shows what's stored in this browser
  (notes count, ratings count, pending card edits, last export time) with
  **Clear notes & ratings** and **Clear all local data** buttons — useful for starting
  fresh or for verifying that what you see is the server's catalog rather than your
  local overlay. Clearing is browser-only; the published catalog is never touched.
- **Sync flag:** while any draft differs from the published manifest, an amber banner
  above the card grid — *“Viewing local card details — N changes not yet synced to the
  server”* — with a **Review changes** shortcut into the editor. It disappears the
  moment drafts are discarded or reconciled with the server, so you always know
  whether you're looking at local details or server data.

### Card statuses in the drawer

| Badge | Meaning |
| --- | --- |
| `LOCAL DRAFT` | Brand-new card that doesn't exist in the published manifest |
| `EDITED LOCALLY` | Published card with local modifications |
| `DELETED LOCALLY` | Published card soft-deleted (restore anytime before export) |
| `PUBLISHED` | No local changes |

### Field notes

- **Added date** defaults to today but is fully editable — pick any past or future
  date, or clear it to publish an undated card.
- **ID** auto-generates as a kebab-case slug from the title. It locks for cards already
  published (visitor notes/ratings are keyed to id), and duplicate-id drafts are rejected.
- Validation mirrors `data/schema.json`: required title/description/url, `http(s)://`
  enforcement for external links, `YYYY-MM-DD` date format.

### Export → publish workflow

1. Draft changes in Curator Mode and review them on the live grid.
2. Click **Export catalog changes** → downloads `edu-hub-catalog-changes.json`:

   ```json
   {
     "type": "edu-hub-catalog-changes",
     "version": 1,
     "exportedAt": "2026-01-10T14:22:05Z",
     "publishedHash": "hash of the manifest the drafts were based on",
     "publishedHashNow": "hash of the manifest right now",
     "summary": { "upserts": 2, "deletes": 0 },
     "ops": [
       { "op": "upsert", "artifact": { "...full artifact..." } },
       { "op": "delete", "id": "some-old-card" }
     ]
   }
   ```

3. Hand the file to the repo maintainer (or AI assistant), who validates it and applies
   the ops to `data/artifacts.json`, then commits and pushes — GitHub Pages redeploys.
4. Reload the hub: changes now present in the published manifest are **auto-pruned**
   from your draft queue ("already live — cleared"), and the card's badge flips from
   `EDITED LOCALLY` back to `Published` — that's the confirmation the server has your
   edit. (Clearing local data achieves the same verification from the other direction.)

If the published manifest changed since drafting started (hash mismatch), the export is
flagged with `"conflictWarning": true` and the drawer shows a review banner.

### Separation from visitor notes

Curator Mode uses its own storage key and export file type
(`edu-hub-catalog-changes.json`, distinct from the visitor `showcase-hub-backup.json`).
Only the low-level download/toast helpers are shared.

---

## Credits

Artifacts in this collection were produced with a range of AI assistants (ChatGPT,
Gemini, Claude) and curated by the Center For Applied AI for higher-education faculty and staff.

© 2025 Center For Applied AI · [www.centerforappliedai.com](https://www.centerforappliedai.com)
