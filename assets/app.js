/* ==========================================================================
   EDU AI Hub — A Project by Center For Applied AI
   Vanilla JS. Renders resource cards from data/artifacts.json.
   Notes and ratings persist in localStorage (per browser).
   ========================================================================== */

"use strict";

const DATA_URL = "data/artifacts.json?v=12";
const NOTES_KEY = "edu-hub.notes.v1";
const RATINGS_KEY = "edu-hub.ratings.v1";

/* ---------- Small helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
};

const store = {
  read(key) {
    try { return JSON.parse(localStorage.getItem(key)) ?? {}; }
    catch { return {}; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* storage unavailable (private mode etc.) — fail silently */ }
  },
};

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => { toast.hidden = true; }, 2200);
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso + "T12:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

const STAR_SVG =
  '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">' +
  '<path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" ' +
  'fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';

/* ---------- Application state ---------- */

const state = {
  artifacts: [],
  search: "",
  type: "all",      // all | page | link
  tag: null,        // null = no tag filter
  brief: null,      // null = no brief filter
  sort: "added",
};

let notes = store.read(NOTES_KEY);   // { [id]: { text, updated } }
let ratings = store.read(RATINGS_KEY); // { [id]: 1..5 }

/* ---------- Catalog overlay (Curator Mode) ----------
   assets/editor.js may register window.EDUHubCatalogOverlay(published)
   which returns the merged artifact list (published + local drafts). */
let publishedArtifacts = [];
let publishedBriefs = {};
let publishedLoaded = false;
const catalogReadyHandlers = [];

function resolveCatalog(published) {
  const overlay = window.EDUHubCatalogOverlay;
  if (typeof overlay !== "function") return published;
  try { return overlay(published) || published; }
  catch { return published; }
}

function refreshCatalog() {
  state.artifacts = resolveCatalog(publishedArtifacts);
  renderChips();
  render();
}

function onCatalogReady(fn) {
  if (publishedLoaded) fn();
  else catalogReadyHandlers.push(fn);
}

function saveNotes()   { store.write(NOTES_KEY, notes); }
function saveRatings() { store.write(RATINGS_KEY, ratings); }

/* ---------- Notes change notification (used by assets/notes.js) ---------- */

const notesChangedHandlers = [];
function notifyNotesChanged(id) {
  notesChangedHandlers.forEach((fn) => { try { fn(id); } catch { /* noop */ } });
}
function onNotesChanged(fn) { notesChangedHandlers.push(fn); }

function persistNote(id, text) {
  const hasText = text.trim().length > 0;
  let updated = null;
  if (hasText) {
    updated = Date.now();
    notes[id] = { text, updated };
  } else {
    delete notes[id];
  }
  saveNotes();
  updateStats();
  notifyNotesChanged(id);
  return updated;
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max - 1).trimEnd() + "…" : str;
}

function updateSnippet(snippetEl, entry) {
  if (!snippetEl) return;
  if (entry && entry.text && entry.text.trim()) {
    snippetEl.hidden = false;
    snippetEl.textContent = "✎ " + truncate(entry.text.trim(), 110);
  } else {
    snippetEl.hidden = true;
  }
}

/* Sync one card's note UI (snippet, dot, textarea) without a full re-render,
   so edits made in the My Notes pane never disturb typing elsewhere. */
function updateCardNoteView(id) {
  const card = [...document.querySelectorAll(".card")].find((c) => c.dataset.id === id);
  if (!card) return;
  const entry = notes[id];
  const dot = $(".notes-dot", card);
  const saved = $(".notes-saved", card);
  const area = $(".notes-text", card);
  updateSnippet($(".note-snippet", card), entry);
  if (dot) dot.hidden = !entry;
  if (saved) saved.textContent = entry && entry.updated ? "Saved " + formatStamp(entry.updated) : "";
  if (area && document.activeElement !== area) {
    const val = entry ? entry.text : "";
    if (area.value !== val) area.value = val;
  }
}

function openCardNotes(id) {
  const card = [...document.querySelectorAll(".card")].find((c) => c.dataset.id === id);
  if (!card) return false;
  card.scrollIntoView({ behavior: "smooth", block: "center" });
  const panel = $(".notes-panel", card);
  const toggle = $(".notes-toggle", card);
  const area = $(".notes-text", card);
  if (panel && panel.hidden) {
    panel.hidden = false;
    if (toggle) toggle.setAttribute("aria-expanded", "true");
  }
  if (area) {
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }
  return true;
}

function importData(inNotes, inRatings) {
  if (inNotes && typeof inNotes === "object") { notes = { ...notes, ...inNotes }; saveNotes(); }
  if (inRatings && typeof inRatings === "object") { ratings = { ...ratings, ...inRatings }; saveRatings(); }
  render();
  notifyNotesChanged();
}

/* ---------- Stats ---------- */

function updateStats() {
  $("#statResources").textContent = state.artifacts.length;

  const noteCount = Object.values(notes)
    .filter((n) => n && n.text && n.text.trim().length > 0).length;
  $("#statNotes").textContent = noteCount;

  const vals = Object.values(ratings).filter((v) => v >= 1 && v <= 5);
  $("#statRating").textContent = vals.length
    ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) + " ★"
    : "–";

  const badge = $("#myNotesCount");
  if (badge) {
    badge.hidden = noteCount === 0;
    badge.textContent = noteCount;
  }
}

/* ---------- Filtering / sorting ---------- */

function matchesQuery(a, q) {
  const hay = [a.title, a.description, a.source, a.url, ...(a.tags || [])]
    .join(" ").toLowerCase();
  return hay.includes(q);
}

function visibleArtifacts() {
  const q = state.search.trim().toLowerCase();
  let list = state.artifacts.filter((a) => {
    if (state.brief && a.briefId !== state.brief) return false;
    if (state.type !== "all" && a.type !== state.type) return false;
    if (state.tag && !(a.tags || []).includes(state.tag)) return false;
    if (q && !matchesQuery(a, q)) return false;
    return true;
  });

  const ratingOf = (a) => ratings[a.id] || 0;
  switch (state.sort) {
    case "title":
      list.sort((a, b) => a.title.localeCompare(b.title));
      break;
    case "rating":
      list.sort((a, b) => ratingOf(b) - ratingOf(a) || a.title.localeCompare(b.title));
      break;
    default: // "added"
      list.sort((a, b) => (b.added || "").localeCompare(a.added || "") ||
        a.title.localeCompare(b.title));
  }
  return list;
}

/* ---------- Rendering ---------- */

/* Amber flag above the grid while local (unsynced) card drafts are active */
function updateLocalFlag() {
  const flag = document.getElementById("localFlag");
  if (!flag) return;
  const active = typeof window.EDUHubLocalDraftsActive === "function"
    ? window.EDUHubLocalDraftsActive()
    : 0;
  flag.hidden = !active;
  if (active) {
    const t = document.getElementById("localFlagText");
    if (t) {
      t.textContent = "Viewing local card details — " + active + " change" + (active === 1 ? "" : "s") +
        " not yet synced to the server. Export the change set to publish.";
    }
  }
}

function buildCard(a) {
  const tpl = $("#cardTemplate");
  const card = tpl.content.firstElementChild.cloneNode(true);


  // Badge
  const badge = $(".badge", card);
  if (a.type === "link") {
    badge.textContent = "External Link";
    badge.classList.add("badge-link");
  } else {
    badge.textContent = "Internal Link";
    badge.classList.add("badge-page");
  }
  badge.title = a.type === "link"
    ? "Opens an external resource in a new tab"
    : "Internal page hosted in this repository";

  $(".card-added", card).textContent = a.added ? "Added " + formatDate(a.added) : "";

  // Title + open link
  const titleLink = $(".card-link", card);
  titleLink.textContent = a.title;
  titleLink.href = a.url;
  titleLink.target = "_blank";
  titleLink.rel = "noopener";

  $(".card-desc", card).textContent = a.description || "";

  // Tags
  const tagWrap = $(".card-tags", card);
  (a.tags || []).forEach((t) => tagWrap.append(el("span", "tag", t)));

  // Brief comparison line (same brief answered by multiple AI models)
  if (a.briefId && publishedBriefs[a.briefId]) {
    const siblings = state.artifacts.filter((x) => x.briefId === a.briefId).length;
    const briefChip = el("button", "brief-chip");
    briefChip.type = "button";
    briefChip.title = "Show all designs answering this brief side by side";
    briefChip.textContent = "Comparison · " + siblings + " AI designs for “" +
      publishedBriefs[a.briefId].title + "”";
    briefChip.addEventListener("click", () => {
      state.brief = state.brief === a.briefId ? null : a.briefId;
      renderChips();
      render();
    });
    tagWrap.after(briefChip);
  }

  // Model & Tool line (bottom of card; hidden when no data)
  const mtParts = [a.model, a.tool].filter(Boolean);
  const mtLabel = mtParts.length ? mtParts.join(" · ") : (a.source || "");
  const modelLine = $(".card-model", card);
  if (mtLabel) {
    modelLine.hidden = false;
    modelLine.textContent = "Model & Tool: " + mtLabel;
  }

  // Open button mirrors the title link
  const openBtn = $(".open-btn", card);
  openBtn.href = a.url;
  openBtn.target = "_blank";
  openBtn.rel = "noopener";

  // Rating stars
  const ratingWrap = $(".rating", card);
  const ratingValue = el("span", "rating-value");
  ratingWrap.append(ratingValue);
  const stars = [];
  for (let i = 1; i <= 5; i++) {
    const b = el("button", "star-btn");
    b.type = "button";
    b.innerHTML = STAR_SVG;
    b.setAttribute("aria-label", "Rate " + i + " out of 5");
    b.addEventListener("click", () => setRating(a, i));
    b.addEventListener("mouseenter", () => paintStars(i));
    b.addEventListener("mouseleave", () => paintStars());
    stars.push(b);
    ratingWrap.insertBefore(b, ratingValue);
  }
  function paintStars(hover = 0) {
    const current = ratings[a.id] || 0;
    stars.forEach((s, idx) => s.classList.toggle("lit", idx < (hover || current)));
    ratingValue.innerHTML = current
      ? "You: <strong>" + current + "/5</strong>"
      : "Unrated";
  }
  paintStars();

  // Notes
  const toggle = $(".notes-toggle", card);
  const panel = $(".notes-panel", card);
  const dot = $(".notes-dot", card);
  const area = $(".notes-text", card);
  const savedLabel = $(".notes-saved", card);
  const clearBtn = $(".notes-clear", card);
  const snippet = $(".note-snippet", card);

  const entry = notes[a.id];
  if (entry && entry.text) {
    area.value = entry.text;
    if (entry.updated) savedLabel.textContent = "Saved " + formatStamp(entry.updated);
    dot.hidden = false;
    updateSnippet(snippet, entry);
  }

  const openPanel = () => {
    panel.hidden = false;
    toggle.setAttribute("aria-expanded", "true");
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  };
  toggle.addEventListener("click", () => {
    if (panel.hidden) openPanel();
    else {
      panel.hidden = true;
      toggle.setAttribute("aria-expanded", "false");
    }
  });
  snippet.addEventListener("click", openPanel);

  let debounce;
  area.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      persistNote(a.id, area.value);
      const saved = notes[a.id];
      savedLabel.textContent = saved ? "Saved just now" : "";
      dot.hidden = !saved;
      updateSnippet(snippet, saved);
    }, 600);
  });

  clearBtn.addEventListener("click", () => {
    persistNote(a.id, "");
    area.value = "";
    savedLabel.textContent = "";
    dot.hidden = true;
    updateSnippet(snippet, null);
    showToast("Notes cleared for “" + a.title + "”");
  });

  card.dataset.id = a.id;
  return card;
}

function formatStamp(ms) {
  const d = new Date(ms);
  return d.toLocaleString(undefined, {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function render() {
  updateLocalFlag();
  const grid = $("#grid");
  const empty = $("#empty");
  grid.replaceChildren();

  const list = visibleArtifacts();
  list.forEach((a) => grid.append(buildCard(a)));

  const filtered = state.search.trim() !== "" || state.type !== "all" || state.tag;
  $("#resultCount").textContent = filtered
    ? list.length + " of " + state.artifacts.length + " resources shown"
    : state.artifacts.length + " resources · " +
      (Object.keys(ratings).length ? Object.keys(ratings).length + " rated by you" : "not yet rated");

  empty.hidden = list.length > 0;
  updateStats();
}

/* ---------- Rating ---------- */

function setRating(a, value) {
  if (ratings[a.id] === value) {
    delete ratings[a.id]; // clicking the active star clears the rating
    showToast("Rating cleared");
  } else {
    ratings[a.id] = value;
    showToast("Rated “" + a.title + "” " + value + "/5");
  }
  saveRatings();
  notifyNotesChanged(a.id);
  render();
}

/* ---------- Toolbar wiring ---------- */

function renderChips() {
  // Type chips
  const typeWrap = $("#typeChips");
  typeWrap.replaceChildren();
  [
    ["all", "All"],
    ["page", "Internal Links"],
    ["link", "External Links"],
  ].forEach(([value, label]) => {
    const b = el("button", "chip" + (state.type === value ? " active" : ""), label);
    b.type = "button";
    b.setAttribute("aria-pressed", String(state.type === value));
    b.addEventListener("click", () => {
      state.type = value;
      renderChips();
      render();
    });
    typeWrap.append(b);
  });

  // Tag chips
  const tagWrap = $("#tagChips");
  tagWrap.replaceChildren();

  // Active brief filter chip (prepended)
  if (state.brief && publishedBriefs[state.brief]) {
    const b = el("button", "chip chip-tag active",
      "Brief: " + publishedBriefs[state.brief].title + " ✕");
    b.type = "button";
    b.setAttribute("aria-pressed", "true");
    b.addEventListener("click", () => {
      state.brief = null;
      renderChips();
      render();
    });
    tagWrap.append(b);
  }

  const tags = [...new Set(state.artifacts.flatMap((a) => a.tags || []))].sort();
  tags.forEach((t) => {
    const b = el("button", "chip chip-tag" + (state.tag === t ? " active" : ""), t);
    b.type = "button";
    b.setAttribute("aria-pressed", String(state.tag === t));
    b.addEventListener("click", () => {
      state.tag = state.tag === t ? null : t;
      renderChips();
      render();
    });
    tagWrap.append(b);
  });
}

function wireToolbar() {
  /* Defensive wiring: elements are looked up by id and skipped if absent, so a
     stale cached script can never crash rendering after a redesign. */
  const on = (id, evt, fn) => {
    const n = document.getElementById(id);
    if (n) n.addEventListener(evt, fn);
  };

  on("searchInput", "input", (e) => {
    state.search = e.target.value;
    render();
  });

  on("sortSelect", "change", (e) => {
    state.sort = e.target.value;
    render();
  });

  on("clearFiltersBtn", "click", () => {
    state.search = "";
    state.type = "all";
    state.tag = null;
    state.brief = null;
    const input = document.getElementById("searchInput");
    if (input) input.value = "";
    renderChips();
    render();
  });

  // "/" focuses search; Escape clears it
  document.addEventListener("keydown", (e) => {
    const active = document.activeElement;
    const typing = active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName);
    if (e.key === "/" && !typing) {
      e.preventDefault();
      const input = document.getElementById("searchInput");
      if (input) input.focus();
    } else if (e.key === "Escape" && active && active.id === "searchInput") {
      active.value = "";
      state.search = "";
      render();
      active.blur();
    }
  });

  // Staging chip in the hero opens the My Notes pane (reviewer guide at top)
  on("stagingChip", "click", () => {
    const pane = window.EDUHubNotesPane;
    if (pane && pane.open) pane.open();
  });
}

/* ---------- Boot ---------- */

async function loadArtifacts() {
  const resp = await fetch(DATA_URL);
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  const data = await resp.json();
  const items = Array.isArray(data) ? data : data.artifacts;
  if (!Array.isArray(items)) throw new Error("Manifest missing artifacts array");
  publishedBriefs = (data.briefs && typeof data.briefs === "object") ? data.briefs : {};
  return items.filter((a) => a && a.id && a.title && a.url);
}

async function boot() {
  try {
    wireToolbar();
    publishedArtifacts = await loadArtifacts();
    publishedLoaded = true;
    refreshCatalog();
    catalogReadyHandlers.splice(0).forEach((fn) => { try { fn(); } catch { /* noop */ } });
  } catch (err) {
    const grid = $("#grid");
    const banner = el("div", "load-error");
    banner.innerHTML =
      "<strong>Could not load the resource manifest.</strong><br>" +
      "Expected <code>" + escapeHtml(DATA_URL) + "</code> (" + escapeHtml(String(err)) + "). " +
      "If you are viewing the files locally, serve the folder over HTTP, e.g. " +
      "<code>python -m http.server</code>, or deploy to GitHub Pages.";
    grid.replaceChildren(banner);
    $("#resultCount").textContent = "";
  }
}

/* Public hooks: assets/editor.js (Curator Mode) and assets/notes.js (My Notes pane) */
window.EDUHub = {
  refreshCatalog,
  onCatalogReady,
  getPublished: () => publishedArtifacts.map((a) => ({ ...a })),
  getArtifacts: () => state.artifacts.map((a) => ({ ...a })),
  getNotes: () => JSON.parse(JSON.stringify(notes)),
  getRatings: () => JSON.parse(JSON.stringify(ratings)),
  setNote: (id, text) => {
    const updated = persistNote(id, text);
    updateCardNoteView(id);
    return updated;
  },
  importData,
  openCardNotes,
  onNotesChanged,
  showToast,
};

boot();
