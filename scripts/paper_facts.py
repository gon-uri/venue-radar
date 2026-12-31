"""Per-edition paper rules (ADR-075): length, review, preprints, dual submission.

data/paper_facts.yml holds facts read on the organizer's pages for one exact
edition. They never carry over to another year: an edition without an entry
shows nothing, and a rule the call does not state is left out, not guessed.
"""
from __future__ import annotations

from datetime import date
from html import escape
from pathlib import Path
from typing import Any

import yaml

from validate import DATA_DIR

PAPER_FACTS_PATH = DATA_DIR / "paper_facts.yml"
# Shown in this order.
RULES = {"length": "Length", "review": "Review", "preprints": "Preprints", "dual": "Under review elsewhere"}
VALUES = {
    "review": {"double-blind": "Double-blind", "single-blind": "Single-blind",
               "author's choice": "Anonymity optional", "open": "Open"},
    "preprints": {"allowed": "Allowed", "allowed, with limits": "Allowed, with limits", "not allowed": "Not allowed"},
    "dual": {"allowed": "Allowed", "allowed, with limits": "Allowed, with limits", "not allowed": "Not allowed"},
}
MAX_LENGTH = {"applies_to": 40, "length": 70, "note": 90}


def load_paper_facts(path: Path | None = None) -> dict[str, Any]:
    path = path or PAPER_FACTS_PATH
    if not path.exists():
        return {}
    data = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    facts = data.get("facts") if isinstance(data, dict) else None
    if not isinstance(facts, dict):
        raise ValueError(f"{path} must contain a 'facts' mapping")
    return facts


def _text_error(value: Any, limit: int) -> str | None:
    if not isinstance(value, str) or not value.strip():
        return "must be non-empty text"
    return f"must be at most {limit} characters" if len(value) > limit else None


def validate_paper_facts(
    conferences: list[dict[str, Any]], facts: dict[str, Any], today: date | None = None
) -> list[str]:
    today = today or date.today()
    known = {item.get("id") for item in conferences if isinstance(item, dict)}
    errors: list[str] = []
    for edition, entry in facts.items():
        label = f"Paper facts {edition}"
        if edition not in known:
            errors.append(f"{label}: unknown edition")
            continue
        if not isinstance(entry, dict):
            errors.append(f"{label}: entry must be a mapping")
            continue
        unknown = set(entry) - set(RULES) - {"applies_to", "checked"}
        if unknown:
            errors.append(f"{label}: unknown fields {', '.join(sorted(unknown))}")
        problem = _text_error(entry.get("applies_to"), MAX_LENGTH["applies_to"])
        if problem:
            errors.append(f"{label}: applies_to {problem}")
        try:
            if date.fromisoformat(str(entry.get("checked"))) > today:
                errors.append(f"{label}: checked must not be in the future")
        except ValueError:
            errors.append(f"{label}: checked must be an ISO date")
        if not any(key in entry for key in RULES):
            errors.append(f"{label}: needs at least one of {', '.join(RULES)}")
        for key in RULES:
            if key not in entry:
                continue
            rule = entry[key]
            if not isinstance(rule, dict):
                errors.append(f"{label}: {key} must be a mapping")
                continue
            extra = set(rule) - {"value", "note", "source_url"}
            if extra:
                errors.append(f"{label}: {key} has unknown fields {', '.join(sorted(extra))}")
            value = rule.get("value")
            if key == "length":
                problem = _text_error(value, MAX_LENGTH["length"])
                if problem:
                    errors.append(f"{label}: length {problem}")
            elif value not in VALUES[key]:
                errors.append(f"{label}: {key} must be one of {', '.join(VALUES[key])}")
            if "note" in rule:
                problem = _text_error(rule["note"], MAX_LENGTH["note"])
                if problem:
                    errors.append(f"{label}: {key} note {problem}")
                elif value != "allowed, with limits":
                    errors.append(f"{label}: {key} note is only for 'allowed, with limits'")
            elif value == "allowed, with limits":
                errors.append(f"{label}: {key} needs a note that says what the limits are")
            if not str(rule.get("source_url", "")).startswith("https://"):
                errors.append(f"{label}: {key} source_url must be HTTPS")
    return errors


def with_paper_facts(conferences: list[dict[str, Any]], facts: dict[str, Any]) -> list[dict[str, Any]]:
    """Attach each edition's own entry as `_paper_facts` (None when absent)."""
    return [{**conference, "_paper_facts": facts.get(conference["id"])} for conference in conferences]


def paper_rules_html(conference: dict[str, Any]) -> str:
    """"Submission rules" block of the opened row and the series page."""
    entry = conference.get("_paper_facts")
    if not entry:
        return ""
    rows, sources = [], []
    for key, name in RULES.items():
        rule = entry.get(key)
        if not rule:
            continue
        value = rule["value"] if key == "length" else VALUES[key][rule["value"]]
        if rule.get("note"):
            value += f": {rule['note']}"
        rows.append(f"<div><dt>{escape(name)}:</dt> <dd>{escape(value)}</dd></div>")
        if rule["source_url"] not in sources:
            sources.append(rule["source_url"])
    label = f"Rules source for {conference['short_title']}"
    links = " · ".join(
        f'<a href="{escape(url, quote=True)}" aria-label="{escape(label + (f", page {n}" if len(sources) > 1 else ""), quote=True)}">'
        f'{"Rules source" if n == 1 else f"Source {n}"}</a>' for n, url in enumerate(sources, 1))
    return (f'<div class="paper-rules"><p><b>Submission rules</b> ({escape(entry["applies_to"])})</p>'
            f'<dl>{"".join(rows)}</dl><p class="paper-rules-source">{links}</p></div>')
