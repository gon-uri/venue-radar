from __future__ import annotations

import json
import base64
import hashlib
import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo
from html import escape
from pathlib import Path
from typing import Any
from urllib.parse import urlencode

import yaml
from build_ics import SITE_URL, _clock_label, _offset_minutes, _older_year_link, feed_reference_date, is_past_edition, series_display_name, series_groups, series_slug
from catalog_metadata import CITIES_PATH, CONFERENCE_FAMILIES_PATH, FAMILIES_PATH, city_region, load_mapping, map_events, successor_map, validate_catalog_metadata, validate_conference_families
from archival_options import ARCHIVAL_PATH, archival_label, load_archival_options, validate_archival_options, with_archival
from paper_facts import load_paper_facts, paper_rules_html, validate_paper_facts, with_paper_facts
from conference_scopes import SCOPES_PATH, all_topics, load_scopes, validate_scopes, with_scopes
from deadline_changes import load_changes, moved_from
from step_names import shorten, step_name

from validate import (
    DATA_DIR,
    DATA_PATH,
    CCF_PATH,
    ACCEPTANCE_PATH,
    ICORE_PATH,
    SUBMISSION_TYPES,
    acceptance_band,
    grace_days,
    load_acceptance_rates,
    load_ccf_rankings,
    load_conferences,
    load_controlled_topics,
    load_icore_rankings,
    parse_date,
    parse_datetime,
    stable_slug,
    validate_conferences,
    validate_acceptance_rates,
    validate_ccf_rankings,
    validate_icore_rankings,
)


ROOT = Path(__file__).resolve().parents[1]
DOCS_DIR = ROOT / "docs"
METADATA_PATH = DATA_DIR / "metadata.yml"
ASSETS_DIR = ROOT / "assets"
TOPIC_CATALOG = load_mapping(FAMILIES_PATH)
CITIES = load_mapping(CITIES_PATH)
CONFERENCE_FAMILIES = load_mapping(CONFERENCE_FAMILIES_PATH)
# Public wording approved with ADR-047 (project_docs/site_copy.md).
ARCHIVAL_TOOLTIP = (
    "At least one track for new papers offers archival publication; you may "
    "need to choose it when submitting. Check which track the deadline shown belongs to."
)
ARCHIVAL_FILTER_NOTE = (
    "Conferences where at least one track for new papers can be published in "
    "archival proceedings or a journal (for example ACM DL, IEEE Xplore, PMLR, "
    "LNCS). Not every track is archival: check that the deadline shown belongs "
    "to an archival track. (est.) means it is based on the previous edition; "
    "the new call is not out yet."
)
ARCHIVAL_ESTIMATE_TIP = "(est.) means it is based on the previous edition; the new call is not out yet."
TIME_ESTIMATE_TOOLTIP = (
    "Official day; exact hour/timezone unannounced. "
    "Countdown uses a provisional calendar time."
)
# Public copy for search results and link previews (site_copy.md owns wording).
PAGE_TITLE = "Venue Radar: ML, AI & Neuroscience Conference Deadlines"
PAGE_DESCRIPTION = (
    "Conference deadlines for machine learning, AI, neuroscience, healthcare, complex systems "
    "and control, with live countdowns, rankings, acceptance rates and auto-updating calendars."
)
# Pages serves only docs/ (generated output), so the card is served from the repository.
SOCIAL_CARD_URL = "https://raw.githubusercontent.com/gon-uri/venue-radar/main/assets/branding/social-card.png"
# Proves ownership in Google Search Console. Public, and must stay: Google rechecks it.
GOOGLE_SITE_VERIFICATION = "PGd9dIW_XbiBZH85QKT3Rygb9Qgsj9HOiVwk-INsvPQ"
SHARE_TEXT = (
    "Check out Venue Radar, a new conference calendar for ML, AI, neuroscience, and related fields. "
    "Search and filter submission deadlines, compare ICORE/CCF rankings, "
    "and check historical acceptance rates."
)

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
]


def _attr(value: Any) -> str:
    return escape(str(value), quote=True)


def _topic_labels(topics: list[str]) -> str:
    # Closed deadline rows show two tags plus "+N" (ADR-073); every tag stays in the markup.
    more = f' data-more="+{len(topics) - 2}"' if len(topics) > 2 else ""
    return f'<div class="topic-tags"{more}>' + " ".join(
        f'<span class="tag" data-topic="{_attr(_topic_slugs([topic]))}" title="{_attr(topic)}">{escape(TOPIC_CATALOG["labels"].get(topic, topic))}</span>'
        for topic in topics
    ) + '</div>'


def _conference_source_url(conference: dict[str, Any]) -> str:
    source_urls = conference.get("source_urls") or []
    if source_urls:
        return source_urls[0]
    return conference.get("cfp_url") or conference["website"]


def _deadline_source_url(
    conference: dict[str, Any], deadline: dict[str, Any]
) -> str:
    return deadline.get("source_url") or _conference_source_url(conference)


def _format_date(value: datetime) -> str:
    return f"{MONTHS[value.month - 1]} {value.day}, {value.year}"


def _deadline_iso_utc(value: Any) -> str:
    parsed = parse_datetime(value)
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


def _display_deadline_datetime(value: Any) -> str:
    parsed = parse_datetime(value)
    return _format_date(parsed)


def _host_zone(conference: dict[str, Any]) -> str | None:
    """IANA zone of the confirmed host city, else a real edition zone (not Etc/*)."""
    for city in CITIES.values():
        if conference.get("location") in city.get("locations", []):
            return city.get("tz")
    if "to be announced" in str(conference.get("location") or "").casefold():
        return None  # rollover drafts keep the prior host's zone
    zone = str(conference.get("timezone") or "")
    return zone if "/" in zone and not zone.startswith("Etc/") else None


def _effective_cutoff(conference: dict[str, Any], deadline: dict[str, Any]) -> tuple[str, str | None]:
    """UTC instant used for countdowns and closing, plus the zone it came from.

    A published day without an hour is stored as 23:59 AoE (-12:00). When the
    host zone is known, the countdown instead ends at 23:59 in that zone on the
    same day, which is never later than AoE (ADR-040). ICS stays all-day.
    """
    stored = deadline["datetime"]
    if deadline.get("time_precision") != "date" or _offset_minutes(stored) != -12 * 60:
        return _deadline_iso_utc(stored), None
    zone = _host_zone(conference)
    if not zone:
        return _deadline_iso_utc(stored), None
    day = parse_datetime(stored)
    local = datetime(day.year, day.month, day.day, 23, 59, tzinfo=ZoneInfo(zone))
    return local.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"), zone


def _display_deadline_label(label: str) -> str:
    cleaned = label.strip()
    suffix = " deadline"
    if cleaned.lower().endswith(suffix):
        cleaned = cleaned[: -len(suffix)].rstrip()
    return cleaned


def _display_conference_dates(start_value: Any, end_value: Any) -> str:
    start = parse_date(start_value)
    end = parse_date(end_value)
    if start == end:
        return f"{MONTHS[start.month - 1]} {start.day}, {start.year}"
    if start.year == end.year and start.month == end.month:
        return f"{MONTHS[start.month - 1]} {start.day}-{end.day}, {start.year}"
    if start.year == end.year:
        return (
            f"{MONTHS[start.month - 1]} {start.day} - "
            f"{MONTHS[end.month - 1]} {end.day}, {start.year}"
        )
    return (
        f"{MONTHS[start.month - 1]} {start.day}, {start.year} - "
        f"{MONTHS[end.month - 1]} {end.day}, {end.year}"
    )


def _region(conference: dict[str, Any]) -> str:
    """Map region of a known host city, so "Europe" finds Vienna (ADR-069)."""
    for city in CITIES.values():
        if conference.get("location") in city.get("locations", []):
            return city_region(city) or ""
    return ""


def _short_dates(start_value: Any, end_value: Any) -> str:
    """Compact meeting dates for the deadlines row, e.g. "Jul 31–Aug 5, 2027"."""
    start, end = parse_date(start_value), parse_date(end_value)
    first = f"{MONTHS[start.month - 1][:3]} {start.day}"
    if start == end:
        return f"{first}, {start.year}"
    if start.year != end.year:
        return f"{first}, {start.year}–{MONTHS[end.month - 1][:3]} {end.day}, {end.year}"
    last = str(end.day) if start.month == end.month else f"{MONTHS[end.month - 1][:3]} {end.day}"
    return f"{first}–{last}, {end.year}"


US_STATES = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO",
    "Connecticut": "CT", "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID",
    "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA",
    "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN",
    "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC",
    "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX",
    "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY",
}


def _short_place(location: str) -> str:
    """City and country for a deadline row (ADR-080). In the United States the
    state stays, as its postal code; two host cities stay two."""
    if location.casefold() in {"", "tbd", "to be announced"}:
        return "No place yet"
    place = re.sub(r"\s*\(city to be announced\)|;? city to be announced", ", no city yet", location, flags=re.I)
    place = place.replace("United Kingdom", "UK")
    if re.search(r" and |;|\(", place):
        return re.sub(r"\s*\([^)]*\)", "", place).replace(" and ", " + ")
    parts = place.split(", ")
    if len(parts) != 3:
        return place
    city, region, country = parts
    return f"{city}, {US_STATES.get(region, region)}, USA" if country == "USA" else f"{city}, {country}"


def _where_when(conference: dict[str, Any]) -> str:
    """Meeting dates and host city under the name on Upcoming Deadlines (ADR-069, ADR-080)."""
    estimate = ""
    if conference["confidence"] in {"estimated", "not_yet_announced", "stale"}:
        estimate = ' <span class="milestone-estimate" title="Conference dates estimated">(est.)</span>'
    dates = _short_dates(conference["conference_start"], conference["conference_end"])
    # The name above already gives the year of nearly every edition (ADR-073).
    years = set(re.findall(r"\b\d{4}\b", dates))
    if len(years) == 1 and years <= set(re.findall(r"\d{4}", conference["short_title"])):
        dates = re.sub(r", \d{4}$", "", dates)
    # Month and day stay together; narrow columns may break before the place.
    dates = re.sub(r"([A-Z][a-z]{2}) ", "\\1&nbsp;", escape(dates))
    return (f'<span class="where-when"><span class="visually-hidden">Meeting: </span>'
            f'<span class="when">{dates}{estimate}</span> '
            f'<span class="where">{escape(_short_place(str(conference.get("location") or "")))}</span></span>')


def _search_text(conference: dict[str, Any], extra: list[str] | None = None) -> str:
    topics = all_topics(conference)
    parts = [
        conference["series"],
        conference["title"],
        conference["short_title"],
        conference.get("location", ""),
        _region(conference),
        conference.get("confidence", ""),
        conference.get("size", ""),
        conference.get("submission_type", ""),
        " ".join(topics),
        " ".join(TOPIC_CATALOG["labels"].get(topic, topic) for topic in topics),
        " ".join(family["label"] for family in TOPIC_CATALOG["families"]
                 if family["id"] in CONFERENCE_FAMILIES.get(conference["series"], [])),
        conference.get("scope", {}).get("scope_summary", ""),
    ]
    if extra:
        parts.extend(extra)
    # HTML parsing turns CRLF and lone CR into LF; do the same here so the
    # data-search-base length matches the attribute value the browser reads.
    return " ".join(str(part) for part in parts if part).replace("\r\n", "\n").replace("\r", "\n")


def _topic_slugs(topics: list[str]) -> str:
    return " ".join(stable_slug(topic) for topic in topics)


def _value_slug(value: Any) -> str:
    return stable_slug(str(value))


def _metadata_label(value: Any) -> str:
    return f'<span class="meta-pill">{escape(str(value))}</span>'


def _rank_slug(rank: str) -> str:
    """CSS hook for the rank colour scale (ADR-060): A* -> a-star, A -> a."""
    return rank.lower().replace("*", "-star")


def _icore_cell(conference: dict[str, Any], rankings: dict[str, Any]) -> str:
    entry = rankings.get(conference["series"])
    if entry is None:
        return (
            '<span class="rank-empty" title="No ICORE 2026 main-track rank '
            'is listed for this conference series.">&mdash;</span>'
        )
    rank = entry["rank"]
    url = f'https://portal.core.edu.au/conf-ranks/{entry["portal_id"]}/'
    return (
        f'<a class="rank-link{" rank-top" if rank == "A*" else ""}" data-rank="{_attr(_rank_slug(rank))}" href="{_attr(url)}" '
        f'aria-label="ICORE 2026 rank {_attr(rank)}" '
        f'title="ICORE 2026: {_attr(rank)}. Applies to main-track full papers.">'
        f"{escape(rank)}</a>"
    )


def _ranking_cell(
    conference: dict[str, Any],
    icore: dict[str, Any],
    ccf: dict[str, Any],
    ccf_page: str,
) -> str:
    ccf_entry = ccf.get(conference["series"])
    if not ccf_entry and conference["series"] not in icore:
        return ('<span class="rank-empty" title="No ICORE 2026 main-track rank and no direct CCF 2026 rank">'
                '<span aria-hidden="true">&ndash;</span><span class="visually-hidden">Unranked</span></span>')
    if ccf_entry:
        rank = ccf_entry["rank"]
        ccf_html = (
            f'<a class="rank-link rank-link-ccf" data-rank="{_attr(_rank_slug(rank))}" href="{_attr(ccf_page)}" '
            f'aria-label="CCF 2026 rank {_attr(rank)}" '
            f'title="CCF 2026: {_attr(rank)}. Main-track full papers only.">'
            f"{escape(rank)}</a>"
        )
    else:
        ccf_html = '<span class="rank-empty" title="No direct CCF 2026 rank">&mdash;</span>'
    return (
        '<span class="rank-pair">'
        f"{_icore_cell(conference, icore)}"
        '<span class="rank-separator" aria-hidden="true">/</span>'
        f"{ccf_html}</span>"
    )


def _acceptance_cell(conference: dict[str, Any], rates: dict[str, Any]) -> str:
    entry = rates.get(conference["series"])
    if entry is None:
        return ('<span class="rate-unknown" title="No defensible historical rate is available">'
                '<span aria-hidden="true">&ndash;</span><span class="visually-hidden">Unknown</span></span>')
    percent = entry.get("percent")
    band = acceptance_band(percent) if percent is not None else entry["band"]
    detail = (
        f'{"~" if entry.get("approximate") else ""}{percent:g}% ({entry["year"]})'
        if percent is not None
        else "(estimated)"
    )
    return (
        '<span class="acceptance-cell">'
        f'<strong>{escape(band)}</strong> '
        f'<a href="{_attr(entry["source_url"])}" '
        f'title="{_attr(entry["track"])}; evidence year {entry["year"]}; {_attr(entry.get("basis", "historical rate"))}">'
        f"{escape(detail)}</a></span>"
    )


def _conference_calendar_href(conference: dict[str, Any]) -> str:
    return f"conferences/{conference['id']}.ics"


def _icon_symbol(name: str) -> str:
    """Turn a vendored Lucide SVG into a <symbol> for the shared sprite."""
    svg = (ASSETS_DIR / "vendor" / f"{name}.svg").read_text(encoding="utf-8")
    body = svg[svg.index(">", svg.index("<svg")) + 1: svg.rindex("</svg>")]
    return (
        f'<symbol id="icon-{name}" viewBox="0 0 24 24" stroke="currentColor" '
        f'stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{" ".join(body.split())}</symbol>'
    )


def _icon(name: str) -> str:
    """Reference a sprite icon; the class keeps the original Lucide name."""
    return (f'<svg class="lucide lucide-{name}" width="24" height="24" aria-hidden="true" '
            f'focusable="false"><use href="#icon-{name}"></use></svg>')


def _icon_sprite() -> str:
    symbols = "".join(_icon_symbol(name) for name in ("calendar-plus", "chevron-down", "download", "star"))
    return ('<!-- Icons: lucide-static v0.468.0, ISC (assets/vendor/Lucide-LICENSE) -->'
            '<svg class="icon-sprite" width="0" height="0" aria-hidden="true" focusable="false">'
            f'{symbols}</svg>')


def _calendar_file_link(conference: dict[str, Any]) -> str:
    """The button of an opened row (ADR-080)."""
    return (f'<a class="to-calendar" href="{_attr(_conference_calendar_href(conference))}" download '
            f'title="All dates of {_attr(conference["short_title"])}, as a calendar file">'
            f'{_icon("calendar-plus")}Add to calendar</a>')


def _conference_calendar_link(conference: dict[str, Any]) -> str:
    title = (
        f"Download an ICS calendar file for {conference['short_title']} with "
        "conference dates and deadlines."
    )
    slug = series_slug(conference["series"])
    series_title = (
        f"Calendar feed with every {conference['series']} edition; subscribe once "
        "and future editions appear automatically."
    )
    return (
        '<div class="row-calendar-actions">'
        f'<a class="row-calendar-button" href="{_attr(_conference_calendar_href(conference))}" '
        f'download title="{_attr(title)}" '
        f'aria-label="Download calendar for {_attr(conference["short_title"])}">'
        f'{_icon("download")}</a>'
        f'<a class="row-series-link" href="series/{_attr(slug)}.ics" '
        f'data-subscribe-series="{_attr(slug)}" title="{_attr(series_title)}" '
        f'aria-label="Series feed: subscribe to all {_attr(conference["series"])} editions">Series</a>'
        "</div>"
    )


def _round_coordinates(value: Any, digits: int = 3) -> Any:
    if isinstance(value, float):
        return round(value, digits)
    if isinstance(value, list):
        return [_round_coordinates(item, digits) for item in value]
    if isinstance(value, dict):
        return {key: _round_coordinates(item, digits) for key, item in value.items()}
    return value


REPOSITORY_URL = "https://github.com/gon-uri/venue-radar"


def _star_button(conference: dict[str, Any]) -> str:
    """Per-browser shortlist toggle keyed by series (hidden until JS runs)."""
    return (
        f'<button class="star-toggle" type="button" aria-pressed="false" hidden '
        f'data-star="{_attr(series_slug(conference["series"]))}" data-star-name="{_attr(conference["series"])}" '
        f'aria-label="Star {_attr(conference["series"])}" title="Star this series in this browser">'
        f'{_icon("star")}</button>'
    )


def _archival_tag(conference: dict[str, Any]) -> str:
    """Series-level archival option (ADR-047) as a small tag beside the date
    (Upcoming Deadlines, non-archival only since ADR-073) or under the dates
    (Conferences); nothing when not checked yet. The tip uses the instant data-tip bubble, not a native `title`."""
    value = conference.get("_archival")
    label = archival_label(value)
    if not label:
        return ""
    tip = ARCHIVAL_TOOLTIP if value["archival"] else ""
    if value["estimated"]:
        tip = f"{tip} {ARCHIVAL_ESTIMATE_TIP}".strip()
    classes = "archival-tag" + ("" if value["archival"] else " archival-tag-no")
    tip_attrs = f' tabindex="0" data-tip="{_attr(tip)}"' if tip else ""
    return f'<span class="{classes}"{tip_attrs}>{escape(label)}</span>'


def _size_fact(conference: dict[str, Any]) -> str:
    """Size in the opened row, where the table has no column for it (ADR-080)."""
    size = conference.get("size")
    return f'<p class="submission-facts fact-size"><span><b>Size:</b> {escape(size)}</span></p>' if size else ""


def _about_venue(conference: dict[str, Any]) -> str:
    """Expanded-row venue facts (ADR-050): the archival track stays visible;
    then this edition's paper rules (ADR-075); the sourced scope summary sits
    behind a closed "About this venue" toggle."""
    parts = []
    value, entry = conference.get("_archival"), conference.get("_archival_entry")
    if value and entry:
        source = f" (est., from the {entry['source_year']} call)" if value["estimated"] else ""
        if value["archival"]:
            venue = f" · {escape(entry['venue'])}" if entry.get("venue") else ""
            parts.append(f'<p class="about-archival"><b>Archival track:</b> {escape(entry["track"])}{venue}'
                         f'<span class="about-year">{escape(source)}</span></p>')
        else:
            parts.append(f'<p class="about-archival"><b>Non-archival:</b> {escape(entry["track"])}'
                         f'<span class="about-year">{escape(source)}</span></p>')
    parts.append(paper_rules_html(conference))
    scope = conference.get("scope") or {}
    if scope.get("scope_summary"):
        year = (f' <span class="about-year">(from the {scope["source_year"]} call)</span>'
                if scope.get("source_year") and scope["source_year"] < conference["year"] else "")
        parts.append('<details class="about-details"><summary>About this venue</summary>'
                     f'<p>{escape(scope["scope_summary"])}{year}</p></details>')
    return f'<div class="about-venue">{"".join(parts)}</div>' if any(parts) else ""


def _quick_bar() -> str:
    """Always-visible search and one-tap chips (ADR-049). Each chip mirrors an
    existing control in More filters (a family toggle or the archival box),
    so filtering, links and Clear filters keep a single source of truth."""
    chips = "".join(
        f'<button type="button" class="chip" data-chip-family="{_attr(family["id"])}" aria-pressed="false" '
        f'title="{_attr("Central conference focus: " + family["label"])}">{escape(family["chip"])}</button>'
        for family in TOPIC_CATALOG["families"]
    )
    chips += (f'<button type="button" class="chip chip-archival" data-chip-archival aria-pressed="false" '
              f'title="{_attr(ARCHIVAL_FILTER_NOTE)}">Archival option</button>')
    return (
        '<div class="quick-bar">'
        '<label class="qb-search"><span class="visually-hidden">Search</span>'
        '<input id="search" type="search" autocomplete="off" aria-keyshortcuts="/" placeholder="Search conferences, topics, cities"></label>'
        f'<div class="qb-chips" role="group" aria-label="Topic families and archival option">{chips}</div>'
        '</div>'
    )


def _radar() -> str:
    """The frame of the radar (ADR-083): the eight fields, which are filters, the key
    and empty layers for what assets/radar.js draws. Drawn before the scripts run, so
    the list below never moves."""
    rows = "".join(
        f'<button type="button" data-row="{_attr(family["id"])}" aria-pressed="false" '
        f'title="{_attr("Central conference focus: " + family["label"])}">'
        f'<span class="radar-name">{escape(family["chip"])}</span></button>'
        for family in TOPIC_CATALOG["families"]
    )
    layers = "".join(f'<g data-layer="{name}"></g>' for name in (
        "lines", "rings", "veil", "day", "weeks", "bars", "dots", "marks", "names", "ticks",
        "guide", "wayBars", "wayMarks", "wayNames"))
    keys = {
        "calls": [("", "confirmed", ""), ("is-weeks", "estimated", ""), ("is-soon", "this week", ""),
                  ("is-registered", "registered only", " data-key-registered hidden")],
        "paths": [("", "submission", ""), ("is-decision", "decision", ""), ("is-conference", "meeting", ""),
                  ("is-estimate", "estimated", "")],
    }
    lists = "".join(
        f'<ul class="radar-key" data-key-for="{name}" aria-hidden="true">'
        + "".join(f'<li{extra}><i class="{mark}"></i>{label}</li>' for mark, label, extra in items) + "</ul>"
        for name, items in keys.items()
    )
    return (
        '<section class="radar" id="radar" aria-label="Radar: open calls by field and time. The list below holds the same calls.">'
        f'<svg aria-hidden="true" focusable="false">{layers}</svg>{lists}'
        '<span class="radar-day" data-radar-day aria-hidden="true" hidden></span>'
        f'<div class="radar-rows" data-radar-rows role="group" aria-label="Fields">{rows}</div></section>'
    )


def _archival_filter() -> str:
    return (
        '<div class="archival-filter">'
        '<label class="check-option"><input type="checkbox" data-filter-group="archival" value="1">'
        '<span>Archival option</span></label>'
        f'<p class="archival-note">{escape(ARCHIVAL_FILTER_NOTE)}</p>'
        '</div>'
    )


def _series_page_link(conference: dict[str, Any], short: bool = False) -> str:
    """Link to the series page with every edition (ADR-070)."""
    label = f' aria-label="All dates and past editions of {_attr(conference["series"])}"' if short else ""
    return (f'<a class="series-page-link" href="series/{_attr(series_slug(conference["series"]))}/"{label}>'
            f'{"All dates" if short else "All dates and past editions"}</a>')


def listed_editions(conferences: list[dict[str, Any]], reference: date) -> list[dict[str, Any]]:
    """Editions on the main page (ADR-070): all that were not over at the last
    review, plus the latest edition of a series that has no such edition."""
    listed = []
    for group in series_groups(conferences).values():
        current = [item for item in group["conferences"] if not is_past_edition(item, reference)]
        listed += current or [max(group["conferences"], key=lambda item: str(item["conference_start"]))]
    keep = {item["id"] for item in listed}
    return [item for item in conferences if item["id"] in keep]


def _evidence_line(conference: dict[str, Any]) -> str:
    """Sources, review date and actions for one edition (ADR-040)."""
    estimated = conference["confidence"] != "confirmed"
    items = []
    cfp = conference.get("cfp_url")
    if cfp:
        older = _older_year_link(cfp, conference["year"])
        items.append(f'<a href="{_attr(cfp)}">{"Previous call" if older else "Call for papers"}</a>')
    dates = next((url for url in conference.get("source_urls") or [] if url not in {cfp, conference["website"]}), None)
    if dates:
        older = _older_year_link(dates, conference["year"])
        items.append(f'<a href="{_attr(dates)}">{"Previous dates" if older else "Dates source"}</a>')
    checked = parse_date(conference["last_checked"])
    items.append(f'<span>Checked {MONTHS[checked.month - 1][:3]} {checked.day}, {checked.year}</span>')
    if conference.get("mode") in {"hybrid", "online"}:
        items.append(f'<span>{escape(conference["mode"].capitalize())}</span>')
    if estimated:
        items.append('<span>Dates estimated</span>')
    items.append(_series_page_link(conference))
    items.append(f'<button class="link-button" type="button" data-copy-link="{_attr(conference["id"])}" hidden>Copy link</button>')
    report = REPOSITORY_URL + "/issues/new?" + urlencode({
        "template": "correction.yml", "edition": conference["id"],
        "title": f"Correction: {conference['short_title']}",
    })
    items.append(f'<a href="{_attr(report)}" target="_blank" rel="noopener noreferrer">Report outdated info</a>')
    return f'<div class="evidence-line">{"".join(items)}</div>'


# Kept under its old name for callers and tests.
_successors = successor_map


def _colgroup(widths: list[str]) -> str:
    columns = "".join(f'<col style="width: {width}">' for width in widths)
    return f"<colgroup>{columns}</colgroup>"


def _archival_attr(conference: dict[str, Any]) -> str:
    """"1" for Yes or Yes (est.), "0" for No, "" when not checked yet."""
    value = conference.get("_archival")
    return "" if value is None else "1" if value["archival"] else "0"


def _utf16_length(text: str) -> int:
    """String length as JavaScript counts it (UTF-16 code units)."""
    return len(text.encode("utf-16-le")) // 2


def _deadline_facts(conference: dict[str, Any], deadline: dict[str, Any]) -> dict[str, Any]:
    """One deadline as the scripts read it: `at` is the instant it closes, `day`
    the day the organizers published, in their own time zone (ADR-080)."""
    opens = deadline.get("opens_at")
    facts = {
        "type": deadline["type"],
        "at": _effective_cutoff(conference, deadline)[0],
        "day": parse_datetime(deadline["datetime"]).date().isoformat(),
        "gate_for": deadline.get("gate_for"),
        "opens_at": opens and _deadline_iso_utc(opens),
        "opens_day": opens and parse_datetime(opens).date().isoformat(),
        "open_observed_on": deadline.get("open_observed_on") and str(deadline["open_observed_on"]),
        "estimated": deadline.get("confidence", conference["confidence"]) != "confirmed",
        "approximate_time": deadline.get("time_precision") == "date",
        "grace": grace_days(conference, deadline),
    }
    return {name: value for name, value in facts.items() if value}


def _filter_attributes(
    conference: dict[str, Any],
    search_text: str | None,
    icore: dict[str, Any],
    ccf: dict[str, Any],
    rates: dict[str, Any],
    include_deadlines: bool = True,
) -> str:
    rate = rates.get(conference["series"])
    band = (
        acceptance_band(rate["percent"])
        if rate and rate.get("percent") is not None
        else rate.get("band", "Unknown") if rate else "Unknown"
    )
    deadlines = [_deadline_facts(conference, deadline) for deadline in conference.get("deadlines", [])]
    return (
        f'data-filter-row data-edition="{_attr(conference["id"])}" '
        f'data-series-slug="{_attr(series_slug(conference["series"]))}" '
        + (f'data-search="{_attr(search_text)}" ' if search_text is not None else "")
        + f'data-region="{_attr(_region(conference))}" '
        f'data-topics="{_attr(_topic_slugs(all_topics(conference)))}" '
        f'data-families="{_attr(" ".join(CONFERENCE_FAMILIES.get(conference["series"], [])))}" '
        f'data-size="{_attr(_value_slug(conference.get("size", "")))}" '
        f'data-icore="{_attr(icore.get(conference["series"], {}).get("rank", "Unranked"))}" '
        f'data-ccf="{_attr(ccf.get(conference["series"], {}).get("rank", "Unranked"))}" '
        f'data-acceptance="{_attr(_value_slug(band))}" '
        f'data-archival="{_archival_attr(conference)}" '
        f'data-confidence="{_attr(conference["confidence"])}" '
        f'data-conference-start="{_attr(conference["conference_start"])}" '
        f'data-conference-end="{_attr(conference["conference_end"])}"'
        + (f' data-deadlines="{_attr(json.dumps(deadlines, separators=(",", ":")))}"' if include_deadlines else "")
    )


def _previous_dates(conferences: list[dict[str, Any]]) -> dict[tuple[str, str], dict[str, str]]:
    """Estimate provenance (ADR-055): for each estimated milestone, the same
    milestone type in the nearest earlier edition of the series where it was
    confirmed, with that milestone's source. Maps (edition id, type) to
    {"date", "url"}."""
    by_series: dict[str, list[dict[str, Any]]] = {}
    for item in conferences:
        by_series.setdefault(item["series"], []).append(item)
    previous: dict[tuple[str, str], dict[str, str]] = {}
    for item in conferences:
        earlier = sorted((other for other in by_series[item["series"]] if other["year"] < item["year"]),
                         key=lambda other: other["year"], reverse=True)
        for deadline in item.get("deadlines", []):
            if deadline.get("confidence", item["confidence"]) == "confirmed":
                continue
            for other in earlier:
                match = next((d for d in other.get("deadlines", []) if d["type"] == deadline["type"]
                              and d.get("confidence", other["confidence"]) == "confirmed"), None)
                if match:
                    previous[(item["id"], deadline["type"])] = {
                        "date": _display_deadline_datetime(match["datetime"]),
                        "url": _deadline_source_url(other, match),
                    }
                    break
        if item["confidence"] in {"estimated", "not_yet_announced", "stale"}:
            # An estimated meeting rests on the last confirmed meeting's dates.
            meeting = next((other for other in earlier if other["confidence"] == "confirmed"), None)
            if meeting:
                previous[(item["id"], "conference_start")] = {
                    "date": _display_deadline_datetime(f'{meeting["conference_start"]}T00:00:00Z'),
                    "url": meeting["website"],
                }
    return previous


def _milestone_label(label: str, estimated: bool) -> str:
    """Display label; an estimated row already shows "(est.)", so a leading
    "Estimated" in the stored label is dropped (as in calendar titles, ADR-044)."""
    shown = _display_deadline_label(label)
    if estimated:
        shown = re.sub(r"^Estimated\s+", "", shown)
        shown = shown[:1].upper() + shown[1:]
    return shown


MOVED = moved_from(load_changes())


def _milestones(conference: dict[str, Any],
                previous: dict[tuple[str, str], dict[str, str]] | None = None) -> list[dict[str, Any]]:
    milestones = []
    previous = previous or {}
    for deadline in conference.get("deadlines", []):
        estimated = deadline.get("confidence", conference["confidence"]) != "confirmed"
        milestones.append({
            "previous": previous.get((conference.get("id"), deadline["type"])),
            "grace": grace_days(conference, deadline),
            "gate_for": deadline.get("gate_for"),
            "moved_from": None if estimated else MOVED.get((conference.get("id"), deadline["type"], str(deadline["datetime"])[:10])),
            "type": deadline["type"],
            "label": _milestone_label(deadline["label"], estimated),
            "short": step_name(deadline),
            "datetime": deadline["datetime"],
            "estimated": deadline.get("confidence", conference["confidence"]) != "confirmed",
            "approximate_time": deadline.get("time_precision") == "date",
            "show_time": True,
            "instant": _effective_cutoff(conference, deadline)[0],
            "host_zone": _effective_cutoff(conference, deadline)[1],
            "cutoff_note": deadline.get("cutoff_note"),
        })
        if deadline.get("opens_at"):
            # A recorded opening is always an exact published time (schema rule),
            # so it does not inherit the cutoff's date-only precision.
            milestones.append({
                "type": f'{deadline["type"]}_opens',
                "label": f'{_display_deadline_label(deadline["label"])} opens',
                "datetime": deadline["opens_at"],
                "estimated": deadline.get("confidence", conference["confidence"]) != "confirmed",
                "approximate_time": False,
                "show_time": True,
            })
    milestones.append({
        "previous": previous.get((conference.get("id"), "conference_start")),
        "type": "conference_start",
        "label": "Conference starts",
        "datetime": f'{conference["conference_start"]}T00:00:00Z',
        "estimated": conference["confidence"] in {"estimated", "not_yet_announced", "stale"},
        "show_time": False,
    })
    return sorted(milestones, key=lambda item: item.get("instant") or _deadline_iso_utc(item["datetime"]))


def _shows_clock(milestone: dict[str, Any]) -> bool:
    """Only confirmed cutoffs with a published hour show a clock time (ADR-039)."""
    return (
        milestone.get("show_time", False)
        and not milestone["estimated"]
        and not milestone.get("approximate_time")
    )


PLAN_B_BUTTON = "If rejected: fitting venues still open after this decision"
# Paper routes of a starred venue's path (ADR-074, ADR-083); abstract-only, poster,
# extended-abstract and non-archival discussion routes do not count.
PAPER_TYPES = frozenset({"full_paper", "regular_paper", "short_paper", "workshop_paper",
                         "special_session_paper", "journal_paper", "resource_paper"})
# Decisions on papers. Some venues decide twice: a second cycle (FORC) or a
# final round after revisions (IPCAI). Plan B follows the next one ahead.
DECISION_TYPES = frozenset({"notification", "second_cycle_notification", "final_notification"})


def _step_gap(milestone: dict[str, Any], following: dict[str, Any]) -> str:
    """How long a step lasts, written on the line to the next one: in days between
    two published dates, in round weeks next to an estimate, in months from 60 days."""
    first, last = (parse_datetime(item["datetime"]).date() for item in (milestone, following))
    days = (last - first).days
    about = "~" if milestone["estimated"] or following["estimated"] else ""
    if days <= 0:
        return ""
    amount, unit = ((round(days / 30.4), "month") if days >= 60 else
                    (round(days / 7), "week") if about and days >= 14 else (days, "day"))
    return f"{about}{amount} {unit}{'' if amount == 1 else 's'}"


def _deadline_grid_rows(milestones: list[dict[str, Any]], grid_id: str = "", edition: str = "") -> str:
    rows = []
    for index, milestone in enumerate(milestones):
        gap = _step_gap(milestone, milestones[index + 1]) if index + 1 < len(milestones) else ""
        gap = f'<span class="step-gap" aria-hidden="true">{gap}</span>' if gap else ""
        deadline_utc = milestone.get("instant") or _deadline_iso_utc(milestone["datetime"])
        row_hidden = ""
        estimate = ' <span class="milestone-estimate" title="Estimated date">(est.)</span>' if milestone["estimated"] else ""
        time_title = ""
        if milestone.get("approximate_time") and not milestone["estimated"]:
            tooltip = TIME_ESTIMATE_TOOLTIP
            if milestone.get("host_zone"):
                tooltip = (f"Official day; exact hour/timezone unannounced. The countdown ends at "
                           f"23:59 {milestone['host_zone']} time, the earliest likely cutoff.")
            time_title = f' title="{_attr(tooltip)}"'
        clock = local = ""
        if _shows_clock(milestone):
            clock = (
                f'<span class="deadline-clock" data-offset="{_offset_minutes(milestone["datetime"])}">'
                f'{escape(_clock_label(milestone["datetime"]))}</span>'
            )
            local = '<span class="deadline-local" data-local-time hidden></span>'
        when = (f'<time datetime="{_attr(deadline_utc)}"{time_title}>'
                f"{escape(_display_deadline_datetime(milestone['datetime']))}</time>")
        if milestone.get("cutoff_note"):
            # Official sources disagree; the stored instant is the earliest one.
            mark = (f'<span class="cutoff-note-mark" title="{_attr(milestone["cutoff_note"])}" '
                    f'aria-hidden="true">*</span>')
            if clock:
                clock = f'<span class="deadline-clock-wrap">{clock}{mark}</span>'
            else:
                when = f'<span class="deadline-clock-wrap is-date">{when}{mark}</span>'
        basis = ""
        if milestone.get("previous"):
            # What an estimate rests on: the confirmed date in the last edition that had it.
            basis = (f'<span class="deadline-basis">Last edition: '
                     f'<a href="{_attr(milestone["previous"]["url"])}">{escape(milestone["previous"]["date"])}</a></span>')
        if milestone.get("moved_from"):
            # The organizers changed this date (ADR-072); the collapsed row repeats it.
            basis += (f'<span class="deadline-basis" data-moved="{_attr(milestone["moved_from"])}">'
                      f'{_moved_text(milestone["moved_from"])}</span>')
        if milestone["type"] in DECISION_TYPES and edition:
            # Plan B (ADR-064): venues in the same field still open after this
            # decision. Script-only, so it starts hidden; core.js reveals it.
            basis += (f'<span class="plan-b-line" hidden><button class="link-button" type="button" '
                      f'data-plan-b="{_attr(edition)}">{escape(PLAN_B_BUTTON)}</button></span>')
        rows.append(
            f'<div class="deadline-grid-row{" is-estimate" if milestone["estimated"] else ""}" data-deadline-row data-entry-index="{index}" '
            f'data-deadline-type="{_attr(milestone["type"])}"{_grace_attr(milestone)}{row_hidden}>'
            f"{when}{clock}{estimate}"
            f'<span class="deadline-milestone"{_short_attr(milestone)}>'
            f"{escape(milestone['label'])}</span>{basis}{local}"
            f'<span class="deadline-passed" data-deadline-passed="{_attr(deadline_utc)}"></span>{gap}'
            "</div>"
        )
    grid_attr = f' id="{_attr(grid_id)}"' if grid_id else ""
    return f'<div class="deadline-grid" data-deadline-grid{grid_attr}>{"".join(rows)}</div>'


def _grace_attr(milestone: dict[str, Any]) -> str:
    return f' data-grace="{milestone["grace"]}"' if milestone.get("grace") else ""


def _moved_text(day: str) -> str:
    return f'Moved from {_display_deadline_datetime(f"{day}T00:00:00Z")}'


def _milestone_name(milestone: dict[str, Any]) -> str:
    return milestone.get("short") or shorten(milestone["label"])


def _short_attr(milestone: dict[str, Any]) -> str:
    """The name a closed row shows, where it differs from the label (ADR-080)."""
    name = _milestone_name(milestone)
    return f' data-short="{_attr(name)}"' if name != milestone["label"] else ""


def _short_label(label: str) -> str:
    """Label in the log of changed dates: long parenthetical qualifiers go,
    short ones such as "(extended)" stay."""
    short = re.sub(r"\s*\([^()]{16,}\)", "", label).strip()
    return short or label


def _day_text(milestone: dict[str, Any], year: int) -> str:
    """"Mon, Jan 4", or "Around May 4" for our own estimate; the year only when it is not `year`."""
    day = parse_datetime(milestone["datetime"]).date()
    text = f"{MONTHS[day.month - 1][:3]} {day.day}" + (f", {day.year}" if day.year != year else "")
    return f"Around {text}" if milestone["estimated"] else f"{WEEKDAYS[day.weekday()]}, {text}"


def _next_summary(milestones: list[dict[str, Any]], tags: str = "", step: dict[str, Any] | None = None) -> str:
    """The milestone cell of a closed row (ADR-080): the official day and hour,
    or our estimate, then the step's short name with the tags that qualify it.
    `step` is the one that was next on the review date, else the first milestone;
    core.js shows the current one."""
    first = next((item for item in milestones if step and (item["type"], item["datetime"]) == (step["type"], step["datetime"])), milestones[0])
    clock = f' <span class="deadline-clock">{escape(_clock_label(first["datetime"]))}</span>' if _shows_clock(first) else ""
    return ('<div class="next-summary"><div class="next-line"><strong class="next-when" data-next-when>'
            f'<span class="day">{escape(_day_text(first, feed_reference_date().year))}</span>{clock}</strong>'
            '<span class="status-tag" data-submission-status hidden></span><span class="moved-note" data-next-moved hidden></span></div>'
            f'<div class="next-line"><span class="next-what" data-next-what>{escape(_milestone_name(first))}</span>'
            f'<span class="papers-note" data-papers-note hidden>Main papers closed</span>{tags}</div>'
            '<span class="next-local" data-next-local hidden></span></div>')


def _cutoff_notes(milestones: list[dict[str, Any]]) -> str:
    """Each distinct cutoff note once, below all milestones (shown when the row
    is opened; the asterisk stays beside the date). Official sources disagree;
    the stored instant is the earliest one."""
    notes = list(dict.fromkeys(m["cutoff_note"] for m in milestones if m.get("cutoff_note")))
    if not notes:
        return ""
    items = "".join(f'<p><span class="visually-hidden">Note: </span>* {escape(note)}</p>' for note in notes)
    return f'<div class="cutoff-notes">{items}</div>'


def _mobile_row_disclosure(title: str, columns: int = 8) -> str:
    icon = _icon("chevron-down")
    return (
        f'<td class="mobile-row-disclosure" colspan="{columns}">'
        f'<button class="mobile-info-toggle" type="button" aria-expanded="false" '
        f'aria-label="More info for {_attr(title)}">'
        '<span data-mobile-info-label>More info</span>'
        f'<span aria-hidden="true">{icon}</span></button></td>'
    )


def glance(known: bool) -> str:
    """Class for a rank or rate that collapsed phone cards show (ADR-073)."""
    return " mobile-glance" if known else ""


LONG_NAME = 24  # characters; longer names are set slightly smaller, to stay on one line


def next_open_step(conference: dict[str, Any], reference: date) -> tuple[datetime, dict[str, Any]] | None:
    """The next step a newcomer can take on the review date, with the time it is listed
    at, or None. The rules of `computeSubmissionState` in logic.js: a required first
    step leads its paper and closes it, and a passed estimate counts by its last day."""
    if parse_date(conference["conference_start"]) <= reference:
        return None
    deadlines = conference.get("deadlines", [])
    closes = lambda item: datetime.fromisoformat(_effective_cutoff(conference, item)[0].replace("Z", "+00:00"))
    until = lambda item: closes(item) + timedelta(days=grace_days(conference, item))
    start = datetime(reference.year, reference.month, reference.day, tzinfo=timezone.utc)
    steps = []
    for route in deadlines:
        if route["type"] not in SUBMISSION_TYPES or route.get("gate_for"):
            continue
        gates = sorted((item for item in deadlines if item.get("gate_for") == route["type"]), key=closes)
        if all(until(item) > start for item in (route, *gates)):
            step = gates[0] if gates else route
            steps.append((closes(step) if closes(step) > start else until(step), step))
    return min(steps, key=lambda step: step[0], default=None)


def in_list_order(conferences: list[dict[str, Any]], reference: date) -> list[dict[str, Any]]:
    """The rows as the page lists them, so nothing moves when its script starts
    (ADR-081): open venues by their next step, then the others by their meeting."""
    steps = {item["id"]: next_open_step(item, reference) for item in conferences}

    def place(item: dict[str, Any]) -> tuple[bool, datetime, str]:
        step = steps[item["id"]]
        meeting = datetime.combine(parse_date(item["conference_start"]), time.min, timezone.utc)
        return not step, step[0] if step else meeting, stable_slug(item["id"])

    return [{**item, "_step": step[1]} if (step := steps[item["id"]]) else {**item, "_closed": True}
            for item in sorted(conferences, key=place)]


def _deadline_group_rows(
    conferences: list[dict[str, Any]],
    icore: dict[str, Any],
    ccf: dict[str, Any],
    ccf_page: str,
    rates: dict[str, Any],
    successors: dict[str, dict[str, Any]] | None = None,
    previous: dict[tuple[str, str], dict[str, str]] | None = None,
) -> str:
    successors = successors or {}
    previous = _previous_dates(conferences) if previous is None else previous
    rows = []
    for conference in conferences:
        milestones = _milestones(conference, previous)
        search_extras = []
        for deadline in conference.get("deadlines", []):
            # Labels and types are searchable; source URLs are not (they made
            # queries such as "2026" match later editions via old links).
            search_extras.extend([_display_deadline_label(deadline["label"]), deadline["type"]])
        search_text = _search_text(conference, search_extras)
        # The Conferences tab reads its search text as this prefix (no duplicate attribute).
        base_text = _search_text(conference)
        assert search_text.startswith(base_text), conference["id"]
        group_id = stable_slug(conference["id"])
        grid_id = f"milestones-{group_id}"
        detail_id = f"detail-{group_id}"
        # ADR-068: every row opens (whole-row click or this chevron) into a
        # full-width panel: venue facts beside the schedule timeline.
        toggle_html = (
            f"<td class=\"row-toggle-cell\"><button class=\"deadline-toggle\" type=\"button\" aria-expanded=\"false\" "
            f"aria-controls=\"{_attr(detail_id)}\" "
            f"aria-label=\"Show schedule and sources for {_attr(conference['short_title'])}\">"
            "<span class=\"expand-icon\" aria-hidden=\"true\"></span>"
            "</button></td>"
        )
        # ADR-073: tags mark exceptions only. The archival track of the other
        # venues is in the opened row. Phones show known ranks and rates on the card.
        archival = _archival_tag(conference) if conference.get("_archival") and not conference["_archival"]["archival"] else ""
        ranked = conference["series"] in icore or conference["series"] in ccf
        long_name = ' class="long-name"' if len(conference["short_title"]) > LONG_NAME else ""
        successor_html = ""
        following = successors.get(conference["id"])
        if following:
            successor_html = (
                f'<a class="successor-link" data-successor-link href="#deadline-{_attr(following["id"])}" '
                f'data-successor="{_attr(following["id"])}" hidden>'
                f'Next: {escape(following["short_title"])}</a>'
            )
        rows.append(
            f'<tr class="deadline-group-row{" starts-closed" if conference.get("_closed") else ""}" id="deadline-{_attr(group_id)}" '
            f'{_filter_attributes(conference, search_text, icore, ccf, rates)} '
            f'data-search-base="{_utf16_length(base_text)}" '
            f'data-deadline-group="{_attr(group_id)}" data-expanded="false">'
            f"{toggle_html}"
            f'<td data-label="Conference"><a{long_name} href="{_attr(conference["website"])}">{escape(conference["short_title"])}</a>{_star_button(conference)}{_where_when(conference)}</td>'
            '<td data-label="Time left"><div class="time-left-cell">'
            '<span class="time-left" data-time-left aria-hidden="true">&ndash;</span>'
            '<span class="visually-hidden" data-time-left-sr></span>'
            '<span class="own-clock" data-own-clock hidden></span><span class="spare" data-spare hidden></span>'
            '</div></td>'
            f'<td class="deadline-combined-cell" data-label="Next milestone">{_next_summary(milestones, archival, conference.get("_step"))}{successor_html}</td>'
            f'<td class="mobile-detail{glance(ranked)}" data-label="ICORE / CCF">{_ranking_cell(conference, icore, ccf, ccf_page)}</td>'
            f'<td class="mobile-detail{glance(conference["series"] in rates)}" data-label="Accept. rate">{_acceptance_cell(conference, rates)}</td>'
            f"<td class=\"mobile-detail\" data-label=\"Topics\">{_topic_labels(conference.get('topics', []))}</td>"
            f"<td class=\"mobile-detail\" data-label=\"Size\">{_metadata_label(conference.get('size', ''))}</td>"
            f'<td class="row-detail mobile-detail" id="{_attr(detail_id)}" colspan="8" data-label="Schedule">'
            f'<div class="row-detail-inner"><div class="detail-schedule">'
            f'{_deadline_grid_rows(milestones, grid_id, conference["id"])}{_cutoff_notes(milestones)}</div>'
            f'<div class="detail-facts{"" if conference.get("_paper_facts") else " no-rules"}"><p class="submission-facts" data-submission-facts hidden></p><p class="submission-facts fact-topics" data-topics-fact></p>'
            f'{_size_fact(conference)}{_about_venue(conference)}<div class="detail-links">{_calendar_file_link(conference)}{_evidence_line(conference)}</div></div></div></td>'
            f"{_mobile_row_disclosure(conference['short_title'], 8)}"
            "</tr>"
        )
    return "\n".join(rows)


def _conference_rows(
    conferences: list[dict[str, Any]],
    icore: dict[str, Any],
    ccf: dict[str, Any],
    ccf_page: str,
    rates: dict[str, Any],
) -> str:
    rows = []
    for conference in sorted(
        conferences,
        key=lambda item: (parse_date(item["conference_start"]), item["id"]),
    ):
        date_estimate = (
            ' <span class="milestone-estimate" title="Conference dates estimated">(est.)</span>'
            if conference["confidence"] in {"estimated", "not_yet_announced", "stale"}
            else ""
        )
        rows.append(
            f'<tr id="conference-{_attr(stable_slug(conference["id"]))}" '
            f'{_filter_attributes(conference, None, icore, ccf, rates, include_deadlines=False)} data-conference-row>'
            f"<td data-label=\"Conference\"><a href=\"{_attr(conference['website'])}\">{escape(conference['short_title'])}</a>{_star_button(conference)}</td>"
            f"<td data-label=\"Dates\">{escape(_display_conference_dates(conference['conference_start'], conference['conference_end']))}{date_estimate}{_archival_tag(conference)}</td>"
            f"<td data-label=\"Location\">{escape(conference.get('location', 'TBD'))}</td>"
            f"<td class=\"mobile-detail\" data-label=\"Topics\">{_topic_labels(conference.get('topics', []))}</td>"
            f'<td class="mobile-detail" data-label="Accept. rate">{_acceptance_cell(conference, rates)}</td>'
            f'<td class="mobile-detail" data-label="ICORE / CCF">{_ranking_cell(conference, icore, ccf, ccf_page)}</td>'
            f"<td class=\"mobile-detail\" data-label=\"Size\">{_metadata_label(conference.get('size', ''))}</td>"
            f"<td class=\"mobile-detail\" data-label=\"Calendar\">{_conference_calendar_link(conference)}{_series_page_link(conference, short=True)}</td>"
            f"{_mobile_row_disclosure(conference['short_title'])}"
            "</tr>"
        )
    return "\n".join(rows)


def _max_last_checked(conferences: list[dict[str, Any]]) -> str:
    dates = [parse_date(conference["last_checked"]) for conference in conferences]
    if not dates:
        return "unknown"
    latest = max(dates)
    return f"{MONTHS[latest.month - 1]} {latest.day}, {latest.year}"


def _load_metadata(path: Path = METADATA_PATH) -> dict[str, Any]:
    if not path.exists():
        return {}
    with path.open("r", encoding="utf-8") as handle:
        data = yaml.safe_load(handle) or {}
    if not isinstance(data, dict):
        raise ValueError(f"{path} must contain a YAML mapping")
    return data


def _dataset_last_updated(conferences: list[dict[str, Any]]) -> str:
    metadata = _load_metadata()
    if metadata.get("last_updated"):
        updated = parse_date(metadata["last_updated"])
        return f"{MONTHS[updated.month - 1]} {updated.day}, {updated.year}"
    return _max_last_checked(conferences)


def _topics(conferences: list[dict[str, Any]]) -> list[str]:
    return sorted(
        {topic for conference in conferences for topic in all_topics(conference)},
        key=lambda value: value.casefold(),
    )


def _unique_values(conferences: list[dict[str, Any]], field: str) -> list[str]:
    return sorted(
        {
            str(conference[field])
            for conference in conferences
            if str(conference.get(field, "")).strip()
        },
        key=lambda value: value.casefold(),
    )


def _checkbox_group(
    label: str,
    group: str,
    values: list[str],
    slug_values: bool = True,
    link_href: str | None = None,
) -> str:
    boxes = []
    for value in values:
        filter_value = stable_slug(value) if slug_values else value
        boxes.append(
            "<label class=\"check-option\">"
            f"<input type=\"checkbox\" data-filter-group=\"{_attr(group)}\" "
            f"value=\"{_attr(filter_value)}\">"
            f"<span>{escape(value)}</span>"
            "</label>"
        )
    heading = escape(label)
    if link_href:
        heading = f'<a href="{_attr(link_href)}">{heading}</a>'
    return (
        "<fieldset class=\"filter-group\">"
        f"<legend>{heading}</legend>"
        f"<div class=\"check-list\">{''.join(boxes)}</div>"
        "</fieldset>"
    )


FEED_ROWS = [
    ("submissions.ics", "Submission deadlines",
     "New-paper and abstract deadlines, including required registration steps"),
    ("calendar-all.ics", "All events", "Meeting dates and milestones of current and upcoming editions"),
    ("conferences.ics", "Conference dates", "Meeting dates only"),
]


def _feed_actions(path: str | None, name: str) -> str:
    """Subscribe buttons for one feed. A picker passes no path: its buttons stay
    hidden, without addresses, until site.js sets them for the choice (ADR-076)."""
    google = webcal = download = hidden = copy = ""
    if path:
        copy = SITE_URL + path
        webcal_url = "webcal://" + copy.split("://", 1)[1]
        google = f' href="{_attr("https://calendar.google.com/calendar/render?cid=" + webcal_url)}"'
        webcal = f' href="{_attr(webcal_url)}"'
        download = f' href="{_attr(path)}"'
    else:
        hidden = " hidden"
    return (
        f'<div class="feed-actions" data-feed-actions data-feed-name="{_attr(name)}"{hidden}>'
        f'<a class="feed-link" data-feed-google{google} target="_blank" '
        f'rel="noopener noreferrer" title="Subscribe in Google Calendar">Google</a>'
        f'<a class="feed-link" data-feed-webcal{webcal} '
        f'title="Subscribe in Apple Calendar or another app that opens webcal links">Apple</a>'
        f'<button class="feed-link" type="button" data-copy-feed="{_attr(copy)}" '
        f'title="Copy the feed address to paste into Outlook or any calendar app">Copy link</button>'
        f'<a class="feed-link" data-feed-download{download} download '
        f'title="Download a one-time snapshot; it will not receive updates">Download</a>'
        '</div>'
    )


def _calendar_menu(conferences: list[dict[str, Any]], icon: str) -> str:
    rows = "".join(
        f'<li class="feed-row"><div class="feed-name"><strong>{escape(name)}</strong>'
        f'<span>{escape(description)}</span></div>{_feed_actions(path, name)}</li>'
        for path, name, description in FEED_ROWS
    )
    topics = sorted(
        {topic for conference in conferences for topic in all_topics(conference)},
        key=lambda topic: TOPIC_CATALOG["labels"].get(topic, topic).casefold(),
    )
    topic_options = "".join(
        f'<option value="tags/{_attr(stable_slug(topic))}.ics">'
        f'{escape(TOPIC_CATALOG["labels"].get(topic, topic))}</option>'
        for topic in topics
    )
    groups = sorted(series_groups(conferences).items(),
                    key=lambda item: series_display_name(item[1]).casefold())
    series_options = "".join(
        f'<option value="series/{_attr(slug)}.ics" data-series-slug="{_attr(slug)}">'
        f'{escape(series_display_name(group))}</option>'
        for slug, group in groups
    )
    families = TOPIC_CATALOG["families"]
    family_options = "".join(
        f'<option value="families/{_attr(family["id"])}.ics">{escape(family["label"])}</option>'
        for family in families
    )
    pickers = (
        '<li class="feed-row feed-picker"><label class="feed-name" for="feed-family">'
        '<strong>Deadlines in one field</strong><span>Submission deadlines for one topic family</span></label>'
        f'<select id="feed-family" data-feed-select><option value="">Choose a field…</option>{family_options}</select>'
        f'{_feed_actions(None, "Field deadlines feed")}</li>'
        '<li class="feed-row feed-picker"><label class="feed-name" for="feed-topic">'
        '<strong>One topic</strong><span>All events for a subtopic</span></label>'
        f'<select id="feed-topic" data-feed-select><option value="">Choose a topic…</option>{topic_options}</select>'
        f'{_feed_actions(None, "Topic feed")}</li>'
        '<li class="feed-row" data-starred-feeds hidden><div class="feed-name"><strong>Your starred series</strong>'
        '<span>Pick one to subscribe to all its editions</span></div><div class="feed-actions" data-starred-list></div></li>'
        '<li class="feed-row feed-picker"><label class="feed-name" for="feed-series">'
        '<strong>One conference series</strong><span>Every edition, including future ones</span></label>'
        f'<select id="feed-series" data-feed-select><option value="">Choose a series…</option>{series_options}</select>'
        f'{_feed_actions(None, "Series feed")}</li>'
    )
    return (
        f'<details class="calendar-menu" id="calendar-menu" data-site-url="{_attr(SITE_URL)}">'
        f'<summary class="calendar-button">{icon}<span>Subscribe<span class="calendar-word"> to calendar</span></span></summary>'
        '<div class="calendar-panel">'
        '<p class="calendar-panel-intro">Subscribed feeds update automatically when Venue Radar changes. '
        '<a href="changes/">Recent deadline changes</a></p>'
        f'<ul class="feed-list">{rows}{pickers}</ul>'
        '<p class="calendar-panel-note">Outlook: Add calendar &rarr; Subscribe from web, then paste a '
        'copied link. Google can take up to a day to refresh. Single-edition files are in the '
        'Conferences &amp; Map table.</p>'
        '</div></details>'
    )


def _topic_filter() -> str:
    families = []
    short = TOPIC_CATALOG.get("short", {})  # names for the rows of the radar (ADR-083)
    for family in TOPIC_CATALOG["families"]:
        children = ''.join(
            f'<label class="check-option"><input type="checkbox" data-filter-group="topics" '
            f'data-topic-family="{_attr(family["id"])}" value="{_attr(stable_slug(topic))}" data-name="{_attr(topic)}"'
            + (f' data-short="{_attr(short[topic])}"' if topic in short else "") + '>'
            f'<span>{escape(TOPIC_CATALOG["labels"][topic])}</span></label>'
            for topic in family["topics"]
        )
        families.append(
            f'<details class="topic-family"><summary title="Expand or collapse subtopics"><label class="check-option">'
            f'<input type="checkbox" data-family-toggle="{_attr(family["id"])}" '
            f'title="{_attr("Central conference focus: " + family["label"])}">'
            f'<span>{escape(family["label"])}</span></label></summary>'
            f'<div class="check-list">{children}</div></details>'
        )
    return '<fieldset class="topic-filter"><legend>Topics &amp; Subtopics</legend><div class="topic-tree">' + ''.join(families) + '</div></fieldset>'


def _map_files() -> dict[str, str]:
    """Code and styles that only the map needs, by file name in docs/static/.
    The page loads them when the map is first opened (ADR-079). They hold no
    conference data, so a data update does not change them."""
    vendor = {name: (ASSETS_DIR / 'vendor' / name).read_text(encoding='utf-8').strip()
              for name in ('Leaflet-LICENSE', 'Lucide-LICENSE', 'leaflet.js', 'leaflet.css', 'world-land.geojson', 'globe.svg')}
    notice = f"/* Leaflet\n\n{vendor['Leaflet-LICENSE']}\n*/"
    icon_notice = f"/* Globe icon: Lucide\n\n{vendor['Lucide-LICENSE']}\n*/"
    land = json.dumps(_round_coordinates(json.loads(vendor['world-land.geojson'])), separators=(',', ':'))
    return {
        'map.css': f"{notice}\n{vendor['leaflet.css']}\n",
        'map.js': '\n'.join([
            notice, vendor['leaflet.js'],
            f'const VENUE_MAP_LAND = {land};', icon_notice,
            f"const VENUE_MAP_RESET_ICON = {json.dumps(vendor['globe.svg'])};",
            (ASSETS_DIR / 'map.js').read_text(encoding='utf-8')]),
    }


def build_site(
    data_path: Path = DATA_PATH,
    docs_dir: Path = DOCS_DIR,
    rankings_path: Path = ICORE_PATH,
    ccf_path: Path = CCF_PATH,
    acceptance_path: Path = ACCEPTANCE_PATH,
    scopes_path: Path = SCOPES_PATH,
    archival_path: Path = ARCHIVAL_PATH,
    reference: date | None = None,
) -> Path:
    conferences = load_conferences(data_path)
    icore_data = load_icore_rankings(rankings_path)
    ccf_data = load_ccf_rankings(ccf_path)
    acceptance_data = load_acceptance_rates(acceptance_path)
    scopes = load_scopes(scopes_path)
    errors = validate_conferences(conferences, load_controlled_topics())
    cities = load_mapping(CITIES_PATH)
    errors.extend(validate_catalog_metadata(load_controlled_topics() or set(), TOPIC_CATALOG, cities))
    errors.extend(validate_conference_families(conferences, CONFERENCE_FAMILIES, TOPIC_CATALOG,
                                              allow_extra=data_path != DATA_PATH))
    errors.extend(validate_icore_rankings(conferences, icore_data))
    errors.extend(validate_ccf_rankings(conferences, ccf_data))
    errors.extend(validate_acceptance_rates(conferences, acceptance_data))
    errors.extend(validate_scopes(conferences, scopes, load_controlled_topics() or set()))
    archival = load_archival_options(archival_path)
    errors.extend(validate_archival_options(conferences, archival))
    paper_facts = load_paper_facts()
    if data_path == DATA_PATH:
        errors.extend(validate_paper_facts(conferences, paper_facts))
    if errors:
        raise ValueError("conference data is invalid; run scripts/validate.py")
    conferences = with_paper_facts(with_archival(with_scopes(conferences, scopes), archival), paper_facts)
    # Finished editions live on their series page (ADR-070); old links to them
    # (#icml-2026) are sent there by core.js.
    listed = listed_editions(conferences, reference or feed_reference_date())
    on_page = {item["id"] for item in listed}
    moved = {item["id"]: series_slug(item["series"]) for item in conferences if item["id"] not in on_page}

    docs_dir.mkdir(parents=True, exist_ok=True)
    output = docs_dir / "index.html"
    last_updated = _dataset_last_updated(conferences)
    icore = icore_data["rankings"]
    ccf = ccf_data["rankings"]
    ccf_page = ccf_data["page_url"]
    rates = acceptance_data["rates"]
    # The Ping tile is inlined so its colours follow the page tokens (ADR-057).
    logo = (ASSETS_DIR / 'venue-radar.svg').read_text(encoding='utf-8')
    logo = logo[logo.index('<svg'):].replace('<svg ', '<svg class="brand-mark" aria-hidden="true" focusable="false" ', 1).replace(' role="img" aria-label="Venue Radar"', '', 1)
    logo = re.sub(r'\s*<!--.*?-->', '', logo, flags=re.S).strip()
    favicon = 'data:image/svg+xml;base64,' + base64.b64encode((ASSETS_DIR / 'favicon.svg').read_bytes()).decode('ascii')
    share_url = "https://x.com/intent/tweet?" + urlencode({"text": SHARE_TEXT, "url": SITE_URL})
    fonts = {name: base64.b64encode((ASSETS_DIR / 'vendor' / f'{name}.woff2').read_bytes()).decode('ascii')
             for name in ('sora-latin-600', 'inter-latin-wght', 'geist-mono-latin-400', 'geist-mono-latin-600')}
    # Base layout/component styles, then site.css brand and responsive overrides.
    base_css = (ASSETS_DIR / 'base.css').read_text(encoding='utf-8')
    custom_css = (ASSETS_DIR / 'site.css').read_text(encoding='utf-8')
    custom_js = (ASSETS_DIR / 'site.js').read_text(encoding='utf-8')
    # Core client logic lives in assets/ (pure helpers first) instead of this template.
    logic_js = (ASSETS_DIR / 'logic.js').read_text(encoding='utf-8')
    plot_js = (ASSETS_DIR / 'plot.js').read_text(encoding='utf-8')
    radar_js = (ASSETS_DIR / 'radar.js').read_text(encoding='utf-8')
    matches_js = (ASSETS_DIR / 'matches.js').read_text(encoding='utf-8')
    question_js = (ASSETS_DIR / 'question.js').read_text(encoding='utf-8')
    core_js = (ASSETS_DIR / 'core.js').read_text(encoding='utf-8')
    visits_js = (ASSETS_DIR / 'visits.js').read_text(encoding='utf-8')
    venue_config = json.dumps({'submissionTypes': sorted(SUBMISSION_TYPES),
                               'paperTypes': sorted(PAPER_TYPES),
                               'decisionTypes': sorted(DECISION_TYPES),
                               'movedEditions': moved}, separators=(',', ':')).replace('</', '<\\/')
    map_data = json.dumps(map_events(listed, cities), separators=(',', ':')).replace('</', '<\\/')
    (docs_dir / 'static').mkdir(exist_ok=True)
    map_links = {}
    for name, text in _map_files().items():
        (docs_dir / 'static' / name).write_text(text, encoding='utf-8')
        # Browsers may cache the files, so their address changes with them.
        map_links[name] = f"static/{name}?v={hashlib.sha256(text.encode()).hexdigest()[:8]}"
    calendar_icon = (ASSETS_DIR / 'vendor' / 'calendar-plus.svg').read_text(encoding='utf-8')
    calendar_menu = _calendar_menu(conferences, calendar_icon)
    successors = _successors(conferences)
    # Community button icons (ADR-066): Lucide plus, message-square and at-sign paths (ISC).
    community_icons = {name: f'<svg class="community-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">{body}</svg>' for name, body in {
        'plus': '<path d="M12 5v14M5 12h14"/>',
        'message': '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        'at': '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
    }.items()}
    share_icon = (ASSETS_DIR / 'vendor' / 'share-2.svg').read_text(encoding='utf-8')
    github_icon = (ASSETS_DIR / 'vendor' / 'mark-github.svg').read_text(encoding='utf-8')
    vendor_notices = '\n\n'.join(
        (ASSETS_DIR / 'vendor' / name).read_text(encoding='utf-8')
        for name in ['Lucide-LICENSE', 'Octicons-LICENSE', 'Sora-OFL.txt', 'Inter-OFL.txt', 'GeistMono-OFL.txt']
    ).replace('--', '- -')
    vendor_notices = '\n'.join(line.rstrip() for line in vendor_notices.splitlines())

    html = f"""<!doctype html>
<!-- Embedded third-party license notices:
{vendor_notices}
-->
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>document.documentElement.dataset.theme = 'light'; try {{ if (localStorage.getItem('venue-radar:theme') === 'dark') document.documentElement.dataset.theme = 'dark'; }} catch (error) {{}}</script>
  <title>{escape(PAGE_TITLE)}</title>
  <meta name="description" content="{_attr(PAGE_DESCRIPTION)}">
  <link rel="canonical" href="{_attr(SITE_URL)}">
  <meta name="google-site-verification" content="{_attr(GOOGLE_SITE_VERIFICATION)}">
  <meta name="theme-color" content="#f7fbfb">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Venue Radar">
  <meta property="og:title" content="{_attr(PAGE_TITLE)}">
  <meta property="og:description" content="{_attr(PAGE_DESCRIPTION)}">
  <meta property="og:url" content="{_attr(SITE_URL)}">
  <meta property="og:image" content="{_attr(SOCIAL_CARD_URL)}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Venue Radar logo with the line: conference deadlines for machine learning, AI, neuroscience, healthcare, complex systems and control.">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="{_attr(PAGE_TITLE)}">
  <meta name="twitter:description" content="{_attr(PAGE_DESCRIPTION)}">
  <meta name="twitter:image" content="{_attr(SOCIAL_CARD_URL)}">
  <link rel="icon" type="image/svg+xml" sizes="any" href="{favicon}">
  <style>
{base_css}
    @font-face {{ font-family: Sora; font-style: normal; font-weight: 600; font-display: swap;
      src: url(data:font/woff2;base64,{fonts['sora-latin-600']}) format('woff2'); }}
    @font-face {{ font-family: Inter; font-style: normal; font-weight: 100 900; font-display: swap;
      src: url(data:font/woff2;base64,{fonts['inter-latin-wght']}) format('woff2'); }}
    @font-face {{ font-family: "Geist Mono"; font-style: normal; font-weight: 400; font-display: swap;
      src: url(data:font/woff2;base64,{fonts['geist-mono-latin-400']}) format('woff2'); }}
    @font-face {{ font-family: "Geist Mono"; font-style: normal; font-weight: 600; font-display: swap;
      src: url(data:font/woff2;base64,{fonts['geist-mono-latin-600']}) format('woff2'); }}
    {custom_css}
  </style>
  <noscript><style>
    /* Without JavaScript, show every table, date and milestone (no live status). */
    #panel-conferences[hidden] {{ display: block !important; }}
    .status-guide-live {{ display: none !important; }}
    .table-tabs, .ask, .horizon, .toolbar-actions, .filter-section, .map-section,
    .deadline-toggle, .calendar-menu > .calendar-panel .feed-picker, [data-copy-feed] {{ display: none !important; }}
    #panel-deadlines th:nth-child(-n+4):not(:nth-child(2)),
    #panel-deadlines td.row-toggle-cell, #panel-deadlines td.deadline-combined-cell, #panel-deadlines td[data-label="Time left"] {{ display: none !important; }}
    /* ADR-068: the opened panel (schedule and sources) shows under every row. */
    #panel-deadlines .row-detail {{ display: block !important; }}
    @media (min-width: 761px) {{
      #panel-deadlines tr {{ grid-template-columns: minmax(0, 14fr) minmax(0, 8fr) minmax(0, 9fr) minmax(0, 18fr) minmax(0, 5fr) !important; }}
      #panel-deadlines th:nth-child(2), #panel-deadlines td[data-label="Conference"] {{ padding-left: 14px !important; }}
      /* ADR-080: a script names the other topics in the opened row, so all stand here. */
      #panel-deadlines .topic-tags[data-more]::after {{ content: none !important; }}
      #panel-deadlines .topic-tags .tag {{ position: static !important; width: auto !important; height: auto !important; max-width: 100% !important; clip: auto !important; }}
      #panel-deadlines .topic-tags .tag:nth-child(n+2):not(:last-child)::after {{ content: "\\00a0\\00b7" !important; }}
    }}
    .noscript-note {{ display: block !important; }}
    /* ADR-058: no rail without scripts, so the tables use the full width. */
    .app-body > .tab-shell {{ grid-column: 1 / -1 !important; }}
    /* ADR-059: controls that need scripts are hidden. */
    .view-switch, .theme-button, .rail-toggle, .radar {{ display: none !important; }}
  </style></noscript>
</head>
<body>
  {_icon_sprite()}
  <a class="skip-link" href="#tables">Skip to conference tables</a>
  <main>
    <header>
      <div class="brand-copy">
        <div class="brand-line">{logo}<h1>Venue Radar</h1></div>
        <p class="subhead"><b>Find where to submit next</b> <span>Conference deadlines for machine learning and AI, neuroscience, healthcare, complex systems, and control.</span></p>
      </div>
      <div class="table-tabs" role="tablist" aria-label="Table view">
        <button class="tab-button" id="tab-deadlines" type="button" role="tab" aria-selected="true" aria-controls="panel-deadlines" data-tab-target="deadlines">Upcoming Deadlines</button>
        <button class="tab-button" id="tab-conferences" type="button" role="tab" aria-selected="false" aria-controls="panel-conferences" data-tab-target="conferences" tabindex="-1">Conferences &amp; Map</button>
      </div>
      <div class="header-actions">
        <button class="header-button theme-button" id="theme-toggle" type="button" data-theme-choice="light" aria-label="Colour theme: light. Switch to dark" title="Colour theme: light"><svg class="theme-icon theme-icon-light" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg><svg class="theme-icon theme-icon-dark" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg><span class="header-label">Theme</span></button>
        <a class="header-button share-button" href="{_attr(share_url)}" target="_blank" rel="noopener noreferrer" title="Prepare a post about Venue Radar on X">{share_icon}<span class="header-label">Share on X</span></a>
        <a class="header-button star-button" href="https://github.com/gon-uri/venue-radar" target="_blank" rel="noopener noreferrer" title="Open Venue Radar on GitHub to star the repository">{github_icon}<span class="header-label">Star the repo</span></a>
        <div class="calendar-action">
          {calendar_menu}
        </div>
      </div>
    </header>

    <div class="app-body">
    <section class="controls filter-section" aria-label="Filters and search">
    <button class="rail-toggle" id="rail-toggle" type="button" aria-expanded="true" title="Hide filters"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18M6 12h12M10 19h4"/></svg><span class="rail-toggle-label">Hide filters</span><span class="rail-count" id="rail-count" hidden></span></button>
    <h2 class="visually-hidden">Filters and search</h2>
    {_quick_bar()}
    <details class="filter-details" id="filter-details">
      <summary><span class="filter-disclosure-icon" aria-hidden="true"></span><span>More filters</span><span class="filter-count" id="filter-count" hidden></span><span class="more-hint">Size · ICORE · CCF · acceptance rate · subtopics</span></summary>
      <div class="filter-content">
        <div class="sheet-head"><span class="sheet-title">More filters</span><button class="sheet-close" type="button" data-sheet-close aria-label="Close filters"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
        <div class="filter-grid">
          {_topic_filter()}
          {_checkbox_group("Size", "size", ["S", "M", "L", "XL", "XXL"])}
          {_checkbox_group("ICORE Rank", "icore", ["A*", "A", "B", "C", "Unranked"], slug_values=False, link_href="https://portal.core.edu.au/conf-ranks/")}
          {_checkbox_group("CCF Rank", "ccf", ["A", "B", "C", "Unranked"], slug_values=False, link_href=ccf_page)}
          {_checkbox_group("Acceptance rate", "acceptance", ["Very low", "Low", "Moderate", "High", "Very high", "Unknown"])}
        </div>
        {_archival_filter()}
        <div class="filter-actions">
          <label class="topic-mode"><span>Match</span><select id="topic-match" aria-label="Topic family matching"><option value="any">Any selected family</option><option value="all">All selected families</option></select></label>
        </div>
        <div class="sheet-foot"><button class="sheet-clear" type="button" data-sheet-clear disabled>Clear filters</button><button class="sheet-apply" type="button" data-sheet-close>Show results</button></div>
      </div>
    </details>
    <button class="clear-filters" id="clear-filters" type="button" disabled>Clear filters</button>
    </section>

    <section class="tab-shell" id="tables" tabindex="-1" aria-label="Conference calendar tables">
      <p class="noscript-note">Live submission status, countdowns and filters need JavaScript. Every conference, date and milestone is still listed below.</p>
      <div class="tab-toolbar">
        <div class="ask" id="question" role="group" aria-label="What you want to submit, and when it is ready">
          <span data-article>I have a</span>
          <span class="ask-menu"><span aria-hidden="true">submission</span><select id="ask-kind" aria-label="Kind of work" autocomplete="off"><option value="any">submission</option><option value="full">full paper</option><option value="abstract">abstract or poster</option></select></span>
          <span>ready</span>
          <span class="ask-menu"><span aria-hidden="true">now</span><select id="ask-day" aria-label="Ready when" autocomplete="off"></select></span>
          <input id="ask-date" type="date" aria-label="Day it is ready" autocomplete="off" hidden>
        </div>
        <div class="horizon" role="group" aria-label="Next submission step due within">
          <span class="horizon-label" aria-hidden="true">due within</span>
          <button type="button" data-within="30" aria-pressed="false">30 days</button>
          <button type="button" data-within="90" aria-pressed="false">90 days</button>
          <button type="button" data-within="180" aria-pressed="false">6 months</button>
          <button type="button" data-within="0" aria-pressed="true">Any</button>
        </div>
        <label class="starred-toggle" hidden><input id="starred-only" type="checkbox">{_icon('star')}<span>Starred<span class="visually-hidden"> only</span> <span data-starred-count></span></span></label>
        <div class="view-switch" role="group" aria-label="Deadline layout"><button type="button" data-view="table" aria-pressed="true">Table</button><button type="button" data-view="agenda" aria-pressed="false">Agenda</button></div>
        <button class="link-button share-starred" id="share-starred" type="button" hidden title="Copy a link that shows your starred series to anyone">Share starred</button>
        <div class="toolbar-actions">
          <span class="counts"><span id="result-count" aria-live="polite"></span><span id="map-count" hidden></span></span>
          <button class="link-button" id="show-hidden" type="button" title="Conferences whose submission routes have closed, or whose deadline is not announced yet" hidden></button>
        </div>
      </div>

      <div class="focus-banner" id="focus-banner" role="group" aria-labelledby="focus-text" tabindex="-1" hidden>
        <p id="focus-text" data-focus-text></p>
        <div class="focus-actions"><button class="link-button" type="button" data-focus-star hidden>Star these series</button><button class="link-button" type="button" data-focus-field hidden>Every field</button><button class="link-button" type="button" data-focus-clear>Show all venues</button></div>
      </div>
      {_radar()}
      <p class="field-note" id="field-note" role="status" hidden></p>

      <div class="tab-panel" id="panel-deadlines" role="tabpanel" aria-labelledby="tab-deadlines" data-tab-panel="deadlines">
        <div class="empty-state" id="deadlines-empty" hidden></div>
        <div class="table-wrap">
          <table>
            <caption class="visually-hidden">Upcoming submission deadlines, ordered by the next required action</caption>
            {_colgroup(["3%", "22%", "11%", "24%", "9%", "9%", "17%", "5%"])}
            <thead>
              <tr>
                <th scope="col" class="toggle-col"><span class="visually-hidden">Details</span></th>
                <th scope="col">Conference</th>
                <th scope="col">Time left</th>
                <th scope="col">Next milestone</th>
                <th scope="col">ICORE / CCF</th>
                <th scope="col">Accept. rate</th>
                <th scope="col">Topics</th>
                <th scope="col">Size</th>
              </tr>
            </thead>
            <tbody id="deadlines-body">
              {_deadline_group_rows(in_list_order(listed, reference or feed_reference_date()), icore, ccf, ccf_page, rates, successors, _previous_dates(conferences))}
            </tbody>
          </table>
        </div>
        <details class="status-guide">
          <summary>What do the marks and tags mean?</summary>
          <dl>
            <div class="status-guide-live"><dt><span class="time-left" data-mark="sure" data-range="far"><b>9</b><small> days</small></span></dt><dd>The organizers published this date.</dd></div>
            <div class="status-guide-live"><dt><span class="time-left" data-mark="estimate" data-range="far"><b>~4</b><small> months</small></span></dt><dd>Not confirmed by the organizers yet; usually our estimate from earlier editions. The row names the day we expect and the weeks it may fall in; about 8 of 10 official dates fell in such a window.</dd></div>
            <div class="status-guide-live"><dt><span class="time-left" data-mark="sure" data-range="far" data-urgency="soon"><b>3</b><small> d 20 h</small></span></dt><dd>Due within seven days. In the last two days the time stands in an amber box.</dd></div>
            <div class="status-guide-live"><dt><span class="time-left" data-mark="estimate" data-range="far"><b>any</b><small> day</small></span></dt><dd>Our estimated date is less than a week away, or passed in the last two weeks.</dd></div>
            <div class="status-guide-live"><dt><span class="status-tag" data-kind="open">Open now</span></dt><dd>The submission site is confirmed open.</dd></div>
            <div class="status-guide-live"><dt><span class="status-tag" data-kind="scheduled">Opens Jan 5</span></dt><dd>The organizers announced when submissions open.</dd></div>
            <div class="status-guide-live"><dt><span class="papers-note">Main papers closed</span></dt><dd>Only other tracks still take new work. The rank and the acceptance rate describe main papers.</dd></div>
            <div class="status-guide-live"><dt><span class="papers-note">Registered papers only</span></dt><dd>A required first step has closed. Papers registered by then can still be submitted.</dd></div>
            <div class="status-guide-live"><dt><span class="spare">register first</span></dt><dd>You chose the day your paper is ready. A required first step is due before that day, the paper itself after it.</dd></div>
            <div class="status-guide-live"><dt><span class="spare is-close">may close first</span></dt><dd>You chose the day your paper is ready. The weeks we expect for this deadline begin before it.</dd></div>
            <div class="status-guide-live"><dt><span class="status-tag" data-kind="unknown">Deadline unannounced</span></dt><dd>The meeting is known but no call is published yet.</dd></div>
            <div><dt><span class="archival-tag archival-tag-no">Non-archival</span></dt><dd>Accepted work is not published in proceedings.</dd></div>
            <div class="status-guide-live"><dt><span class="moved-note">was Dec 30</span></dt><dd>The organizers changed a date they had published.</dd></div>
            <div class="status-guide-live"><dt>no hour given</dt><dd>Official day; the cutoff hour is not announced, so the time left counts whole days, and about how many hours on the last day.</dd></div>
            <div><dt>*</dt><dd>Official sources disagree on the cutoff; the earliest stated time is shown, with the note in the opened row.</dd></div>
            <div><dt class="shapes"><i></i><i></i><i></i></dt><dd>In an opened row and on the radar: a step of yours, the decision, the meeting. An outline is our estimate.</dd></div>
            <div class="status-guide-live status-guide-radar"><dt>Radar</dt><dd>Today is the edge of the dark field; the further right a mark stands, the later the call closes. Press a field to filter the list, or a mark to open its row. Small grey marks are venues that your filters or your day leave out.</dd></div>
          </dl>
        </details>
      </div>

      <div class="tab-panel" id="panel-conferences" role="tabpanel" aria-labelledby="tab-conferences" data-tab-panel="conferences" hidden>
        <section class="map-section" aria-label="Confirmed upcoming conference locations" data-map-script="{_attr(map_links['map.js'])}" data-map-style="{_attr(map_links['map.css'])}">
          <div class="map-layout">
            <div id="conference-map" aria-label="World map of confirmed upcoming conferences"></div>
            <div class="city-index" id="city-index">
              <button class="city-index-toggle" id="city-index-toggle" type="button" aria-expanded="false" aria-controls="city-index-body"><span id="city-index-label">Host cities</span>{_icon("chevron-down")}</button>
              <div class="city-index-body" id="city-index-body">
                <label class="visually-hidden" for="city-filter">Filter host cities</label>
                <input id="city-filter" class="city-filter" type="search" autocomplete="off" placeholder="Filter cities">
                <div id="map-cities" class="map-cities" aria-label="Conference cities"></div>
                <p class="city-index-empty" id="city-index-empty" hidden>No host city matches.</p>
              </div>
            </div>
          </div>
          <p id="map-empty" class="map-empty" hidden>No confirmed upcoming locations match these filters.</p>
        </section>
        <div class="empty-state" id="conferences-empty" hidden></div>
        <div class="table-wrap">
          <table>
            <caption class="visually-hidden">Upcoming conferences by meeting date</caption>
            {_colgroup(["15%", "15%", "16%", "22%", "10%", "10%", "5%", "7%"])}
            <thead>
              <tr>
                <th scope="col">Conference</th>
                <th scope="col">Dates</th>
                <th scope="col">Location</th>
                <th scope="col">Topics</th>
                <th scope="col">Accept. rate</th>
                <th scope="col">ICORE / CCF</th>
                <th scope="col">Size</th>
                <th scope="col">Calendar</th>
              </tr>
            </thead>
            <tbody id="upcoming-conferences-body">
              {_conference_rows(listed, icore, ccf, ccf_page, rates)}
            </tbody>
          </table>
        </div>
        <details id="past-conferences-section" hidden>
          <summary>Ongoing and past conferences</summary>
          <p class="past-note">Older editions are on each conference's own page.</p>
          <div class="table-wrap">
            <table>
              <caption class="visually-hidden">Ongoing and past conferences</caption>
              {_colgroup(["15%", "15%", "16%", "22%", "10%", "10%", "5%", "7%"])}
              <thead><tr><th scope="col">Conference</th><th scope="col">Dates</th><th scope="col">Location</th><th scope="col">Topics</th><th scope="col">Accept. rate</th><th scope="col">ICORE / CCF</th><th scope="col">Size</th><th scope="col">Calendar</th></tr></thead>
              <tbody id="past-conferences-body"></tbody>
            </table>
          </div>
        </details>
      </div>
    </section>
    </div>

    <section class="community" id="community" aria-labelledby="community-title">
      <h2 id="community-title">Community</h2>
      <p>Missing a conference, or spotted a correction? Leave a comment or send a conference request.</p>
      <div class="community-links">
        <a class="community-button is-primary" href="https://github.com/gon-uri/venue-radar/issues/new?template=conference-request.yml">{community_icons['plus']}Request a conference</a>
        <a class="community-button" href="https://github.com/gon-uri/venue-radar/discussions">{community_icons['message']}GitHub discussions</a>
        <a class="community-button" href="https://github.com/gon-uri/venue-radar">{_icon('star')}Find Venue Radar useful? Star the repository</a>
        <a class="community-button" href="https://x.com/gonzauri">{community_icons['at']}Follow @gonzauri on X</a>
      </div>
      <div class="giscus"></div>
      <noscript><a href="https://github.com/gon-uri/venue-radar/discussions">Join the discussion on GitHub</a></noscript>
    </section>
    <footer>
      <strong>Database last updated {escape(last_updated)}.</strong>
      The calendar is reviewed regularly as organizers publish new schedules. An estimated submission status or date means the information is uncertain. Some estimated dates use prior-edition timing as a proxy until organizers publish the next schedule.
      <div>ICORE 2026 and CCF 2026 ranks are separate assessments of main-track full papers; a dash means no direct rank is shown. Historical acceptance rates refer to the linked year and track, not the next edition's expected outcome. Unknown means no defensible rate is available.</div>
      <div>Size is a qualitative scale, not a verified attendance count. "No hour given" means that the organizers published the day but not the hour. Always check the organizer's call before submitting.</div>
      <div class="author">Created and maintained by <strong>Gonzalo Uribarri</strong>.</div>
      <div class="author-links"><a href="https://www.su.se/profiles/g/gour8957">University profile</a><a href="https://scholar.google.com/citations?user=q5sweuIAAAAJ&amp;hl=en">Google Scholar</a><a href="https://github.com/gon-uri">GitHub</a><a href="changes/">Recent deadline changes</a><a href="conferences.json">Download the data (JSON)</a><a href="https://github.com/gon-uri/venue-radar/blob/main/LICENSE">Code: MIT</a><a href="https://github.com/gon-uri/venue-radar/blob/main/CONTENT-LICENSE.md">Original content: CC BY 4.0</a></div>
    </footer>
  </main>
  <script>const venueMapEvents = {map_data};
  {custom_js}</script>
  <script type="application/json" id="venue-config">{venue_config}</script>
  <script>{visits_js}</script>
  <script>{logic_js}
{plot_js}
{radar_js}
{matches_js}
{question_js}
{core_js}</script>
</body>
</html>
"""
    output.write_text(html, encoding="utf-8")
    return output


def main() -> int:
    output = build_site()
    print(output.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
