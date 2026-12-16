/* ==========================================================================
   EDU AI Hub — My Notes pane
   Aggregates the visitor's notes and ratings into one readable drawer:
   read, edit inline, jump to cards, and export as Markdown, HTML, or
   plain text documents. A JSON backup/import is kept for moving data
   between browsers. Storage keys are shared with assets/app.js.
   ========================================================================== */

"use strict";

(() => {
  const root = document.getElementById("notes-root");
  const fileInput = document.getElementById("importFile");
  const REVIEWER_KEY = "edu-hub.reviewer.v1";

  function reviewerName() {
    try { return (localStorage.getItem(REVIEWER_KEY) || "").trim(); } catch { return ""; }
  }
  function setReviewerName(name) {
    try { localStorage.setItem(REVIEWER_KEY, name.trim()); } catch { /* storage unavailable */ }
  }

  /* ---------- plumbing ---------- */

  const hub = () => window.EDUHub || null;
  const ce = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };
  const escapeHtml = (s) =>
    String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function absoluteUrl(u) {
    try { return new URL(u, location.href).href; } catch { return u; }
  }
  function formatStamp(ms) {
    const d = new Date(ms);
    return d.toLocaleString(undefined, {
      month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
    });
  }
  function todaySlug() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function starsOf(rating) {
    const r = Math.max(0, Math.min(5, rating | 0));
    return "★".repeat(r) + "☆".repeat(5 - r);
  }
  const typeLabel = (t) => (t === "link" ? "External Link" : "Internal Link");
  const mtOf = (a) => {
    const parts = [a.model, a.tool].filter(Boolean).join(" · ");
    return parts || a.source || "";
  };
  const mtLine = (a) => (mtOf(a) ? "Model & Tool: " + mtOf(a) : "Model & Tool: unknown");

  /* ---------- entries ---------- */

  function getEntries() {
    const h = hub();
    if (!h) return [];
    const notes = h.getNotes();
    const ratings = h.getRatings();
    return h.getArtifacts()
      .filter((a) => notes[a.id] || ratings[a.id])
      .map((a) => ({
        artifact: a,
        note: notes[a.id] || null,
        rating: ratings[a.id] || 0,
      }))
      .sort((x, y) =>
        ((y.note && y.note.updated) || 0) - ((x.note && x.note.updated) || 0) ||
        y.rating - x.rating ||
        x.artifact.title.localeCompare(y.artifact.title));
  }

  function summarize(entries) {
    const noteCount = entries.filter((e) => e.note && e.note.text && e.note.text.trim()).length;
    const rated = entries.filter((e) => e.rating > 0);
    const avg = rated.length
      ? (rated.reduce((s, e) => s + e.rating, 0) / rated.length).toFixed(1)
      : null;
    const lastUpdated = entries.reduce((m, e) => Math.max(m, (e.note && e.note.updated) || 0), 0);
    return { noteCount, ratedCount: rated.length, avg, lastUpdated };
  }

  /* ---------- Markdown / HTML / text builders ---------- */

  function buildMarkdown(entries) {
    const s = summarize(entries);
    const reviewer = reviewerName();
    const lines = [];
    lines.push("# Applied AI Labs - Showcase Hub — Design Review", "");
    lines.push("**Reviewer:** " + (reviewer || "_(name not set)_"));
    lines.push("", "_Generated " + new Date().toLocaleString(undefined,
      { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) +
      " · " + s.noteCount + " note" + (s.noteCount === 1 ? "" : "s") +
      " · " + s.ratedCount + " rated" +
      (s.avg ? " · average " + s.avg + "/5" : "") + "_", "");
    lines.push("---", "");
    entries.forEach((e, i) => {
      const a = e.artifact;
      lines.push("## " + (i + 1) + ". " + a.title, "");
      lines.push("- **Resource:** [" + a.title + "](" + absoluteUrl(a.url) + ") (" + typeLabel(a.type) +
        (mtOf(a) ? " · " + mtOf(a) : "") + ")");
      lines.push("- Model & Tool: " + (mtOf(a) || "unknown"));
      lines.push("- **My rating:** " + (e.rating > 0 ? starsOf(e.rating) + " (" + e.rating + "/5)" : "Not rated"));
      if (e.note && e.note.updated) lines.push("- **Last updated:** " + formatStamp(e.note.updated));
      lines.push("");
      if (e.note && e.note.text.trim()) {
        lines.push("**My notes:**", "");
        lines.push(e.note.text.trim(), "");
      }
      lines.push("---", "");
    });
    lines.push("_From the [Applied AI Labs - Showcase Hub](https://toddwmac.github.io/showcase-hub/) — a project by " +
      "[Center For Applied AI](https://www.centerforappliedai.com). © 2025 Center For Applied AI._", "");

    // Machine-readable appendix — parsed by tools/aggregate-reviews.py
    const reviewData = {
      type: "edu-hub-review",
      reviewer: reviewer || "anonymous",
      exportedAt: new Date().toISOString(),
      votes: entries.map((e) => ({
        id: e.artifact.id,
        title: e.artifact.title,
        rating: e.rating || null,
        comment: e.note && e.note.text.trim() ? e.note.text.trim() : null,
      })),
    };
    lines.push("## Machine-readable appendix", "");
    lines.push("The block below is for the review aggregation tool — please keep it intact.", "");
    lines.push("```json", JSON.stringify(reviewData, null, 2), "```", "");
    return lines.join("\n");
  }

  function buildText(entries) {
    const s = summarize(entries);
    const reviewer = reviewerName();
    const divider = "-".repeat(64);
    const out = [];
    out.push("APPLIED AI LABS - SHOWCASE HUB - DESIGN REVIEW");
    out.push("Reviewer: " + (reviewer || "(name not set)"));
    out.push("Generated " + new Date().toLocaleString(undefined,
      { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }));
    out.push(s.noteCount + " note(s), " + s.ratedCount + " rated" + (s.avg ? ", average " + s.avg + "/5" : ""));
    out.push("=".repeat(64), "");
    entries.forEach((e, i) => {
      const a = e.artifact;
      out.push((i + 1) + ") " + a.title);
      out.push("   Resource: " + absoluteUrl(a.url) + " (" + typeLabel(a.type) + (mtOf(a) ? " | " + mtOf(a) : "") + ")");
      out.push("   Model & Tool: " + (mtOf(a) || "unknown"));
      out.push("   My rating: " + (e.rating > 0 ? e.rating + "/5 " + starsOf(e.rating) : "not rated"));
      if (e.note && e.note.updated) out.push("   Last updated: " + formatStamp(e.note.updated));
      if (e.note && e.note.text.trim()) {
        out.push("", "   Notes:");
        e.note.text.trim().split("\n").forEach((l) => out.push("   " + l));
      }
      out.push("", divider, "");
    });
    out.push("(c) 2025 Center For Applied AI - www.centerforappliedai.com");
    out.push("Generated from the Applied AI Labs - Showcase Hub: https://toddwmac.github.io/showcase-hub/");
    return out.join("\n");
  }

  function buildHtml(entries) {
    const s = summarize(entries);
    const reviewer = reviewerName();
    const gen = new Date().toLocaleString(undefined,
      { month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });
    const items = entries.map((e) => {
      const a = e.artifact;
      const meta = [typeLabel(a.type), mtOf(a) ? "Model & Tool: " + escapeHtml(mtOf(a)) : null,
        e.note && e.note.updated ? "Updated: " + escapeHtml(formatStamp(e.note.updated)) : null]
        .filter(Boolean).join(" · ");
      const rating = e.rating > 0
        ? '<span class="stars">' + starsOf(e.rating) + "</span> " + e.rating + "/5"
        : '<span class="unrated">Not rated</span>';
      const note = e.note && e.note.text.trim()
        ? "<blockquote>" + escapeHtml(e.note.text.trim()) + "</blockquote>"
        : "";
      return (
        "<article>\n  <h2>" + escapeHtml(a.title) + "</h2>\n" +
        '  <p class="entry-rating">' + rating + "</p>\n" +
        '  <p class="entry-meta"><a href="' + escapeHtml(absoluteUrl(a.url)) + '" target="_blank" rel="noopener">' +
        escapeHtml(a.title) + " ↗</a><br>" + meta + "</p>\n" + note + "\n</article>"
      );
    }).join("\n");
    return (
      "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"UTF-8\">\n" +
      "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">\n" +
      "<title>Applied AI Labs - Showcase Hub — Design Review</title>\n<style>\n" +
      "body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#16283a;background:#f2f5f8;margin:0;padding:2rem 1rem;line-height:1.55}\n" +
      ".wrap{max-width:760px;margin:0 auto}\n" +
      "header h1{font-family:Georgia,'Times New Roman',serif;color:#12304e;margin:0 0 .3rem;font-size:1.7rem}\n" +
      ".meta{color:#5b7080;font-size:.9rem;margin:0 0 1.8rem}\n" +
      "article{background:#fff;border:1px solid #dbe4ea;border-radius:12px;padding:1.1rem 1.25rem;margin-bottom:1rem}\n" +
      "h2{font-family:Georgia,'Times New Roman',serif;font-size:1.15rem;margin:0 0 .35rem;color:#12304e}\n" +
      ".stars{color:#e5a33d;letter-spacing:.12em}\n" +
      ".unrated{color:#9aaebd}\n" +
      ".entry-rating{margin:0 0 .2rem;font-size:.9rem}\n" +
      ".entry-meta{font-size:.8rem;color:#5b7080;margin:0}\n" +
      "a{color:#12304e}\n" +
      "blockquote{margin:.7rem 0 0;padding:.7rem .9rem;background:#fbf6ec;border-left:3px solid #e5a33d;border-radius:0 8px 8px 0;font-size:.92rem;white-space:pre-wrap}\n" +
      "footer{text-align:center;color:#5b7080;font-size:.8rem;margin-top:2rem}\n" +
      "@media print{body{background:#fff;padding:0}article{border:none;page-break-inside:avoid}}\n" +
      "</style>\n</head>\n<body>\n<div class=\"wrap\">\n" +
      "<header><h1>Applied AI Labs - Showcase Hub — Design Review</h1>" +
      '<p class="meta">Reviewer: ' + escapeHtml(reviewer || "(name not set)") + " · Generated " + escapeHtml(gen) + " · " + s.noteCount + " note(s) · " +
      s.ratedCount + " rated" + (s.avg ? " · average " + s.avg + "/5" : "") + "</p></header>\n" +
      items + "\n" +
      "<footer>© 2025 Center For Applied AI · www.centerforappliedai.com · Generated from the Applied AI Labs - Showcase Hub</footer>\n" +
      "</div>\n</body>\n</html>"
    );
  }

  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = ce("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function doExport(format) {
    const entries = getEntries();
    if (!entries.length) {
      if (hub()) hub().showToast("My notes: nothing to export yet"); // unreachable button state, belt & braces
      return;
    }
    const h = hub();
    const stamp = todaySlug();
    if (format === "md") {
      download("showcase-hub-review-" + stamp + ".md", buildMarkdown(entries), "text/markdown;charset=utf-8");
    } else if (format === "html") {
      download("showcase-hub-review-" + stamp + ".html", buildHtml(entries), "text/html;charset=utf-8");
    } else if (format === "txt") {
      download("showcase-hub-review-" + stamp + ".txt", buildText(entries), "text/plain;charset=utf-8");
    }
    if (h) h.showToast("My notes: " + format.toUpperCase() + " downloaded");
  }

  /* ---------- drawer UI ---------- */

  let drawerEl, listEl, statsEl;
  const debounceTimers = new Map(); // id -> timer

  function built() { return drawerEl !== undefined; }
  function isOpen() { return root && !root.hidden; }

  function buildDrawer() {
    if (built()) return;
    drawerEl = ce("aside", "curator-drawer notes-drawer");
    drawerEl.setAttribute("role", "dialog");
    drawerEl.setAttribute("aria-label", "My notes and ratings");
    drawerEl.innerHTML =
      '<header class="curator-head">' +
        '<div><h2>My Notes &amp; Ratings</h2>' +
        '<p class="curator-sub">Everything you\u2019ve noted or rated, in one place. Edit inline, then export a document.</p></div>' +
        '<button class="curator-close" type="button" aria-label="Close my notes pane">✕</button>' +
      "</header>" +
      '<div class="notes-stats"></div>' +
      '<details class="reviewer-guide">' +
        '<summary>How to review this staging hub</summary>' +
        '<div class="guide-body">' +
          '<ol>' +
            '<li><strong>Browse the cards</strong> on the main page — each one is a design produced by a different AI model for the same client brief.</li>' +
            '<li><strong>Open the artifacts</strong> that interest you (they open in a new tab). Layouts and tone vary on purpose — that variation is what you are comparing.</li>' +
            '<li><strong>Rate each design</strong> with the stars and jot <strong>notes</strong> in its Notes panel — or edit right here in this pane.</li>' +
            '<li>Type <strong>your name</strong> below so we can credit your review.</li>' +
            '<li>Click <strong>Download Markdown</strong> — that document <em>is</em> your finished review.</li>' +
            '<li><strong>Send it</strong> to your Center For Applied AI contact. That is all — they aggregate everyone\u2019s reviews.</li>' +
          '</ol>' +
          '<p class="guide-note">Your notes and ratings stay in this browser until you export. Nothing is uploaded anywhere.</p>' +
        '</div>' +
      '</details>' +
      '<div class="curator-list notes-list"></div>' +
      '<footer class="curator-foot">' +
        '<label class="reviewer-name">Your name <input id="reviewerName" type="text" placeholder="e.g. Dana Kim" maxlength="60" autocomplete="name"></label>' +
        '<div class="notes-export-row">' +
          '<button class="curator-primary" type="button" data-export="md">Download Markdown</button>' +
          '<button class="curator-btn" type="button" data-export="html">Download HTML</button>' +
          '<button class="curator-btn" type="button" data-export="txt">Download text</button>' +
        "</div>" +
        '<div class="notes-foot-secondary">' +
          '<button class="text-btn" type="button" data-action="import">Import JSON backup</button>' +
          "<span aria-hidden=\"true\">·</span>" +
          '<button class="text-btn" type="button" data-action="json">Download JSON backup</button>' +
          "<span aria-hidden=\"true\">·</span>" +
          '<button class="notes-edit-launch" type="button" data-action="curator" title="Open the card editor (Curator Mode)" aria-label="Open card editor">' +
            '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M3 17.25V21h3.75L17.8 9.94l-3.75-3.75L3 17.25zM20.7 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z" fill="currentColor"/></svg>' +
          "</button>" +
        "</div>" +
        '<p class="curator-hint">Exports are readable documents you can keep, print, or share. ' +
        "The JSON backup exists only for moving your notes between browsers.</p>" +
      "</footer>";

    root.replaceChildren(drawerEl);
    drawerEl.querySelector(".curator-close").addEventListener("click", close);
    statsEl = drawerEl.querySelector(".notes-stats");
    listEl = drawerEl.querySelector(".notes-list");
    drawerEl.querySelectorAll("[data-export]").forEach((b) =>
      b.addEventListener("click", () => doExport(b.dataset.export)));
    drawerEl.querySelector('[data-action="import"]').addEventListener("click", () => fileInput.click());
    const nameInput = drawerEl.querySelector("#reviewerName");
    nameInput.value = reviewerName();
    nameInput.addEventListener("input", () => setReviewerName(nameInput.value));
    drawerEl.querySelector('[data-action="json"]').addEventListener("click", exportJsonBackup);
    drawerEl.querySelector('[data-action="curator"]').addEventListener("click", () => {
      const c = window.EDUHubCurator;
      if (c && c.open) c.open(); // curator's open() closes this pane
    });
  }

  function refreshStats() {
    if (!built() || !drawerEl) return;
    const entries = getEntries();
    if (!entries.length) {
      statsEl.textContent = "";
      return;
    }
    const s = summarize(entries);
    statsEl.textContent = s.noteCount + " note" + (s.noteCount === 1 ? "" : "s") +
      " · " + s.ratedCount + " rated" +
      (s.avg ? " · average " + s.avg + "/5" : "") +
      (s.lastUpdated ? " · last updated " + formatStamp(s.lastUpdated) : "");
  }

  function renderList() {
    const entries = getEntries();
    listEl.replaceChildren();

    if (!entries.length) {
      listEl.append(ce("div", "notes-empty",
        "No notes or ratings yet. Open the Notes panel on any card to start — " +
        "everything you write stays in this browser."));
      return;
    }

    const h = hub();
    for (const e of entries) {
      const a = e.artifact;
      const entry = ce("div", "notes-entry");

      const head = ce("div", "notes-entry-head");
      head.append(ce("span", "notes-entry-stars" + (e.rating > 0 ? "" : " notes-entry-unrated"),
        e.rating > 0 ? starsOf(e.rating) : "Not rated"));
      if (e.note && e.note.updated) {
        head.append(ce("span", "notes-entry-when", "Saved " + formatStamp(e.note.updated)));
      }
      entry.append(head);

      const title = ce("a", "notes-entry-title", a.title + " ↗");
      title.href = a.url;
      title.target = "_blank";
      title.rel = "noopener";
      title.title = "Open this resource";
      entry.append(title);

      entry.append(ce("div", "notes-entry-meta",
        typeLabel(a.type) +
        (mtOf(a) ? " · Model & Tool: " + mtOf(a) : "") +
        (a.tags && a.tags.length ? " · " + a.tags.join(", ") : "")));

      const area = ce("textarea", "notes-entry-text");
      area.rows = 4;
      area.placeholder = "Add a note for this resource…";
      area.value = e.note ? e.note.text : "";
      area.dataset.id = a.id;
      entry.append(area);

      const foot = ce("div", "notes-entry-foot");
      const saved = ce("span", "notes-entry-saved");
      foot.append(saved);
      const jump = ce("button", "text-btn", "Open on card ↧");
      jump.type = "button";
      jump.addEventListener("click", () => {
        close();
        if (h) h.openCardNotes(a.id);
      });
      foot.append(jump);
      entry.append(foot);

      area.addEventListener("input", () => {
        clearTimeout(debounceTimers.get(a.id));
        debounceTimers.set(a.id, setTimeout(() => {
          if (h) {
            h.setNote(a.id, area.value); // syncs the card face + storage
            saved.textContent = area.value.trim() ? "Saved just now" : "";
          }
        }, 600));
      });

      listEl.append(entry);
    }
  }

  function renderDrawer() {
    if (!isOpen()) return;
    refreshStats();
    renderList();
  }

  function open() {
    const curator = window.EDUHubCurator;
    try { if (curator && curator.close) curator.close(); } catch { /* noop */ }
    buildDrawer();
    root.hidden = false;
    renderDrawer();
  }
  function close() {
    if (root) root.hidden = true;
  }
  function toggle() { isOpen() ? close() : open(); }

  function exportJsonBackup() {
    const h = hub();
    if (!h) return;
    const payload = {
      app: "Applied AI Labs - Showcase Hub",
      type: "edu-hub-backup",
      reviewer: reviewerName() || null,
      exportedAt: new Date().toISOString(),
      notes: h.getNotes(),
      ratings: h.getRatings(),
    };
    download("showcase-hub-backup.json", JSON.stringify(payload, null, 2), "application/json");
    h.showToast("My notes: JSON backup downloaded");
  }

  async function importJsonBackup(file) {
    const h = hub();
    if (!h) return;
    try {
      const data = JSON.parse(await file.text());
      if (typeof data !== "object" || data === null) throw new Error("bad file");
      h.importData(data.notes, data.ratings);
      renderDrawer();
      h.showToast("My notes: backup imported — notes and ratings restored");
    } catch {
      if (h) h.showToast("My notes: could not read that file — expected a hub backup JSON");
    } finally {
      fileInput.value = "";
    }
  }

  function init() {
    const h = hub();
    if (!h) return; // app.js missing — stay inert
    const btn = document.getElementById("myNotesBtn");
    if (!btn || !root || !fileInput) return; // stale HTML — stay inert rather than crash

    btn.addEventListener("click", toggle);

    fileInput.addEventListener("change", () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) importJsonBackup(file);
    });

    document.addEventListener("keydown", (e) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && (e.key === "n" || e.key === "N")) {
        e.preventDefault();
        toggle();
      } else if (e.key === "Escape" && isOpen()) {
        close();
      }
    });

    // live-refresh stats while the pane is open; list rebuilds on next open
    h.onNotesChanged(() => { if (isOpen()) refreshStats(); });
  }

  window.EDUHubNotesPane = { open, close, toggle, isOpen };
  init();
})();
