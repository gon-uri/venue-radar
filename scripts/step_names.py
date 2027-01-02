"""The short name of a deadline in the list (ADR-080).

The list shows "Full paper submission deadline (extended)" as "Full paper". The
rule below shortens the organizers' wording. Where it would stay too long, or
would drop who may submit or whether the work is published, the data holds a
name written by hand: `short_label`. The opened row always has the full label.
"""
from __future__ import annotations

import re
from typing import Any

NAME_LIMIT = 34  # fits the milestone column on one line
# A bracket with one of these words changes who may submit or what it counts as.
LIMITS = re.compile(
    r"(?<!-)\bonly\b|non-archival|\bnot (?:published|in (?:the )?(?:proceedings|IEEE))|unpublished|"
    r"\b(?:required|mandatory|capped|tentative|participants|members?)\b|subject to change|\bindividual workshop", re.I)


def shorten(label: str) -> str:
    """The label without brackets, page counts and "submission deadline"."""
    name = re.sub(r"\s*\([^()]*\)", "", label.strip())
    name = re.sub(r"^Estimated\s+", "", name)
    name = re.sub(r"^Extended (?!abstract)", "", name)  # a later date, not an extended abstract
    name = re.sub(r",? \d+ pages.*$", "", name)
    name = re.sub(r"^((?:Mandatory|Abstract)\b.*?) for .*$", r"\1", name)
    name = re.sub(r"^Mandatory (?:title and )?abstract registration(?: deadline)?$", "Mandatory abstract", name)
    name = re.sub(r" (?:submission (?:deadline|date|on OpenReview)|submissions? due|submission|deadline)$", "", name)
    name = re.sub(r"^(Full|Short|Long|Technical)-paper$", r"\1 paper", name, flags=re.I)
    name = re.sub(r"^(Full|Short|Long|Regular|Final|Journal-track)$", r"\1 submission", name)
    name = name.replace(" and ", " & ")
    return name[:1].upper() + name[1:] if name else label


def step_name(deadline: dict[str, Any]) -> str:
    return deadline.get("short_label") or shorten(deadline["label"])


def valid_short_label(name: Any) -> bool:
    return isinstance(name, str) and bool(name.strip()) and len(name) <= NAME_LIMIT and not re.search(r"[()]", name)


def missing_name(deadline: dict[str, Any]) -> str | None:
    """Why this submission step needs a short_label, or None."""
    if "short_label" in deadline:
        return None
    name = shorten(deadline["label"])
    if len(name) > NAME_LIMIT:
        return f"the list would show '{name}', which is longer than {NAME_LIMIT} characters"
    if name in {"Submission", "Submissions due", "Full submission"}:
        return f"the list would show '{name}', which does not say what is due"
    brackets = re.findall(r"\([^()]*\)", deadline["label"])
    dropped = next((note for note in brackets if LIMITS.search(note)), None)
    if not dropped:  # "... for members only", "..., 4 pages, non-archival"
        words = re.sub(r"\([^()]*\)", "", deadline["label"])
        dropped = next((limit.group() for limit in LIMITS.finditer(words) if limit.group().lower() not in name.lower()), None)
    return f"the list would show '{name}' and drop '{dropped}'" if dropped else None
