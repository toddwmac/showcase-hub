/* ==========================================================================
   EDU AI Hub — Curator Mode
   Hidden local draft editor. Access: URL hash #editor (or #curator) or
   Ctrl+Alt+E. All changes stay in localStorage (edu-hub.editor.v1) until
   exported as a "edu-hub-catalog-changes" JSON payload and merged into
   data/artifacts.json in the repository by the maintainer.
   ========================================================================== */

"use strict";

(() => {
  const DRAFTS_KEY = "edu-hub.editor.v1";
  const ID_PATTERN = /^[a-z0-9][a-z0-9-]*$/;
  const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
  const HASHES = ["#editor", "#curator"];

  /* ---------- plumbing ---------- */

  const hub = () => window.EDUHub || null;
  const toast = (msg) => {
    const h = hub();
    if (h && h.showToast) h.showToast("Curator: " + msg);
    else console.info("[curator] " + msg);
  };
  const ce = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  function getPublished() {
    const h = hub();
    return h ? h.getPublished() : [];
  }
  function refreshApp() {
    const h = hub();
    if (h) h.refreshCatalog();
  }

  /* ---------- draft store ---------- */

  function readDrafts() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFTS_KEY));
      if (d && Array.isArray(d.ops)) {
        return { baseHash: d.baseHash || null, ops: d.ops, lastExportAt: d.lastExportAt || null };
      }
    } catch { /* corrupted or absent — start fresh */ }
    return { baseHash: null, ops: [], lastExportAt: null };
  }
  function writeDrafts(d) {
    try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(d)); }
    catch { /* storage unavailable */ }
  }

  /* ---------- hashing (drift detection) ---------- */

  function fnv1a(str, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h;
  }
  function hashString(str) {
    return fnv1a(str, 0x811c9dc5).toString(16).padStart(8, "0") +
      fnv1a(str, 0x9dc5811c).toString(16).padStart(8, "0");
  }
  function normalizeArtifact(a) {
    return {
      id: a.id,
      title: String(a.title || "").trim(),
      description: String(a.description || "").trim(),
      type: a.type,
      url: String(a.url || "").trim(),
      source: String(a.source || "").trim(),
      tags: (a.tags || []).map((t) => String(t).trim()).filter(Boolean).sort(),
      added: String(a.added || "").trim(),
      briefId: String(a.briefId || "").trim(),
      reviewStatus: String(a.reviewStatus || "").trim(),
      clientVisible: a.clientVisible !== false,
    };
  }
  function hashPublished() {
    return hashString(JSON.stringify(getPublished().map(normalizeArtifact)));
  }
  function todayISO() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function slugify(title) {
    return title.toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "untitled-card";
  }

  /* ---------- overlay (consumed by app.js) ---------- */

  function applyOverlay(published) {
    const d = readDrafts();
    let list = published.map((a) => ({ ...a }));
    for (const op of d.ops) {
      if (op.op === "delete") list = list.filter((a) => a.id !== op.id);
    }
    for (const op of d.ops) {
      if (op.op === "upsert") {
        const i = list.findIndex((a) => a.id === op.artifact.id);
        if (i >= 0) list[i] = { ...op.artifact };
        else list.push({ ...op.artifact });
      }
    }
    return list;
  }
  window.EDUHubCatalogOverlay = applyOverlay;

  /* ---------- status helpers ---------- */

  function statusOf(id) {
    const d = readDrafts();
    if (d.ops.some((o) => o.op === "delete" && o.id === id)) return "deleted";
    if (d.ops.some((o) => o.op === "upsert" && o.artifact.id === id)) {
      return getPublished().some((p) => p.id === id) ? "edited" : "draft";
    }
    return "published";
  }

  /* ---------- reconcile: prune ops already live in the manifest ---------- */

  function reconcile() {
    const d = readDrafts();
    const nowHash = hashPublished();
    if (!d.ops.length) {
      if (d.baseHash && d.baseHash !== nowHash) {
        writeDrafts({ baseHash: null, ops: [] });
        if (drawerOpen()) renderDrawer();
      }
      return;
    }
    const publishedById = new Map(getPublished().map((a) => [a.id, normalizeArtifact(a)]));
    const kept = [];
    let pruned = 0;
    for (const op of d.ops) {
      if (op.op === "delete") {
        if (!publishedById.has(op.id)) { pruned++; continue; } // already gone live
        kept.push(op);
      } else {
        const live = publishedById.get(op.artifact.id);
        if (live && JSON.stringify(normalizeArtifact(op.artifact)) === JSON.stringify(live)) {
          pruned++; // already published exactly as drafted
          continue;
        }
        kept.push(op);
      }
    }
    if (pruned > 0) {
      writeDrafts({ baseHash: kept.length ? d.baseHash : null, ops: kept });
      refreshApp();
      toast(pruned + " change(s) already live in the published catalog — cleared");
    }
    if (drawerOpen()) renderDrawer();
  }

  /* ---------- drawer UI ---------- */

  const root = document.getElementById("curator-root");
  let drawerEl, bannerEl, countEl, listEl, formWrapEl, exportBtn, discardBtn, syncHintEl;
  let editing = null; // artifact being edited, or null for new card

  function drawerOpen() { return root && !root.hidden; }

  function buildDrawer() {
    if (built()) return;
    drawerEl = ce("aside", "curator-drawer");
    drawerEl.setAttribute("role", "dialog");
    drawerEl.setAttribute("aria-label", "Curator mode — local card editor");

    drawerEl.innerHTML =
      '<header class="curator-head">' +
        '<div><h2>Curator Mode</h2>' +
        '<p class="curator-sub">Local drafts in this browser only. Publishing happens via export → repo merge.</p></div>' +
        '<button class="curator-close" type="button" aria-label="Close curator drawer">✕</button>' +
      "</header>" +
      '<div class="curator-banner" hidden></div>' +
      '<div class="curator-toolbar">' +
        '<button class="curator-primary curator-new" type="button">＋ New card</button>' +
        '<span class="curator-count"></span>' +
      "</div>" +
      '<div class="curator-list"></div>' +
      '<div class="curator-form-wrap" hidden></div>' +
      '<footer class="curator-foot">' +
        '<div class="curator-foot-actions">' +
          '<button class="curator-primary curator-export" type="button">Export catalog changes</button>' +
          '<button class="curator-danger-ghost curator-discard" type="button">Discard card edits</button>' +
        "</div>" +
        '<div class="curator-local-row">' +
          '<span class="curator-local-label">Local data (this browser):</span>' +
          '<button class="curator-mini curator-clear-notes" type="button" title="Delete all saved notes and ratings from this browser">Clear notes &amp; ratings</button>' +
          '<button class="curator-mini curator-mini-danger curator-clear-all" type="button" title="Wipe notes, ratings, and pending card drafts from this browser">Clear all local data</button>' +
        '</div>' +
        '<p class="curator-hint curator-sync-hint"></p>' +
        '<p class="curator-hint">Add, edit, or delete cards here to preview them instantly. ' +
        "Then export the JSON change set and hand it to your repo maintainer (or AI assistant) " +
        "to merge into <code>data/artifacts.json</code> and publish. Once the merge is pushed, " +
        "reload: matching drafts are cleared automatically and their badges flip to Published — " +
        "that is your confirmation the server has your edit.</p>" +
      "</footer>";

    root.replaceChildren(drawerEl);

    drawerEl.querySelector(".curator-close").addEventListener("click", closeDrawer);
    drawerEl.querySelector(".curator-new").addEventListener("click", () => openForm(null));
    bannerEl = drawerEl.querySelector(".curator-banner");
    countEl = drawerEl.querySelector(".curator-count");
    listEl = drawerEl.querySelector(".curator-list");
    formWrapEl = drawerEl.querySelector(".curator-form-wrap");
    exportBtn = drawerEl.querySelector(".curator-export");
    discardBtn = drawerEl.querySelector(".curator-discard");
    syncHintEl = drawerEl.querySelector(".curator-sync-hint");

    exportBtn.addEventListener("click", exportChanges);
    discardBtn.addEventListener("click", discardAll);
    drawerEl.querySelector(".curator-clear-notes").addEventListener("click", clearNotesRatings);
    drawerEl.querySelector(".curator-clear-all").addEventListener("click", clearAllLocalData);
  }

  function built() { return drawerEl !== undefined; }

  function openDrawer() {
    try {
      if (window.EDUHubNotesPane && window.EDUHubNotesPane.isOpen()) window.EDUHubNotesPane.close();
    } catch { /* noop */ }
    buildDrawer();
    root.hidden = false;
    renderDrawer();
  }
  function closeDrawer() {
    if (root) root.hidden = true;
    closeForm();
    try {
      if (HASHES.includes(location.hash.toLowerCase())) {
        history.replaceState(null, "", location.pathname + location.search);
      }
    } catch { /* sandboxed contexts */ }
  }
  function toggleDrawer() { drawerOpen() ? closeDrawer() : openDrawer(); }

  function renderDrawer() {
    if (!drawerOpen()) return;
    const d = readDrafts();
    const drift = d.baseHash && d.baseHash !== hashPublished();

    // local-data summary (server data is what remains once drafts are cleared)
    const lc = localCounts();
    syncHintEl.textContent = "Notes stored: " + lc.notes + " · Ratings stored: " + lc.ratings +
      " · Pending card edits: " + d.ops.length +
      (d.lastExportAt ? " · Last exported " + new Date(d.lastExportAt).toLocaleString() : "");

    bannerEl.hidden = false;
    if (drift) {
      bannerEl.className = "curator-banner curator-banner-warn";
      bannerEl.textContent =
        "⚠ The published catalog changed since your edits started. " +
        "Your export will be flagged for review — entries may need a manual look.";
    } else if (!d.ops.length) {
      bannerEl.className = "curator-banner curator-banner-info";
      bannerEl.textContent =
        "No local changes. New and edited cards preview instantly below and stay in this browser until you export.";
    } else {
      bannerEl.hidden = true;
    }

    countEl.textContent = d.ops.length
      ? d.ops.length + " pending local change" + (d.ops.length === 1 ? "" : "s")
      : "in sync with published catalog";
    exportBtn.disabled = !d.ops.length;
    discardBtn.disabled = !d.ops.length;

    renderList();
  }

  function renderList() {
    // Build the drawer list from the published manifest + upsert overrides so that
    // locally-deleted cards stay visible (with Restore) even though the public
    // grid (applyOverlay) filters them out.
    const published = getPublished();
    const d = readDrafts();
    const upserts = new Map(d.ops.filter((o) => o.op === "upsert").map((o) => [o.artifact.id, o.artifact]));
    const list = published.map((p) => upserts.get(p.id) || p);
    const publishedIds = new Set(published.map((p) => p.id));
    for (const [id, a] of upserts) {
      if (!publishedIds.has(id)) list.push(a);
    }

    listEl.replaceChildren();
    for (const a of list) {
      const status = statusOf(a.id);
      const row = ce("div", "curator-row" + (status === "deleted" ? " curator-row-deleted" : ""));

      const badge = ce("span", "curator-badge curator-badge-" + status,
        { draft: "Local draft", edited: "Edited locally", deleted: "Deleted locally", published: "Published" }[status]);

      const main = ce("div", "curator-row-main");
      main.append(ce("div", "curator-row-title", a.title));
      main.append(ce("div", "curator-row-meta", a.id + " · " + a.type + " · " + a.url));

      const actions = ce("div", "curator-row-actions");
      if (status === "deleted") {
        const restore = ce("button", "curator-mini", "Restore");
        restore.type = "button";
        restore.addEventListener("click", () => restoreCard(a.id));
        actions.append(restore);
      } else {
        const edit = ce("button", "curator-mini", "Edit");
        edit.type = "button";
        edit.addEventListener("click", () => openForm(a));
        const del = ce("button", "curator-mini curator-mini-danger", "Delete");
        del.type = "button";
        del.addEventListener("click", () => deleteCard(a));
        actions.append(edit, del);
      }

      row.append(badge, main, actions);
      listEl.append(row);
    }
  }

  /* ---------- draft operations ---------- */

  function upsertOp(artifact) {
    const d = readDrafts();
    d.baseHash = d.baseHash || hashPublished();
    d.ops = d.ops.filter((o) => !(o.op === "upsert" && o.artifact.id === artifact.id));
    d.ops.push({ op: "upsert", artifact });
    writeDrafts(d);
  }
  function deleteCard(a) {
    const d = readDrafts();
    const isPublished = getPublished().some((p) => p.id === a.id);
    d.baseHash = d.baseHash || hashPublished();
    if (!isPublished) {
      // never published — just drop the draft entirely
      d.ops = d.ops.filter((o) => !(o.op === "upsert" && o.artifact.id === a.id));
      toast("Draft “" + a.title + "” removed");
    } else {
      d.ops = d.ops.filter((o) => !(o.op === "upsert" && o.artifact.id === a.id));
      d.ops.push({ op: "delete", id: a.id });
      toast("“" + a.title + "” marked for deletion (restore anytime before export)");
    }
    writeDrafts(d);
    refreshApp();
    renderDrawer();
  }
  function restoreCard(id) {
    const d = readDrafts();
    d.ops = d.ops.filter((o) => !(o.op === "delete" && o.id === id));
    writeDrafts(d);
    refreshApp();
    renderDrawer();
    toast("Card restored");
  }
  function discardAll() {
    const d = readDrafts();
    if (!d.ops.length) return;
    if (!window.confirm("Discard all " + d.ops.length + " local change(s)? This cannot be undone.")) return;
    writeDrafts({ baseHash: null, ops: [] });
    refreshApp();
    renderDrawer();
    toast("All local edits discarded");
  }

  /* ---------- form ---------- */

  function openForm(artifact) {
    buildDrawer();
    editing = artifact;
    const isNew = !artifact;
    const status = artifact ? statusOf(artifact.id) : null;
    const publishedIds = new Set(getPublished().map((p) => p.id));
    const idLocked = artifact ? publishedIds.has(artifact.id) : false;
    let idDirty = isNew ? false : true;

    formWrapEl.replaceChildren();
    listEl.hidden = true;
    drawerEl.querySelector(".curator-toolbar").hidden = true;
    formWrapEl.hidden = false;

    const form = ce("div", "curator-form");
    const titleEl = ce("h3", "curator-form-title", isNew ? "New card" : "Edit card" + (status === "edited" ? " (local edit)" : ""));

    function fieldRow(labelText, inputEl, note) {
      const wrap = ce("div", "curator-field");
      const label = ce("label", "curator-label", labelText);
      label.htmlFor = inputEl.id;
      wrap.append(label, inputEl);
      if (note) wrap.append(ce("p", "curator-note", note));
      return wrap;
    }

    const fTitle = ce("input"); fTitle.id = "c-title"; fTitle.type = "text"; fTitle.value = artifact ? artifact.title : ""; fTitle.placeholder = "Resource title";
    const fDesc = ce("textarea"); fDesc.id = "c-desc"; fDesc.rows = 4; fDesc.value = artifact ? artifact.description : ""; fDesc.placeholder = "The intro paragraph shown on the card — 1–2 sentences.";
    const fType = ce("select"); fType.id = "c-type";
    for (const [v, t] of [["page", "Internal Link (hosted in repo)"], ["link", "External Link"]]) {
      const o = ce("option", null, t); o.value = v; if (artifact && artifact.type === v) o.selected = true; fType.append(o);
    }
    if (!artifact) fType.value = "page";
    const fUrl = ce("input"); fUrl.id = "c-url"; fUrl.type = "text"; fUrl.value = artifact ? artifact.url : "";
    const fSource = ce("input"); fSource.id = "c-source"; fSource.type = "text"; fSource.value = artifact ? (artifact.source || "") : ""; fSource.placeholder = "e.g. ChatGPT, Gemini, EDUCAUSE";
    const fTags = ce("input"); fTags.id = "c-tags"; fTags.type = "text"; fTags.value = artifact ? (artifact.tags || []).join(", ") : ""; fTags.placeholder = "AI Literacy, Teaching, Trends";
    const fAdded = ce("input"); fAdded.id = "c-added"; fAdded.type = "date"; fAdded.value = artifact ? (artifact.added || "") : todayISO();
    const fId = ce("input"); fId.id = "c-id"; fId.type = "text"; fId.value = artifact ? artifact.id : ""; fId.placeholder = "auto-generated-from-title";
    if (idLocked) { fId.disabled = true; }

    const urlPlaceholder = () => {
      fUrl.placeholder = fType.value === "page"
        ? "my-explainer.html (repo-relative path)"
        : "https://example.com/resource";
    };
    urlPlaceholder();
    fType.addEventListener("change", urlPlaceholder);
    fTitle.addEventListener("input", () => {
      if (!idDirty) fId.value = slugify(fTitle.value);
    });
    fId.addEventListener("input", () => { idDirty = true; });

    const errBox = ce("div", "curator-form-error"); errBox.hidden = true;

    const actions = ce("div", "curator-form-actions");
    const save = ce("button", "curator-primary", isNew ? "Create draft" : "Save changes");
    save.type = "button";
    const cancel = ce("button", "curator-btn", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", closeForm);
    actions.append(save, cancel);

    form.append(
      titleEl,
      fieldRow("Title *", fTitle),
      fieldRow("Description (card intro) *", fDesc),
      fieldRow("Type", fType),
      fieldRow("URL *", fUrl, "Repo-relative for internal links (works from /edu-hub/); absolute https:// for external links."),
      fieldRow("Source", fSource),
      fieldRow("Tags (comma-separated)", fTags),
      fieldRow("Added date", fAdded, "Defaults to today — change it to any date you want, or clear it to leave the card undated."),
      fieldRow("ID" + (idLocked ? " (locked)" : ""), fId,
        idLocked
          ? "Locked: this card is already published, and visitor notes/ratings are keyed to this id."
          : "Kebab-case slug. Auto-generated from the title; override if you need a specific id."),
      errBox,
      actions,
    );
    formWrapEl.append(form);

    save.addEventListener("click", () => {
      const errors = [];
      const title = fTitle.value.trim();
      const description = fDesc.value.trim();
      const type = fType.value;
      const url = fUrl.value.trim();
      const source = fSource.value.trim();
      const tags = fTags.value.split(",").map((t) => t.trim()).filter(Boolean);
      const added = fAdded.value.trim();
      const id = idLocked ? editing.id : fId.value.trim();

      if (!title) errors.push("Title is required.");
      if (!description) errors.push("Description is required.");
      if (!url) errors.push("URL is required.");
      if (type === "link" && url && !/^https?:\/\//i.test(url)) errors.push("External link URLs must start with http:// or https://.");
      if (!idLocked) {
        if (!ID_PATTERN.test(id)) errors.push("ID must be kebab-case (lowercase letters, numbers, hyphens).");
        const others = applyOverlay(getPublished()).filter((a) => a.id !== (editing ? editing.id : null));
        if (others.some((a) => a.id === id)) errors.push("ID “" + id + "” is already used by another card.");
      }
      if (added && !DATE_PATTERN.test(added)) errors.push("Added date must be YYYY-MM-DD (or empty).");

      if (errors.length) {
        errBox.hidden = false;
        errBox.replaceChildren(ce("strong", null, "Please fix:"));
        const ul = ce("ul");
        errors.forEach((e) => ul.append(ce("li", null, e)));
        errBox.append(ul);
        return;
      }

      const artifactOut = Object.assign({}, editing || {},
        { id, title, description, type, url, source, tags, added });
      // if this card was locally deleted, editing it again un-deletes it
      const d = readDrafts();
      d.ops = d.ops.filter((o) => !(o.op === "delete" && o.id === id));
      writeDrafts(d);
      upsertOp(artifactOut);
      closeForm();
      refreshApp();
      renderDrawer();
      toast((isNew ? "Draft created: " : "Draft saved: ") + title);
    });
  }

  function closeForm() {
    if (!built() || !drawerEl) return;
    editing = null;
    formWrapEl.hidden = true;
    formWrapEl.replaceChildren();
    listEl.hidden = false;
    drawerEl.querySelector(".curator-toolbar").hidden = false;
  }

  /* ---------- local data management ---------- */

  function localCounts() {
    const read = (key) => {
      try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
    };
    return {
      notes: Object.keys(read("edu-hub.notes.v1")).length,
      ratings: Object.keys(read("edu-hub.ratings.v1")).length,
    };
  }

  function clearNotesRatings() {
    const lc = localCounts();
    if (!lc.notes && !lc.ratings) { toast("No notes or ratings stored in this browser."); return; }
    if (!window.confirm("Delete all " + (lc.notes + lc.ratings) + " saved note(s)/rating(s) from this browser? The published catalog is not affected. This cannot be undone.")) return;
    localStorage.removeItem("edu-hub.notes.v1");
    localStorage.removeItem("edu-hub.ratings.v1");
    refreshApp();
    renderDrawer();
    toast("Notes and ratings cleared from this browser");
  }

  function clearAllLocalData() {
    const lc = localCounts();
    const d = readDrafts();
    const total = lc.notes + lc.ratings + d.ops.length;
    if (!total) { toast("Local storage is already empty."); return; }
    if (!window.confirm("Wipe ALL local data — " + lc.notes + " note(s), " + lc.ratings +
      " rating(s), and " + d.ops.length + " pending card draft(s) — from this browser? " +
      "The published catalog is not affected. This cannot be undone.")) return;
    localStorage.removeItem("edu-hub.notes.v1");
    localStorage.removeItem("edu-hub.ratings.v1");
    localStorage.removeItem(DRAFTS_KEY);
    refreshApp();
    renderDrawer();
    toast("All local data cleared");
  }

  /* ---------- export ---------- */

  function exportChanges() {
    const d = readDrafts();
    if (!d.ops.length) { toast("No local changes to export."); return; }
    const now = hashPublished();
    const payload = {
      type: "edu-hub-catalog-changes",
      version: 1,
      exportedAt: new Date().toISOString(),
      publishedHash: d.baseHash || now,
      publishedHashNow: now,
      summary: {
        upserts: d.ops.filter((o) => o.op === "upsert").length,
        deletes: d.ops.filter((o) => o.op === "delete").length,
      },
      ops: d.ops,
    };
    if (d.baseHash && d.baseHash !== now) payload.conflictWarning = true;

    d.lastExportAt = Date.now();
    writeDrafts(d);
    renderDrawer();

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const a = ce("a");
    a.href = URL.createObjectURL(blob);
    a.download = "edu-hub-catalog-changes.json";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Change set exported — hand the JSON to your repo maintainer to publish.");
  }

  /* ---------- access: hash + keyboard ---------- */

  function syncFromHash() {
    if (HASHES.includes(location.hash.toLowerCase())) openDrawer();
  }

  function init() {
    if (!hub()) return; // app.js missing — stay inert
    hub().onCatalogReady(() => reconcile());
    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.altKey && (e.key === "e" || e.key === "E")) {
        e.preventDefault();
        toggleDrawer();
      } else if (e.key === "Escape" && drawerOpen()) {
        closeDrawer();
      }
    });
    window.addEventListener("hashchange", syncFromHash);
    syncFromHash();
  }

  /* small API for power users and testing */
  window.EDUHubCurator = { open: openDrawer, close: closeDrawer, toggle: toggleDrawer, reconcile, readDrafts };

  /* used by app.js to show the "unsynced local details" flag above the grid */
  window.EDUHubLocalDraftsActive = () => readDrafts().ops.length;

  const flagBtn = document.getElementById("localFlagOpen");
  if (flagBtn) flagBtn.addEventListener("click", () => openDrawer());

  init();
})();
