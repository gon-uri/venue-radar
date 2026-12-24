#!/usr/bin/env python3
"""Log submission deadlines that changed since a git ref (ADR-072).

Compares data/conferences.yml at a base ref with the working tree and lists the
confirmed submission dates (and their mandatory gates) that are new or
different, and are missing from data/deadline_changes.yml. Exits 1 when any is
missing. With --write it adds them, newest first, for review:

- moved: the organizers changed a date they had published;
- published: a real date replaced our estimate, or a new route was announced.

Change kind to "correction" when our record was wrong and the organizers never
moved anything; corrections stay in the log and are not shown.

Usage: python3 scripts/record_changes.py --base origin/main [--write] [--date YYYY-MM-DD]
"""

from __future__ import annotations

import argparse
import subprocess
import sys
from datetime import date
from typing import Any, Iterable

import yaml

from deadline_changes import CHANGES_PATH, load_changes
from validate import ROOT, SUBMISSION_TYPES, load_conferences

CONFERENCES_PATH = "data/conferences.yml"


def _routes(edition: dict[str, Any]) -> list[dict[str, Any]]:
    """Submission routes and their gates as {type, day, confirmed, label}."""
    return [{"type": item["type"], "day": str(item["datetime"])[:10], "label": item["label"],
             "confirmed": item.get("confidence", edition["confidence"]) == "confirmed"}
            for item in edition.get("deadlines") or [] if item["type"] in SUBMISSION_TYPES or item.get("gate_for")]


def detect(before: Iterable[dict[str, Any]], after: Iterable[dict[str, Any]], day: str) -> list[dict[str, str]]:
    """Confirmed dates in `after` that `before` did not have. New editions are
    additions to the catalogue, not changes."""
    known = {edition["id"]: _routes(edition) for edition in before}
    changes = []
    for edition in after:
        if edition["id"] not in known:
            continue
        old, new = known[edition["id"]], _routes(edition)
        for route in new:
            same = [item for item in old if item["type"] == route["type"]]
            if not route["confirmed"] or any(item["day"] == route["day"] and item["confirmed"] for item in same):
                continue
            kept = {item["day"] for item in new if item["type"] == route["type"]} - {route["day"]}
            replaced = sorted((item for item in same if item["day"] not in kept),
                              key=lambda item: (not item["confirmed"], abs((date.fromisoformat(item["day"]) - date.fromisoformat(route["day"])).days)))
            change = {"date": day, "edition": edition["id"], "type": route["type"], "label": route["label"],
                      "kind": "moved" if replaced and replaced[0]["confirmed"] else "published"}
            if replaced:
                change["from"] = replaced[0]["day"]
            changes.append({**change, "to": route["day"]})
    return changes


def missing(changes: list[dict[str, str]], logged: Iterable[dict[str, str]]) -> list[dict[str, str]]:
    seen = {(item["edition"], item["type"], item["to"]) for item in logged}
    return [item for item in changes if (item["edition"], item["type"], item["to"]) not in seen]


def write(changes: list[dict[str, str]]) -> None:
    """Add entries above the existing ones, below the file's comments."""
    lines = CHANGES_PATH.read_text(encoding="utf-8").splitlines(keepends=True)
    top = next((index for index, line in enumerate(lines) if line.startswith("- ")), len(lines))
    text = yaml.safe_dump(changes, sort_keys=False, allow_unicode=True, width=1000)
    CHANGES_PATH.write_text("".join(lines[:top]) + text + "".join(lines[top:]), encoding="utf-8")


def main(argv: Iterable[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", required=True, help="git ref to compare with")
    parser.add_argument("--write", action="store_true", help="add the missing entries to data/deadline_changes.yml")
    parser.add_argument("--date", default=date.today().isoformat(), help="day the change was seen (default: today)")
    args = parser.parse_args(argv)
    shown = subprocess.run(["git", "show", f"{args.base}:{CONFERENCES_PATH}"], cwd=ROOT, capture_output=True, text=True)
    if shown.returncode:
        print(f"Cannot read {CONFERENCES_PATH} at {args.base}: {shown.stderr.strip()}")
        return 2
    loader = getattr(yaml, "CSafeLoader", yaml.SafeLoader)
    new = missing(detect(yaml.load(shown.stdout, loader), load_conferences(), args.date), load_changes())
    if not new:
        print("OK: every changed submission date is logged.")
        return 0
    for item in new:
        print(f"{item['kind']}: {item['edition']} {item['type']} {item.get('from', 'none')} -> {item['to']}")
    if args.write:
        write(new)
        print(f"Added {len(new)} entries to data/deadline_changes.yml. Check each kind: moved, published or correction.")
        return 0
    print(f"{len(new)} changed dates are not logged. Run: python3 scripts/record_changes.py --base {args.base} --write")
    return 1


if __name__ == "__main__":
    sys.exit(main())
