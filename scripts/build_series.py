"""Build one light page per conference series, plus sitemap.xml (ADR-070).

build_all.py calls build_series for docs/. Every date is in the HTML, so search engines and readers without JavaScript
see the full page; assets/series.js only adds the countdown and "Passed" marks.
Pages share static/series.css, static/series.js and the font files.

Usage: python3 scripts/build_series.py <output directory> [series-slug ...]
"""
from __future__ import annotations

import hashlib
import json
import re
import shutil
import sys
from datetime import date, timedelta
from html import escape
from pathlib import Path
from typing import Any, Iterable
from urllib.parse import urlencode

from archival_options import archival_label, load_archival_options, with_archival
from paper_facts import load_paper_facts, paper_rules_html, with_paper_facts
from build_changes import changes_feed, changes_page
from build_ics import SITE_URL, _older_year_link, feed_reference_date, is_past_edition, series_display_name, series_groups, series_slug
from build_site import (
    ASSETS_DIR,
    MONTHS,
    PLAN_B_TYPES,
    REPOSITORY_URL,
    SOCIAL_CARD_URL,
    _acceptance_cell,
    _attr,
    _clock_label,
    _display_conference_dates,
    _display_deadline_datetime,
    _feed_actions,
    _grace_attr,
    _grace_days,
    _icore_cell,
    _milestones,
    _moved_text,
    _previous_dates,
    _rank_slug,
    _shows_clock,
    _topic_labels,
)
from catalog_metadata import successor_map
from conference_scopes import load_scopes, with_scopes
from deadline_changes import load_changes
from validate import (
    SUBMISSION_TYPES,
    load_acceptance_rates,
    load_ccf_rankings,
    load_conferences,
    load_icore_rankings,
    parse_date,
    parse_datetime,
)

FONTS = ("sora-latin-600", "inter-latin-wght", "geist-mono-latin-400", "geist-mono-latin-600")
FONT_LICENSES = ("Sora-OFL.txt", "Inter-OFL.txt", "GeistMono-OFL.txt")
ESTIMATED = {"estimated", "not_yet_announced", "stale"}


def _location(conference: dict[str, Any]) -> str:
    location = str(conference.get("location") or "")
    return "Location to be announced" if location.casefold() in {"", "tbd", "to be announced"} else location


def _is_estimated(conference: dict[str, Any]) -> bool:
    return conference["confidence"] in ESTIMATED


MAIN_PAPER_TYPES = frozenset({"full_paper", "regular_paper"})
ROUTE_NAMES = {"extended_abstract": "Extended abstract", "late_abstract": "Late-breaking abstract", "resource_paper": "Resource paper",
               "short_paper": "Short paper", "special_session_paper": "Special-session paper", "workshop_paper": "Workshop paper",
               "journal_paper": "Journal-track paper", "discussion_paper": "Discussion paper"}
# The same type holds different tracks (an industry paper is stored as a short paper):
# without this word in its label, a track keeps the organizers' own name.
ROUTE_WORDS = {"short_paper": r"short", "extended_abstract": r"extended abstract", "late_abstract": r"abstract",
               "abstract": r"^(?!.*(?:paper|late-breaking))"}


def _route_name(deadline: dict[str, Any]) -> str:
    """What authors send on a route other than the main papers."""
    words = " ".join(re.sub(r"\([^()]*\)|^Estimated ", "", deadline["label"]).split())
    if re.search(ROUTE_WORDS.get(deadline["type"], ""), words.casefold()):
        return ROUTE_NAMES.get(deadline["type"], str(deadline["type"]).capitalize())
    own = re.split(r",| submissions?\b| deadline\b", words)[0].strip()
    return own[:1].upper() + own[1:]


def _first_step_name(label: str) -> str:
    """What authors send first, for a step without which no paper is accepted."""
    words = re.sub(r"\([^()]*\)", "", label).casefold()
    if "extended abstract" in words:
        return "Extended abstract"
    if "abstract" in words:
        return "Abstract"
    return "Submission form" if "form" in words else "Paper registration"


def next_steps(conference: dict[str, Any], reference: date) -> list[tuple[str, str]]:
    """The dates named in a search result (ADR-078): the next submission that
    is not over, main papers first, led by its required first step. Each is
    (name, date in words); empty when nothing is ahead or the meeting has begun."""
    if parse_date(conference["conference_start"]) <= reference:
        return []
    deadlines = sorted(conference.get("deadlines", []), key=lambda item: parse_datetime(item["datetime"]))
    estimated = lambda item: item.get("confidence", conference["confidence"]) != "confirmed"
    day = lambda item: parse_datetime(item["datetime"]).date()
    last_day = lambda item: day(item) + timedelta(days=_grace_days(conference, item))
    over = lambda item: last_day(item) < reference
    first_step = lambda route: next((item for item in deadlines if item.get("gate_for") == route["type"]), None)

    def when(item: dict[str, Any]) -> str:
        if estimated(item) and day(item) < reference:
            return f"expected by {_display_deadline_datetime(last_day(item).isoformat())}"
        return _display_deadline_datetime(item["datetime"]) + (" (estimated)" if estimated(item) else " (closed)" if over(item) else "")

    ahead = [item for item in deadlines if item["type"] in SUBMISSION_TYPES and not item.get("gate_for") and not over(item)]
    # Our own guess at a first step that is long past leaves nothing to say about its paper.
    ahead = [item for item in ahead if not (first_step(item) and estimated(first_step(item)) and over(first_step(item)))]
    route = next((item for types in (MAIN_PAPER_TYPES, PLAN_B_TYPES, SUBMISSION_TYPES) for item in ahead if item["type"] in types), None)
    if not route:
        return []
    first, main = first_step(route), route["type"] in MAIN_PAPER_TYPES
    if not first:
        return [("Submission deadline" if main else f"{_route_name(route)} deadline", when(route))]
    steps = [(f"{_first_step_name(first['label'])} deadline", when(first)), ("Full paper" if main else _route_name(route), when(route))]
    return steps[:1] if "expected by" in steps[0][1] else steps


def describe(name: str, edition: dict[str, Any], past: bool, reference: date, later: Iterable[dict[str, Any]] = ()) -> str:
    """Search-result text for one series. When the call of `edition` has closed,
    the first later edition with a step ahead is named as well."""
    dates = _display_conference_dates(edition["conference_start"], edition["conference_end"])
    place = _location(edition)
    where = "" if "to be announced" in place.casefold() else f" in {place}"
    if _is_estimated(edition):
        text = f"{edition['short_title']} {'was' if past else 'is'} expected around {dates}{where} (estimated)."
    else:
        text = f"{edition['short_title']} {'took' if past else 'takes'} place{where}, {dates}."
    for item in [] if past else [edition, *later]:
        steps = next_steps(item, reference)
        for index, (step, when) in enumerate(steps):
            if item is not edition and index == 0:  # "AAAI 2028 abstract deadline", but "ICSLP 2028 Show & Tell paper"
                step = f"{item['short_title']} {step if re.match(r'[A-Z]{2}|[^ ]+ (?:& )?[A-Z]', step) else step[0].lower() + step[1:]}"
            text += f" {step}: {when}."
        if steps:
            break
    return f"{text} All {name} dates, past editions, ranks and calendar feed."


def _event_json(edition: dict[str, Any]) -> str:
    """schema.org Event for a confirmed meeting with a known place."""
    if _is_estimated(edition) or "to be announced" in _location(edition).casefold():
        return ""
    mode = {"hybrid": "MixedEventAttendanceMode", "online": "OnlineEventAttendanceMode"}.get(
        edition.get("mode"), "OfflineEventAttendanceMode")
    event = {
        "@context": "https://schema.org", "@type": "Event",
        "name": f"{edition['short_title']}: {edition['title']}",
        "startDate": str(edition["conference_start"]), "endDate": str(edition["conference_end"]),
        "eventAttendanceMode": f"https://schema.org/{mode}",
        "location": {"@type": "Place", "name": edition["location"], "address": edition["location"]},
        "url": edition["website"],
    }
    text = json.dumps(event, ensure_ascii=False).replace("</", "<\\/")
    return f'<script type="application/ld+json">{text}</script>\n  '


def _facts(conference: dict[str, Any], icore: dict[str, Any], ccf_data: dict[str, Any], rates: dict[str, Any]) -> str:
    ccf = ccf_data["rankings"].get(conference["series"])
    ccf_html = (f'<a class="rank-link" data-rank="{_attr(_rank_slug(ccf["rank"]))}" href="{_attr(ccf_data["page_url"])}">'
                f'{escape(ccf["rank"])}</a>' if ccf else '<span class="rank-empty">&mdash;</span>')
    items = [("ICORE 2026", _icore_cell(conference, icore)), ("CCF 2026", ccf_html),
             ("Acceptance rate", _acceptance_cell(conference, rates)),
             ("Size", escape(str(conference.get("size") or "Unknown")))]
    archival = archival_label(conference.get("_archival"))
    if archival:
        items.append(("Publication", escape(archival)))
    return '<dl class="facts">' + "".join(f"<div><dt>{name}</dt><dd>{value}</dd></div>" for name, value in items) + "</dl>"


def _schedule(conference: dict[str, Any], previous: dict[tuple[str, str], dict[str, str]], past: bool) -> str:
    rows = []
    for item in _milestones(conference, previous):
        meeting = item["type"] == "conference_start"
        if meeting:
            shown = _display_conference_dates(conference["conference_start"], conference["conference_end"])
            label, instant = "Conference", f'{conference["conference_start"]}T00:00:00Z'
            until = f'{conference["conference_end"]}T23:59:59Z'
        else:
            shown, label = _display_deadline_datetime(item["datetime"]), item["label"]
            instant = until = item.get("instant") or str(item["datetime"])
        clock = f' <span class="clock">{_clock_label(item["datetime"])}</span>' if _shows_clock(item) else ""
        estimate = ' <span class="est">(est.)</span>' if item["estimated"] else ""
        last = item.get("previous") if item["estimated"] and not past else None
        basis = f'<span class="basis">Last edition: <a href="{_attr(last["url"])}">{escape(last["date"])}</a></span>' if last else ""
        if item.get("moved_from"):
            basis += f'<span class="basis">{_moved_text(item["moved_from"])}</span>'
        gate_for = f' data-gate-for="{_attr(item["gate_for"])}"' if item.get("gate_for") else ""
        rows.append(
            f'<tr data-type="{_attr(item["type"])}" data-instant="{_attr(instant)}" data-until="{_attr(until)}"{_grace_attr(item)}'
            f'{gate_for}'
            f'{" data-estimated" if item["estimated"] else ""}{" data-day-only" if item.get("approximate_time") or meeting else ""}>'
            f'<th scope="row">{escape(label)}</th><td>{escape(shown)}{clock}{estimate}{basis}</td><td class="state"></td></tr>')
    return ('<table class="schedule"><thead class="visually-hidden"><tr><th scope="col">Step</th><th scope="col">Date</th>'
            f'<th scope="col">Time left</th></tr></thead><tbody>{"".join(rows)}</tbody></table>')


def _links(conference: dict[str, Any], past: bool) -> str:
    links = [f'<a href="{_attr(conference["website"])}">Conference website</a>']
    cfp = conference.get("cfp_url")
    if cfp and cfp != conference["website"]:
        older = _older_year_link(cfp, conference["year"])
        links.append(f'<a href="{_attr(cfp)}">{"Previous call" if older else "Call for papers"}</a>')
    links.append(f'<a href="../../conferences/{_attr(conference["id"])}.ics" download>Download {escape(conference["short_title"])} calendar</a>')
    if not past:
        links.append(f'<a href="../../#{_attr(conference["id"])}">Show in the full list</a>')
    return f'<p class="links">{"".join(links)}</p>'


def _edition(conference: dict[str, Any], previous: dict[tuple[str, str], dict[str, str]], past: bool, featured: bool) -> str:
    dates = _display_conference_dates(conference["conference_start"], conference["conference_end"])
    estimated = _is_estimated(conference)
    checked = parse_date(conference["last_checked"])
    note = ('<p class="note">Dates marked (est.) are based on earlier editions. The organizers have not published them yet.</p>'
            if estimated and not past else "")
    heading = escape(conference["short_title"])
    return (
        f'<section class="edition{" is-featured" if featured else ""}{" is-past" if past else ""}" id="{_attr(conference["id"])}">'
        f'<h2>{heading}</h2>'
        f'<p class="meeting">{escape(_location(conference))} · {escape(dates)}{" (est.)" if estimated else ""}</p>'
        f'{note}{"<p class=next hidden></p>" if featured else ""}'
        f'{_schedule(conference, previous, past)}{'' if past else paper_rules_html(conference)}{_links(conference, past)}'
        f'<p class="checked">Last checked on {MONTHS[checked.month - 1]} {checked.day}, {checked.year}.</p></section>')


def _about(conference: dict[str, Any]) -> str:
    parts = []
    scope = conference.get("scope") or {}
    if scope.get("scope_summary"):
        older = scope.get("source_year") and scope["source_year"] < conference["year"]
        parts.append(f'<p>{escape(scope["scope_summary"])}{" (From the " + str(scope["source_year"]) + " call.)" if older else ""}</p>')
    value, entry = conference.get("_archival"), conference.get("_archival_entry")
    if value and entry:
        lead = "Archival track" if value["archival"] else "Non-archival"
        venue = f' · {entry["venue"]}' if value["archival"] and entry.get("venue") else ""
        source = f' (est., from the {entry["source_year"]} call)' if value["estimated"] else ""
        parts.append(f"<p><strong>{lead}:</strong> {escape(entry['track'] + venue + source)}</p>")
    parts.append(_topic_labels(conference["topics"]))
    return f'<section class="about"><h2>About this venue</h2>{"".join(parts)}</section>'


def series_page(slug: str, group: dict[str, Any], context: dict[str, Any]) -> str:
    """HTML of one series page."""
    reference, previous = context["reference"], context["previous"]
    name = series_display_name(group)
    order = lambda item: str(item["conference_start"])
    past = sorted((c for c in group["conferences"] if is_past_edition(c, reference)), key=order, reverse=True)
    future = sorted((c for c in group["conferences"] if not is_past_edition(c, reference)), key=order)
    lead = (future or past)[0]
    url = f"{SITE_URL}series/{slug}/"
    title = (f"{lead['short_title']} deadlines, dates and location | Venue Radar" if future
             else f"{name} dates and past editions | Venue Radar")
    description = describe(name, lead, not future, reference, future[1:])
    report = REPOSITORY_URL + "/issues/new?" + urlencode({
        "template": "correction.yml", "edition": lead["id"], "title": f"Correction: {lead['short_title']}"})
    editions = "".join(_edition(c, previous, False, c is lead) for c in future)
    if not future:
        following = context["successors"].get(lead["id"])
        continues = (f' It continues as <a href="../{_attr(series_slug(following["series"]))}/">{escape(following["short_title"])}</a>.'
                     if following else "")
        editions = f'<p class="note is-alone">No upcoming {escape(name)} edition is listed.{continues}</p>'
    archive = f'<h2 class="group-title">Past editions</h2>{"".join(_edition(c, previous, True, False) for c in past)}' if past else ""
    version = context["version"]
    page = f"""<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>document.documentElement.dataset.theme = 'light'; try {{ if (localStorage.getItem('venue-radar:theme') === 'dark') document.documentElement.dataset.theme = 'dark'; }} catch (error) {{}}</script>
  <title>{escape(title)}</title>
  <meta name="description" content="{_attr(description)}">
  <link rel="canonical" href="{_attr(url)}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Venue Radar">
  <meta property="og:title" content="{_attr(title)}">
  <meta property="og:description" content="{_attr(description)}">
  <meta property="og:url" content="{_attr(url)}">
  <meta property="og:image" content="{_attr(SOCIAL_CARD_URL)}">
  <meta name="twitter:card" content="summary_large_image">
  {_event_json(lead) if future else ""}<link rel="icon" type="image/svg+xml" href="../../static/favicon.svg">
  <link rel="stylesheet" href="../../static/series.css?v={version}">
</head>
<body>
  <header class="top"><a class="brand" href="../../">{context["logo"]}<span>Venue Radar</span></a><a href="../../">All conference deadlines</a></header>
  <main>
    <h1>{escape(name)}</h1>
    <p class="full-name">{escape(lead["title"])}</p>
    {_facts(lead, context["icore"], context["ccf"], context["rates"])}
    {editions}
    {_about(lead)}
    <section class="subscribe"><h2>Follow {escape(name)}</h2>
      <p>This calendar feed has every {escape(name)} edition. Subscribe once and new dates appear automatically.</p>
      {_feed_actions(f"series/{slug}.ics", name).replace(f'href="series/{slug}.ics"', f'href="../{slug}.ics"')}</section>
    {archive}
  </main>
  <footer><p>Estimated dates are marked (est.) and can change. Always check the organizer's call before submitting.</p>
    <p><a href="{_attr(report)}">Report outdated info</a> <a href="{_attr(REPOSITORY_URL)}">Venue Radar on GitHub</a></p></footer>
  <script src="../../static/series.js?v={version}" defer></script>
</body>
</html>
"""
    # Optional parts leave blank lines behind.
    return "\n".join(line.rstrip() for line in page.splitlines() if line.strip()) + "\n"


def _stylesheet() -> str:
    """The site's colour tokens (assets/base.css) followed by assets/series.css."""
    base = (ASSETS_DIR / "base.css").read_text(encoding="utf-8")
    tokens = re.findall(r":root(?:\[data-theme=\"dark\"\])? \{.*?\n    \}", base, flags=re.S)
    if len(tokens) != 2:
        raise ValueError("expected the light and dark :root token blocks in assets/base.css")
    return "\n".join([*tokens, (ASSETS_DIR / "series.css").read_text(encoding="utf-8")])


def sitemap(groups: dict[str, dict[str, Any]], changed: str = "") -> str:
    """sitemap.xml: the calendar and every series page, dated by its last review."""
    checked = {slug: max(str(c["last_checked"]) for c in group["conferences"]) for slug, group in groups.items()}
    entries = [(SITE_URL, max(checked.values()))]
    entries += [(f"{SITE_URL}changes/", changed)] if changed else []
    entries += [(f"{SITE_URL}series/{slug}/", day) for slug, day in sorted(checked.items())]
    body = "".join(f"  <url><loc>{escape(url)}</loc><lastmod>{day}</lastmod></url>\n" for url, day in entries)
    return ('<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{body}</urlset>\n')


def build_series(docs_dir: Path, only: set[str] | None = None, reference: date | None = None) -> list[Path]:
    conferences = with_archival(with_scopes(load_conferences(), load_scopes()), load_archival_options())
    conferences = with_paper_facts(conferences, load_paper_facts())
    groups = series_groups(conferences)
    unknown = (only or set()) - set(groups)
    if unknown:
        raise ValueError(f"unknown series: {', '.join(sorted(unknown))}")
    static = docs_dir / "static"
    static.mkdir(parents=True, exist_ok=True)
    files = {"series.css": _stylesheet(),
             "series.js": "\n".join((ASSETS_DIR / name).read_text(encoding="utf-8") for name in ("visits.js", "logic.js", "series.js")),
             "FONT-LICENSES.txt": "\n\n".join((ASSETS_DIR / "vendor" / name).read_text(encoding="utf-8") for name in FONT_LICENSES)}
    outputs = []
    for name, text in files.items():
        (static / name).write_text(text, encoding="utf-8")
        outputs.append(static / name)
    for source in [ASSETS_DIR / "favicon.svg", *(ASSETS_DIR / "vendor" / f"{font}.woff2" for font in FONTS)]:
        outputs.append(Path(shutil.copyfile(source, static / source.name)))
    logo = (ASSETS_DIR / "venue-radar.svg").read_text(encoding="utf-8")
    logo = re.sub(r"\s*<!--.*?-->", "", logo[logo.index("<svg"):], flags=re.S).strip()
    context = {
        "reference": reference or feed_reference_date(), "previous": _previous_dates(conferences),
        "successors": successor_map(conferences),
        "icore": load_icore_rankings()["rankings"], "ccf": load_ccf_rankings(), "rates": load_acceptance_rates()["rates"],
        "logo": logo.replace("<svg ", '<svg class="brand-mark" aria-hidden="true" focusable="false" ', 1).replace(' role="img" aria-label="Venue Radar"', "", 1),
        # Browsers may cache the shared files, so their address changes with them.
        "version": hashlib.sha256((files["series.css"] + files["series.js"]).encode()).hexdigest()[:8],
    }
    if not only:  # Pages of series that left the catalog go away with it.
        for old_page in docs_dir.glob("series/*/index.html"):
            if old_page.parent.name not in groups:
                old_page.unlink()
                old_page.parent.rmdir()
    for slug, group in groups.items():
        if only and slug not in only:
            continue
        page = docs_dir / "series" / slug / "index.html"
        page.parent.mkdir(parents=True, exist_ok=True)
        page.write_text(series_page(slug, group, context), encoding="utf-8")
        outputs.append(page)
    changes = load_changes()
    if changes:
        page = docs_dir / "changes" / "index.html"
        page.parent.mkdir(exist_ok=True)
        page.write_text(changes_page(changes, conferences, context), encoding="utf-8")
        (docs_dir / "changes.xml").write_text(changes_feed(changes, conferences), encoding="utf-8")
        outputs += [page, docs_dir / "changes.xml"]
    (docs_dir / "sitemap.xml").write_text(sitemap(groups, changes[0]["date"] if changes else ""), encoding="utf-8")
    return [*outputs, docs_dir / "sitemap.xml"]


def main() -> int:
    if len(sys.argv) < 2:
        print(__doc__)
        return 2
    outputs = build_series(Path(sys.argv[1]).resolve(), set(sys.argv[2:]) or None)
    print(f"Wrote {len(outputs)} files to {sys.argv[1]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
