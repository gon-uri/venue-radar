from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable

import yaml
from catalog_metadata import CONFERENCE_FAMILIES_PATH, FAMILIES_PATH, load_mapping
from archival_options import ARCHIVAL_PATH, feed_label, load_archival_options, validate_archival_options, with_archival
from conference_scopes import SCOPES_PATH, all_topics, load_scopes, validate_scopes, with_scopes

from validate import (
    DATA_DIR,
    DATA_PATH,
    SUBMISSION_TYPES,
    load_conferences,
    load_controlled_topics,
    parse_date,
    parse_datetime,
    stable_slug,
    validate_conferences,
)


ROOT = Path(__file__).resolve().parents[1]
DOCS_DIR = ROOT / "docs"
TAGS_DIR = DOCS_DIR / "tags"
# Preserve published event identities independently of repository renames.
UID_DOMAIN = "scientific-conference-calendar"
# Public site address used in subscribe links and feed descriptions.
SITE_URL = "https://gon-uri.github.io/venue-radar/"
REPOSITORY_URL = "https://github.com/gon-uri/venue-radar"
# Credit line of the calendar feeds, change feed, series pages and data file (ADR-077).
CONTENT_LICENSE_URL = f"{REPOSITORY_URL}/blob/main/CONTENT-LICENSE.md"
CREDIT = "Venue Radar by Gonzalo Uribarri and contributors"
REUSE_NOTE = f"Free to reuse with credit to {CREDIT} (CC BY 4.0): {CONTENT_LICENSE_URL}"
DTSTAMP = "19700101T000000Z"
METADATA_PATH = DATA_DIR / "metadata.yml"


def feed_reference_date(path: Path = METADATA_PATH) -> date:
    """The dataset-review date that decides which editions are past (ADR-053).

    Using the reviewed `last_updated` date, not the build day, keeps builds
    deterministic: the combined feeds change only when the data is reviewed.
    """
    metadata = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
    return parse_date(metadata["last_updated"])


def edition_last_day(conference: dict[str, Any]) -> date:
    """The later of the meeting's last day and every recorded milestone's day."""
    days = [parse_date(conference.get("conference_end") or conference["conference_start"])]
    days.extend(parse_date(str(deadline["datetime"])[:10]) for deadline in conference.get("deadlines", []))
    return max(days)


def is_past_edition(conference: dict[str, Any], reference: date) -> bool:
    """True once the meeting and every milestone ended before the reference date."""
    return edition_last_day(conference) < reference


def _escape_text(value: Any) -> str:
    text = str(value)
    return (
        text.replace("\\", "\\\\")
        .replace("\n", "\\n")
        .replace(";", "\\;")
        .replace(",", "\\,")
    )


def _fold_line(line: str) -> list[str]:
    lines: list[str] = []
    current = ""
    for char in line:
        candidate = current + char
        limit = 75 if not lines else 74
        if len(candidate.encode("utf-8")) > limit:
            lines.append(current)
            current = " " + char
        else:
            current = candidate
    lines.append(current)
    return lines


def _property(name: str, value: Any) -> list[str]:
    return _fold_line(f"{name}:{_escape_text(value)}")


def _format_datetime(value: datetime) -> str:
    if value.tzinfo is not None and value.utcoffset() is not None:
        value = value.astimezone(timezone.utc)
        return value.strftime("%Y%m%dT%H%M%SZ")
    return value.strftime("%Y%m%dT%H%M%S")


def _offset_minutes(value: Any) -> int:
    parsed = parse_datetime(value)
    if parsed.tzinfo is None or parsed.utcoffset() is None:
        return 0
    return int(parsed.utcoffset().total_seconds() // 60)


def _clock_label(value: Any) -> str:
    """Cutoff in the stored offset: '23:59 AoE', '20:00 UTC' or '17:00 UTC-4'.

    Zone abbreviations are never guessed; only the recorded offset is shown.
    """
    parsed = parse_datetime(value)
    minutes = _offset_minutes(value)
    if minutes == -12 * 60:
        zone = "AoE"
    elif minutes == 0:
        zone = "UTC"
    else:
        hours, rest = divmod(abs(minutes), 60)
        zone = f"UTC{'+' if minutes > 0 else '-'}{hours}" + (f":{rest:02d}" if rest else "")
    return f"{parsed.hour:02d}:{parsed.minute:02d} {zone}"


def _deadline_sort_datetime(deadline: dict[str, Any]) -> datetime:
    value = parse_datetime(deadline["datetime"])
    if value.tzinfo is not None and value.utcoffset() is not None:
        return value.astimezone(timezone.utc)
    return value.replace(tzinfo=timezone.utc)


def _conference_sort_datetime(conference: dict[str, Any]) -> datetime:
    return datetime.combine(
        parse_date(conference["conference_start"]), time.min, tzinfo=timezone.utc
    )


# Lean events (ADR-044): Google Calendar is reported to reject URL feeds above
# about 1 MB, so every feed must stay below this guard with room to grow.
FEED_SIZE_LIMIT = 1_000_000
# Same rule as the site's "(est.)" markers for meeting dates.
ESTIMATED_MEETING = frozenset({"estimated", "not_yet_announced", "stale"})


def _older_year_link(url: str, year: int) -> bool:
    """True when a URL names only earlier years than the edition (a prior-edition page)."""
    years = [int(value) for value in re.findall(r"(?<!\d)(20\d{2})(?!\d)", url)]
    return bool(years) and max(years) < year


def _deadline_estimated(conference: dict[str, Any], deadline: dict[str, Any]) -> bool:
    return deadline.get("confidence", conference["confidence"]) != "confirmed"


def _summary(conference: dict[str, Any], label: str, estimated: bool) -> str:
    """'<short title> (est.) · <label>': the estimate marker stays visible even
    when a calendar app truncates the title, and is never repeated."""
    if estimated:
        label = re.sub(r"^Estimated\s+", "", label)
        label = label[:1].upper() + label[1:]
    return f"{conference['short_title']}{' (est.)' if estimated else ''} · {label}"


def _categories(conference: dict[str, Any]) -> list[str]:
    topics = conference.get("topics", [])
    if not topics:
        return []
    # Commas separate CATEGORIES values, so escape each topic on its own.
    return _fold_line("CATEGORIES:" + ",".join(_escape_text(topic) for topic in topics))


def _conference_source_url(conference: dict[str, Any]) -> str:
    source_urls = conference.get("source_urls") or []
    if source_urls:
        return source_urls[0]
    return conference.get("cfp_url") or conference["website"]


def _deadline_source_url(
    conference: dict[str, Any], deadline: dict[str, Any]
) -> str:
    return deadline.get("source_url") or _conference_source_url(conference)


def _description(
    conference: dict[str, Any], source_url: str, estimated: bool,
    *, meeting: bool = False, details: Iterable[str] = (), notes: bool = True,
) -> str:
    """Event-specific facts first, then the submission format, the source and
    a link to the edition row. The edition's Notes appear once, on its meeting
    event (ADR-045): repeating them on every milestone pushed the aggregate
    feed past the ~1 MB URL-feed limit. Topics travel in CATEGORIES; scope
    profiles stay in YAML, where they drive search and topic matching."""
    lines = [conference["title"]]
    if meeting:
        marker = " (est.)" if conference["confidence"] in ESTIMATED_MEETING else ""
        lines.append(
            f"Meeting: {conference['conference_start']} to {conference['conference_end']}{marker}"
            f", {conference.get('location') or 'location to be announced'}"
        )
    lines.append(
        f"Status: estimated, checked {conference['last_checked']}. Check the organizer's call before relying on it."
        if estimated else f"Status: confirmed, checked {conference['last_checked']}"
    )
    lines.extend(details)
    if meeting and conference.get("submission_type"):
        archival = feed_label(conference.get("_archival"))
        suffix = f"; Archival option: {archival}" if archival else ""
        lines.append(f"Format: {conference['submission_type']}{suffix}")
    # Same rule as the site's "Previous call" links (ADR-040).
    source_label = "Previous edition's page" if _older_year_link(source_url, conference["year"]) else "Official source"
    lines.extend([f"{source_label}: {source_url}", f"Venue Radar: {SITE_URL}#{conference['id']}"])
    if notes and conference.get("notes"):
        lines.append(f"Notes: {conference['notes']}")
    return "\n".join(lines)


def _deadline_event(conference: dict[str, Any], deadline: dict[str, Any]) -> list[str]:
    """A timed event is the last hour before the cutoff, so it ends at the
    deadline and default reminders come early (ADR-076). Its text names the
    cutoff, because month views show only the start time."""
    cutoff = parse_datetime(deadline["datetime"])
    deadline_key = stable_slug(deadline["type"])
    estimated = _deadline_estimated(conference, deadline)
    source_url = _deadline_source_url(conference, deadline)
    date_only = deadline.get("time_precision") == "date"
    timing = (
        [f"DTSTART;VALUE=DATE:{cutoff.strftime('%Y%m%d')}",
         f"DTEND;VALUE=DATE:{(cutoff + timedelta(days=1)).strftime('%Y%m%d')}"]
        if date_only else
        [f"DTSTART:{_format_datetime(cutoff - timedelta(hours=1))}", f"DTEND:{_format_datetime(cutoff)}"]
    )
    details = []
    if not date_only:
        name = "Expected by" if "notification" in deadline["type"] else "Deadline"
        details.append(
            f"{name}: {cutoff.strftime('%B')} {cutoff.day}, {cutoff.year} "
            f"{_clock_label(deadline['datetime'])}, when this event ends"
        )
    if date_only:
        # The all-day event already shows that no hour is stored.
        details.append(
            "Estimated day only; no cutoff hour stored. Check the organizer's call for the real date and time."
            if estimated else
            "Cutoff time unannounced: official deadline day only. Verify the organizer's submission portal."
        )
    if deadline.get("cutoff_note"):
        details.append(f"Cutoff note: {deadline['cutoff_note']}")
    description = _description(conference, source_url, estimated, meeting=True, details=details, notes=False)

    return [
        "BEGIN:VEVENT",
        *_property(
            "UID", f"{conference['id']}-deadline-{deadline_key}@{UID_DOMAIN}"
        ),
        f"DTSTAMP:{DTSTAMP}",
        *timing,
        *_property("SUMMARY", _summary(conference, deadline["label"], estimated)),
        *_property("DESCRIPTION", description),
        *_categories(conference),
        *_property("URL", source_url),
        "END:VEVENT",
    ]


def _conference_event(conference: dict[str, Any]) -> list[str]:
    start = parse_date(conference["conference_start"])
    end = parse_date(conference["conference_end"]) + timedelta(days=1)
    estimated = conference["confidence"] in ESTIMATED_MEETING
    source_url = _conference_source_url(conference)

    lines = [
        "BEGIN:VEVENT",
        *_property("UID", f"{conference['id']}-conference@{UID_DOMAIN}"),
        f"DTSTAMP:{DTSTAMP}",
        f"DTSTART;VALUE=DATE:{start.strftime('%Y%m%d')}",
        f"DTEND;VALUE=DATE:{end.strftime('%Y%m%d')}",
        *_property("SUMMARY", _summary(conference, "Conference", estimated)),
        *_property("DESCRIPTION", _description(conference, source_url, estimated)),
        *_categories(conference),
        *_property("URL", source_url),
    ]
    if conference.get("location"):
        lines.extend(_property("LOCATION", conference["location"]))
    lines.append("END:VEVENT")
    return lines


FEED_DESCRIPTION = (
    f"Venue Radar ({SITE_URL}): reviewed scientific "
    "conference dates and deadlines. Estimated items are marked; always check the "
    f"organizer's call before submitting. {REUSE_NOTE}"
)


def _calendar(name: str, events: Iterable[list[str]]) -> str:
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Venue Radar//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        *_property("X-WR-CALNAME", name),
        *_property("X-WR-CALDESC", FEED_DESCRIPTION),
        # Hint subscribed clients to refresh daily (RFC 7986 and legacy form).
        "REFRESH-INTERVAL;VALUE=DURATION:P1D",
        "X-PUBLISHED-TTL:P1D",
    ]
    for event in events:
        lines.extend(event)
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"


def _deadline_items(
    conferences: list[dict[str, Any]]
) -> list[tuple[dict[str, Any], dict[str, Any]]]:
    return sorted(
        (
            (conference, deadline)
            for conference in conferences
            for deadline in conference.get("deadlines", [])
        ),
        key=lambda item: (
            _deadline_sort_datetime(item[1]),
            item[0]["id"],
            stable_slug(item[1]["type"]),
        ),
    )


def _conference_items(conferences: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return sorted(
        conferences,
        key=lambda conference: (_conference_sort_datetime(conference), conference["id"]),
    )


def _deadline_events(conferences: list[dict[str, Any]]) -> list[list[str]]:
    return [
        _deadline_event(conference, deadline)
        for conference, deadline in _deadline_items(conferences)
    ]


def _conference_events(conferences: list[dict[str, Any]]) -> list[list[str]]:
    return [_conference_event(conference) for conference in _conference_items(conferences)]


def is_submission_step(deadline: dict[str, Any]) -> bool:
    """Fresh-submission routes and the mandatory steps that gate them."""
    return deadline.get("type") in SUBMISSION_TYPES or bool(deadline.get("gate_for"))


def _submission_events(conferences: list[dict[str, Any]]) -> list[list[str]]:
    return [
        _deadline_event(conference, deadline)
        for conference, deadline in _deadline_items(conferences)
        if is_submission_step(deadline)
    ]


def series_slug(series: str) -> str:
    """Stable feed key for a series; it follows the exact series key, not titles."""
    return stable_slug(series)


def series_groups(conferences: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    groups: dict[str, dict[str, Any]] = {}
    for conference in conferences:
        slug = series_slug(conference["series"])
        group = groups.setdefault(slug, {"series": conference["series"], "conferences": []})
        if group["series"] != conference["series"]:
            raise ValueError(
                f"series {group['series']!r} and {conference['series']!r} share feed key {slug!r}"
            )
        group["conferences"].append(conference)
    return groups


def series_display_name(group: dict[str, Any]) -> str:
    """Human name for a series feed: the latest edition's title without its
    year (e.g. "AIS (formerly LOD)"), falling back to the stable series key."""
    latest = max(group["conferences"], key=lambda item: (item["year"], str(item["conference_start"])))
    name = re.sub(r"\s+", " ", re.sub(r"\b(19|20)\d{2}\b", "", latest["short_title"])).strip()
    return name or group["series"]


def _all_events(conferences: list[dict[str, Any]]) -> list[list[str]]:
    event_records: list[tuple[datetime, str, str, list[str]]] = []
    for conference, deadline in _deadline_items(conferences):
        event_records.append(
            (
                _deadline_sort_datetime(deadline),
                conference["id"],
                f"deadline-{stable_slug(deadline['type'])}",
                _deadline_event(conference, deadline),
            )
        )
    for conference in _conference_items(conferences):
        event_records.append(
            (
                _conference_sort_datetime(conference),
                conference["id"],
                "conference",
                _conference_event(conference),
            )
        )
    return [record[3] for record in sorted(event_records, key=lambda item: item[:3])]


def _topic_groups(conferences: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    groups: dict[str, dict[str, Any]] = {}
    for conference in conferences:
        for topic in all_topics(conference):
            slug = stable_slug(topic)
            if not slug:
                continue
            group = groups.setdefault(slug, {"name": topic, "conferences": []})
            group["conferences"].append(conference)
    return groups


def _write_topic_feeds(
    conferences: list[dict[str, Any]], tags_dir: Path, keep: set[str] | None = None
) -> list[Path]:
    """One feed per topic. The file set follows every edition, so a topic whose
    editions are all past keeps its (empty) feed URL; events follow `keep`."""
    tags_dir.mkdir(parents=True, exist_ok=True)
    for old_feed in sorted(tags_dir.glob("*.ics")):
        old_feed.unlink()

    outputs: list[Path] = []
    for slug, group in sorted(_topic_groups(conferences).items()):
        topic_conferences = sorted(
            (c for c in group["conferences"] if keep is None or c["id"] in keep),
            key=lambda conference: (_conference_sort_datetime(conference), conference["id"]),
        )
        path = tags_dir / f"{slug}.ics"
        path.write_text(
            _calendar(
                f"Scientific Conferences: {group['name']}",
                _all_events(topic_conferences),
            ),
            encoding="utf-8",
        )
        outputs.append(path)
    return outputs


def _write_conference_feeds(
    conferences: list[dict[str, Any]], feeds_dir: Path
) -> list[Path]:
    feeds_dir.mkdir(parents=True, exist_ok=True)
    for old_feed in sorted(feeds_dir.glob("*.ics")):
        old_feed.unlink()

    outputs: list[Path] = []
    for conference in sorted(conferences, key=lambda item: item["id"]):
        path = feeds_dir / f"{conference['id']}.ics"
        path.write_text(
            _calendar(f"{conference['short_title']} Calendar", _all_events([conference])),
            encoding="utf-8",
        )
        outputs.append(path)
    return outputs


def _write_series_feeds(conferences: list[dict[str, Any]], series_dir: Path) -> list[Path]:
    """One feed per series that keeps every edition, so subscriptions roll forward."""
    series_dir.mkdir(parents=True, exist_ok=True)
    for old_feed in sorted(series_dir.glob("*.ics")):
        old_feed.unlink()

    outputs: list[Path] = []
    for slug, group in sorted(series_groups(conferences).items()):
        path = series_dir / f"{slug}.ics"
        path.write_text(
            _calendar(f"{series_display_name(group)} (all editions)", _all_events(group["conferences"])),
            encoding="utf-8",
        )
        outputs.append(path)
    return outputs


def family_feed_groups(
    conferences: list[dict[str, Any]],
    families_path: Path = FAMILIES_PATH,
    assignments_path: Path = CONFERENCE_FAMILIES_PATH,
) -> list[dict[str, Any]]:
    """The eight topic families in registry order, each with the editions whose
    series has it as a central identity (the same rule as the family chips)."""
    families = load_mapping(families_path)["families"]
    assignments = load_mapping(assignments_path)
    return [
        {
            "id": family["id"],
            "label": family["label"],
            "conferences": [c for c in conferences if family["id"] in assignments.get(c["series"], [])],
        }
        for family in families
    ]


def family_feed_name(label: str) -> str:
    return f"Venue Radar: {label} Submission Deadlines"


def _write_family_feeds(
    conferences: list[dict[str, Any]], families_dir: Path, keep: set[str]
) -> list[Path]:
    """One submission-deadline feed per topic family (ADR-062). Like
    submissions.ics it holds new-paper routes and their gates, current and
    upcoming editions only; every family keeps its URL even when empty."""
    families_dir.mkdir(parents=True, exist_ok=True)
    for old_feed in sorted(families_dir.glob("*.ics")):
        old_feed.unlink()

    outputs: list[Path] = []
    for group in family_feed_groups(conferences):
        current = [c for c in group["conferences"] if c["id"] in keep]
        path = families_dir / f"{group['id']}.ics"
        path.write_text(_calendar(family_feed_name(group["label"]), _submission_events(current)), encoding="utf-8")
        outputs.append(path)
    return outputs


def build_calendars(
    data_path: Path = DATA_PATH, docs_dir: Path = DOCS_DIR,
    scopes_path: Path = SCOPES_PATH, archival_path: Path = ARCHIVAL_PATH,
    reference: date | None = None,
) -> list[Path]:
    """Write every feed. The combined feeds (all events, deadlines, meeting
    dates, submissions, families and topics) leave out past editions to stay below the
    URL-feed size limit (ADR-053); per-edition and series feeds keep them."""
    conferences = load_conferences(data_path)
    scopes = load_scopes(scopes_path)
    archival = load_archival_options(archival_path)
    errors = validate_conferences(conferences, load_controlled_topics())
    errors.extend(validate_scopes(conferences, scopes, load_controlled_topics() or set()))
    errors.extend(validate_archival_options(conferences, archival))
    if errors:
        raise ValueError("conference data is invalid; run scripts/validate.py")
    conferences = with_archival(with_scopes(conferences, scopes), archival)
    reference = reference or feed_reference_date()
    current = [conference for conference in conferences if not is_past_edition(conference, reference)]

    docs_dir.mkdir(parents=True, exist_ok=True)

    outputs = [
        (
            docs_dir / "calendar-all.ics",
            _calendar("Scientific Conferences", _all_events(current)),
        ),
        (
            docs_dir / "deadlines.ics",
            _calendar("Scientific Conference Deadlines", _deadline_events(current)),
        ),
        (
            docs_dir / "conferences.ics",
            _calendar("Scientific Conference Dates", _conference_events(current)),
        ),
        (
            docs_dir / "submissions.ics",
            _calendar("Venue Radar: Submission Deadlines", _submission_events(current)),
        ),
    ]

    paths: list[Path] = []
    for path, content in outputs:
        path.write_text(content, encoding="utf-8")
        paths.append(path)

    paths.extend(_write_family_feeds(conferences, docs_dir / "families", {c["id"] for c in current}))
    paths.extend(_write_topic_feeds(conferences, docs_dir / "tags", {c["id"] for c in current}))
    paths.extend(_write_conference_feeds(conferences, docs_dir / "conferences"))
    paths.extend(_write_series_feeds(conferences, docs_dir / "series"))
    return paths


def main() -> int:
    outputs = build_calendars()
    for output in outputs:
        print(output.relative_to(ROOT))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
