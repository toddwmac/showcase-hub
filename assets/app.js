/* ==========================================================================
   EDU AI Hub — A Project by Center For Applied AI
   Vanilla JS. Renders resource cards from data/artifacts.json.
   Notes and ratings persist in localStorage (per browser).
   ========================================================================== */

"use strict";

const DATA_URL = "data/artifacts.json";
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
  sort: "added",
};

let notes = store.read(NOTES_KEY);   // { [id]: { text, updated } }
let ratings = store.read(RATINGS_KEY); // { [id]: 1..5 }

/* ---------- Catalog overlay (Curator Mode) ----------
   assets/editor.js may register window.EDUHubCatalogOverlay(published)
   which returns the merged artifact list (published + local drafts). */
let publishedArtifacts = [];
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

function buildCard(a) {
  const tpl = $("#cardTemplate");
  const card = tpl.content.firstElementChild.cloneNode(true);

  // Badge
  const badge = $(".badge", card);
  if (a.type === "link") {
    badge.textContent = "External Link";
    badge.classList.add("badge-link");
  } else {
    badge.textContent = "Hub Page";
    badge.classList.add("badge-page");
  }
  badge.title = a.type === "link"
    ? "Opens an external resource in a new tab"
    : "Page hosted in this repository";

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

  // Meta
  $(".card-source", card).textContent = a.source ? "Source: " + a.source : "";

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

  const entry = notes[a.id];
  if (entry && entry.text) {
    area.value = entry.text;
    if (entry.updated) savedLabel.textContent = "Saved " + formatStamp(entry.updated);
    dot.hidden = false;
  }

  toggle.addEventListener("click", () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) area.focus();
  });

  let debounce;
  area.addEventListener("input", () => {
    clearTimeout(debounce);
    debounce = setTimeout(() => {
      const text = area.value;
      const hasText = text.trim().length > 0;
      if (hasText) {
        notes[a.id] = { text, updated: Date.now() };
        savedLabel.textContent = "Saved just now";
        dot.hidden = false;
      } else {
        delete notes[a.id];
        savedLabel.textContent = "";
        dot.hidden = true;
      }
      saveNotes();
      updateStats();
    }, 600);
  });

  clearBtn.addEventListener("click", () => {
    delete notes[a.id];
    saveNotes();
    area.value = "";
    savedLabel.textContent = "";
    dot.hidden = true;
    updateStats();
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
  render();
}

/* ---------- Toolbar wiring ---------- */

function renderChips() {
  // Type chips
  const typeWrap = $("#typeChips");
  typeWrap.replaceChildren();
  [
    ["all", "All"],
    ["page", "Hub Pages"],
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
  $("#searchInput").addEventListener("input", (e) => {
    state.search = e.target.value;
    render();
  });

  $("#sortSelect").addEventListener("change", (e) => {
    state.sort = e.target.value;
    render();
  });

  $("#clearFiltersBtn").addEventListener("click", () => {
    state.search = "";
    state.type = "all";
    state.tag = null;
    $("#searchInput").value = "";
    renderChips();
    render();
  });

  // "/" focuses search; Escape clears it
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) {
      e.preventDefault();
      $("#searchInput").focus();
    } else if (e.key === "Escape" && document.activeElement === $("#searchInput")) {
      $("#searchInput").value = "";
      state.search = "";
      render();
      $("#searchInput").blur();
    }
  });

  // Export backup
  $("#exportBtn").addEventListener("click", () => {
    const payload = {
      app: "EDU AI Hub",
      exportedAt: new Date().toISOString(),
      notes,
      ratings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = el("a");
    link.href = url;
    link.download = "edu-ai-hub-backup.json";
    link.click();
    URL.revokeObjectURL(url);
    showToast("Backup downloaded");
  });

  // Import backup
  const fileInput = $("#importFile");
  $("#importBtn").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (typeof data !== "object" || data === null) throw new Error("bad file");
      if (data.notes && typeof data.notes === "object") {
        notes = { ...notes, ...data.notes };
        saveNotes();
      }
      if (data.ratings && typeof data.ratings === "object") {
        ratings = { ...ratings, ...data.ratings };
        saveRatings();
      }
      showToast("Backup imported — notes and ratings restored");
      render();
    } catch {
      showToast("Could not read that file — expected a hub backup JSON");
    } finally {
      fileInput.value = "";
    }
  });
}

/* ---------- Boot ---------- */

async function loadArtifacts() {
  const resp = await fetch(DATA_URL);
  if (!resp.ok) throw new Error("HTTP " + resp.status);
  const data = await resp.json();
  const items = Array.isArray(data) ? data : data.artifacts;
  if (!Array.isArray(items)) throw new Error("Manifest missing artifacts array");
  return items.filter((a) => a && a.id && a.title && a.url);
}

async function boot() {
  wireToolbar();
  try {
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

/* Public hook used by assets/editor.js (Curator Mode) */
window.EDUHub = {
  refreshCatalog,
  onCatalogReady,
  getPublished: () => publishedArtifacts.map((a) => ({ ...a })),
  showToast,
};

boot();
