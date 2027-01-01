"""Page and feed of the deadline-change log (ADR-072).

`build_series.py` writes them as `docs/changes/index.html` and `docs/changes.xml`,
because the page shares the series pages' frame and `docs/static/` files.
"""

from __future__ import annotations

from html import escape
from itertools import groupby
from typing import Any

from build_ics import REUSE_NOTE, SITE_URL, series_slug
from build_site import (REPOSITORY_URL, SOCIAL_CARD_URL, _attr, _deadline_source_url, _display_deadline_datetime,
                        _display_deadline_label, _short_label, reuse_line)

FEED_ENTRIES = 50
TITLE = "Recent deadline changes"
INTRO = "Submission deadlines that organizers moved or published, newest first. Each date is the day we saw the change."


def display_day(day: str) -> str:
    return _display_deadline_datetime(f"{day}T00:00:00Z")


def describe_change(item: dict[str, str]) -> str:
    new, old = display_day(item["to"]), item.get("from")
    if item["kind"] == "moved":
        return f"{new}. Moved from {display_day(old)}"
    if not old:
        return f"{new}. Newly published"
    if old == item["to"]:
        return f"{new}. Published, same as our estimate"
    return f"{new}. Published, our estimate was {display_day(old)}"


def _groups(changes: list[dict[str, str]], conferences: list[dict[str, Any]]) -> list[tuple[str, dict[str, Any], list[dict[str, str]]]]:
    """Shown changes as (day, edition, its changes that day)."""
    editions = {item["id"]: item for item in conferences}
    shown = sorted((item for item in changes if item["kind"] != "correction"), key=lambda item: item["edition"])
    shown.sort(key=lambda item: item["date"], reverse=True)
    return [(day, editions[edition], sorted(items, key=lambda item: item["to"]))
            for (day, edition), items in groupby(shown, key=lambda item: (item["date"], item["edition"]))]


def _source(edition: dict[str, Any], items: list[dict[str, str]]) -> str:
    match = next((d for d in edition.get("deadlines", []) if d["type"] == items[0]["type"]), None)
    return _deadline_source_url(edition, match) if match else edition["website"]


def _label(item: dict[str, str]) -> str:
    return _short_label(_display_deadline_label(item["label"]))


def changes_page(changes: list[dict[str, str]], conferences: list[dict[str, Any]], context: dict[str, Any]) -> str:
    sections = []
    for day, group in groupby(_groups(changes, conferences), key=lambda item: item[0]):
        rows = []
        for _, edition, items in group:
            lines = "".join(f'<li>{escape(_label(item))}: <strong>{display_day(item["to"])}</strong>{escape(describe_change(item).removeprefix(display_day(item["to"])))}</li>' for item in items)
            rows.append(f'<div class="change"><h3><a href="../series/{_attr(series_slug(edition["series"]))}/#{_attr(edition["id"])}">'
                        f'{escape(edition["short_title"])}</a></h3><ul>{lines}</ul>'
                        f'<p><a href="{_attr(_source(edition, items))}">Source</a></p></div>')
        sections.append(f'<section class="change-day"><h2><time datetime="{day}">{display_day(day)}</time></h2>{"".join(rows)}</section>')
    version = context["version"]
    return f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>document.documentElement.dataset.theme = 'light'; try {{ if (localStorage.getItem('venue-radar:theme') === 'dark') document.documentElement.dataset.theme = 'dark'; }} catch (error) {{}}</script>
  <title>{TITLE} | Venue Radar</title>
  <meta name="description" content="{_attr(INTRO)}">
  <link rel="canonical" href="{SITE_URL}changes/">
  <link rel="alternate" type="application/atom+xml" title="{TITLE}" href="../changes.xml">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Venue Radar">
  <meta property="og:title" content="{TITLE}">
  <meta property="og:description" content="{_attr(INTRO)}">
  <meta property="og:url" content="{SITE_URL}changes/">
  <meta property="og:image" content="{_attr(SOCIAL_CARD_URL)}">
  <link rel="icon" type="image/svg+xml" href="../static/favicon.svg">
  <link rel="stylesheet" href="../static/series.css?v={version}">
</head>
<body>
  <header class="top"><a class="brand" href="../">{context["logo"]}<span>Venue Radar</span></a><a href="../">All conference deadlines</a></header>
  <main>
    <h1>{TITLE}</h1>
    <p class="full-name">{INTRO}</p>
    <p class="follow"><a href="../changes.xml">Follow these changes in a feed reader (RSS)</a></p>
    {"".join(sections)}
  </main>
  <footer><p>Always check the organizer's call before submitting.</p>
    {reuse_line()}
    <p><a href="{_attr(REPOSITORY_URL)}">Venue Radar on GitHub</a></p></footer>
  <script src="../static/series.js?v={version}" defer></script>
</body>
</html>
"""


def changes_feed(changes: list[dict[str, str]], conferences: list[dict[str, Any]]) -> str:
    """Atom feed, one entry per edition and day. Entry ids never change."""
    groups = _groups(changes, conferences)[:FEED_ENTRIES]
    entries = []
    for day, edition, items in groups:
        moved = [item for item in items if item["kind"] == "moved"]
        title = f"{edition['short_title']}: {'deadline moved' if moved else 'dates published'}"
        if len(items) == 1:
            title = f"{edition['short_title']}: {_label(items[0])} {describe_change(items[0])}"
        text = "; ".join(f"{_label(item)}: {describe_change(item)}" for item in items)
        entries.append(
            f"  <entry>\n    <id>tag:gon-uri.github.io,2026:venue-radar/changes/{edition['id']}/{day}</id>\n"
            f"    <title>{escape(title)}</title>\n    <updated>{day}T12:00:00Z</updated>\n"
            f'    <link href="{SITE_URL}series/{series_slug(edition["series"])}/#{edition["id"]}"/>\n'
            f"    <summary>{escape(text)}. Source: {escape(_source(edition, items))}</summary>\n  </entry>\n")
    updated = groups[0][0] if groups else "2026-11-14"
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<feed xmlns="http://www.w3.org/2005/Atom">\n'
            f"  <id>tag:gon-uri.github.io,2026:venue-radar/changes</id>\n  <title>Venue Radar: {TITLE.lower()}</title>\n"
            f"  <updated>{updated}T12:00:00Z</updated>\n  <author><name>Venue Radar</name></author>\n  <rights>{escape(REUSE_NOTE)}</rights>\n"
            f'  <link href="{SITE_URL}changes/"/>\n  <link rel="self" href="{SITE_URL}changes.xml"/>\n{"".join(entries)}</feed>\n')
