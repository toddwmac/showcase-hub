#!/usr/bin/env python3
"""EDU AI Hub — review aggregation tool.

Aggregates reviewer exports into a single decision report.

Inputs (any mix, passed as positional arguments):
  * Markdown review packets  (files exported via "Download Markdown"; the
    machine-readable appendix at the end is parsed)
  * JSON backups             (files exported via "Download JSON backup")

Usage:
  python tools/aggregate-reviews.py reviews/*.md reviews/*.json -o review-report.md

Output: a Markdown report with a ranking table and per-design reviewer
comments. Uses data/artifacts.json for titles/descriptions; pass
--manifest to point at a different copy.

Stdlib only — no third-party dependencies.
"""

import argparse
import json
import re
import sys
from datetime import datetime
from pathlib import Path

REVIEW_MARKER = '"type": "edu-hub-review"'
FENCE_RE = re.compile(r"```json\s*(\{.*?\})\s*```", re.DOTALL)


def parse_markdown(path: Path):
    """Extract the edu-hub-review JSON block from an exported Markdown packet."""
    text = path.read_text(encoding="utf-8")
    candidates = [m.group(1) for m in FENCE_RE.finditer(text)]
    for blob in reversed(candidates):  # appendix is last; but accept any
        try:
            data = json.loads(blob)
        except json.JSONDecodeError:
            continue
        if isinstance(data, dict) and data.get("type") == "edu-hub-review":
            return normalize_review(data, path.stem)
    print(f"  ! {path.name}: no edu-hub-review appendix found — skipped", file=sys.stderr)
    return None


def parse_backup(path: Path):
    """Parse a JSON backup export (notes + ratings + optional reviewer)."""
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"  ! {path.name}: invalid JSON ({exc}) — skipped", file=sys.stderr)
        return None
    notes = data.get("notes") or {}
    ratings = data.get("ratings") or {}
    ids = sorted(set(notes) | set(ratings))
    votes = [
        {
            "id": i,
            "rating": ratings.get(i) if 1 <= ratings.get(i, 0) <= 5 else None,
            "comment": (notes.get(i) or {}).get("text", "").strip() or None,
        }
        for i in ids
    ]
    return normalize_review(
        {
            "type": "edu-hub-backup",
            "reviewer": data.get("reviewer"),
            "exportedAt": data.get("exportedAt"),
            "votes": votes,
        },
        path.stem,
    )


def normalize_review(data, fallback_reviewer):
    votes = []
    for v in data.get("votes", []):
        if not v.get("id"):
            continue
        votes.append(
            {
                "id": v["id"],
                "rating": v.get("rating") if isinstance(v.get("rating"), int) else None,
                "comment": (v.get("comment") or "").strip() or None,
            }
        )
    if not votes:
        return None
    return {
        "reviewer": (data.get("reviewer") or fallback_reviewer or "anonymous").strip(),
        "exportedAt": data.get("exportedAt"),
        "votes": votes,
    }


def load_manifest(path: Path):
    if not path.exists():
        return {}, {}
    data = json.loads(path.read_text(encoding="utf-8"))
    artifacts = {a["id"]: a for a in data.get("artifacts", [])}
    return artifacts, data.get("briefs", {})


def truncate(s, n=220):
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def main():
    ap = argparse.ArgumentParser(description="Aggregate EDU AI Hub reviewer exports.")
    ap.add_argument("files", nargs="+", help="Review .md packets and/or .json backups")
    ap.add_argument("-o", "--output", help="Write report to this file (default: stdout)")
    ap.add_argument("--manifest", help="Path to artifacts.json (default: auto-detect next to this script)")
    args = ap.parse_args()

    script_dir = Path(__file__).resolve().parent
    manifest_path = Path(args.manifest) if args.manifest else script_dir.parent / "data" / "artifacts.json"
    artifacts, briefs = load_manifest(manifest_path)

    reviews = []
    seen = {}
    for arg in args.files:
        path = Path(arg)
        if not path.exists():
            print(f"  ! {arg}: file not found — skipped", file=sys.stderr)
            continue
        review = parse_backup(path) if path.suffix.lower() == ".json" else parse_markdown(path)
        if not review:
            continue
        if review["reviewer"] in seen:
            print(f"  ! {path.name}: duplicate reviewer '{review['reviewer']}' — later file wins", file=sys.stderr)
        seen[review["reviewer"]] = path.name
        reviews.append(review)

    if not reviews:
        print("No usable reviews found.", file=sys.stderr)
        sys.exit(1)

    # ---- aggregate ----
    tally = {}  # id -> list of {reviewer, rating, comment}
    for r in reviews:
        for v in r["votes"]:
            tally.setdefault(v["id"], []).append(
                {"reviewer": r["reviewer"], "rating": v["rating"], "comment": v["comment"]}
            )

    rows = []
    for aid, votes in tally.items():
        rated = [v["rating"] for v in votes if v["rating"]]
        avg = round(sum(rated) / len(rated), 2) if rated else None
        meta = artifacts.get(aid, {})
        rows.append(
            {
                "id": aid,
                "title": meta.get("title", aid),
                "url": meta.get("url", ""),
                "model": meta.get("model", ""),
                "tool": meta.get("tool", ""),
                "brief": briefs.get(meta.get("briefId", ""), {}).get("title"),
                "avg": avg,
                "votes": len(votes),
                "comments": sum(1 for v in votes if v["comment"]),
                "detail": votes,
            }
        )
    rows.sort(key=lambda r: (r["avg"] is None, -(r["avg"] or 0), -r["votes"], r["title"]))

    now = datetime.now().strftime("%B %d, %Y at %H:%M")
    lines = []
    lines.append("# Applied AI Labs - Showcase Hub — Review Aggregation")
    lines.append("")
    lines.append(
        f"*Generated {now} · {len(reviews)} reviewer(s) · "
        f"{sum(len(r['votes']) for r in reviews)} vote(s)/comment(s) across {len(rows)} design(s)*"
    )
    lines.append("")
    lines.append("## Ranking")
    lines.append("")
    lines.append("| # | Design | Avg rating | Votes | Comments |")
    lines.append("|---|--------|-----------|-------|----------|")
    for i, r in enumerate(rows, 1):
        avg = f"{r['avg']:.1f} / 5" if r["avg"] is not None else "—"
        lines.append(f"| {i} | **{r['title']}** | {avg} | {r['votes']} | {r['comments']} |")
    lines.append("")

    lines.append("## Reviewer detail")
    lines.append("")
    for r in rows:
        mt = " · ".join(x for x in [r.get("model"), r.get("tool")] if x)
        meta_bits = [mt] if mt else ([r["source"]] if r["source"] else [])
        if r["brief"]:
            meta_bits.append(f"brief: {r['brief']}")
        lines.append(f"### {r['title']}")
        lines.append("")
        bits = [f"`{r['id']}`"] + meta_bits + ([f"[{r['url']}]({r['url']})"] if r["url"] else [])
        lines.append("*" + " · ".join(bits) + "*")
        lines.append("")
        if not r["detail"]:
            lines.append("_No votes recorded._")
            lines.append("")
        for v in sorted(r["detail"], key=lambda v: v["reviewer"].lower()):
            rating = f"{v['rating']}/5" if v["rating"] else "no rating"
            comment = f' — "{truncate(v["comment"])}"' if v["comment"] else ""
            lines.append(f"- **{v['reviewer']}**: {rating}{comment}")
        lines.append("")

    report = "\n".join(lines)
    if args.output:
        Path(args.output).write_text(report, encoding="utf-8", newline="\n")
        print(f"Report written to {args.output}")
    else:
        print(report)


if __name__ == "__main__":
    main()
