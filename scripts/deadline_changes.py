"""The deadline-change log, data/deadline_changes.yml (ADR-072).

It records submission deadlines that organizers moved or published, with the
day a review saw it. `record_changes.py` fills it; `build_changes.py` renders it.
"""

from __future__ import annotations

from datetime import date
from typing import Any

import yaml

from validate import DATA_DIR

CHANGES_PATH = DATA_DIR / "deadline_changes.yml"
KINDS = ("moved", "published", "correction")


def load_changes() -> list[dict[str, str]]:
    """All entries, newest first. The frozen test catalogue has no log."""
    if not CHANGES_PATH.exists():
        return []
    entries = yaml.safe_load(CHANGES_PATH.read_text(encoding="utf-8")) or []
    return [{key: str(value) for key, value in entry.items()} for entry in entries]


def validate_changes(changes: list[dict[str, str]], conferences: list[dict[str, Any]]) -> list[str]:
    errors, seen = [], set()
    editions = {item["id"] for item in conferences}
    for index, entry in enumerate(changes, 1):
        where = f"deadline_changes.yml entry {index}"
        absent = [key for key in ("date", "edition", "type", "label", "kind", "to") if not entry.get(key)]
        unknown = sorted(set(entry) - {"date", "edition", "type", "label", "kind", "from", "to"})
        if absent or unknown:
            errors.append(f"{where}: missing {absent}, unknown {unknown}")
            continue
        for key in ("date", "from", "to"):
            try:
                date.fromisoformat(entry.get(key, "2000-01-01"))
            except ValueError:
                errors.append(f"{where}: {key} must be YYYY-MM-DD")
        if entry["edition"] not in editions:
            errors.append(f"{where}: unknown edition {entry['edition']!r}")
        if entry["kind"] not in KINDS:
            errors.append(f"{where}: kind must be one of {', '.join(KINDS)}")
        if entry["kind"] == "moved" and entry.get("from") in (None, entry["to"]):
            errors.append(f"{where}: a moved deadline needs a different 'from' date")
        key = (entry["edition"], entry["type"], entry["to"], entry["date"])
        if key in seen:
            errors.append(f"{where}: repeated entry for {entry['edition']} {entry['type']}")
        seen.add(key)
    if [item.get("date", "") for item in changes] != sorted((item.get("date", "") for item in changes), reverse=True):
        errors.append("deadline_changes.yml: entries must be newest first")
    return errors


def moved_from(changes: list[dict[str, str]]) -> dict[tuple[str, str, str], str]:
    """(edition, type, current day) -> the published day it replaced."""
    moved: dict[tuple[str, str, str], str] = {}
    for item in changes:
        if item["kind"] == "moved":
            moved.setdefault((item["edition"], item["type"], item["to"]), item["from"])
    return moved
