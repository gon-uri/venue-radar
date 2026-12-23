"""Build the public data file docs/conferences.json (ADR-070).

One documented, stable JSON file for reuse; project_docs/public_data.md lists
its fields. Fields may be added, but a rename or removal raises FORMAT_VERSION.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from archival_options import load_archival_options, with_archival
from build_ics import SITE_URL, series_display_name, series_groups
from build_site import REPOSITORY_URL, _load_metadata, _offset_minutes
from conference_scopes import load_scopes, with_scopes
from validate import (
    acceptance_band,
    load_acceptance_rates,
    load_ccf_rankings,
    load_conferences,
    load_icore_rankings,
    parse_datetime,
)

FORMAT_VERSION = 1


def _deadline(conference: dict[str, Any], deadline: dict[str, Any]) -> dict[str, Any]:
    exact = deadline.get("time_precision") != "date"
    confirmed = deadline.get("confidence", conference["confidence"]) == "confirmed"
    return {
        "type": deadline["type"],
        "label": deadline["label"],
        "date": parse_datetime(deadline["datetime"]).date().isoformat(),
        # An hour is given only when the organizers published one.
        "datetime": str(deadline["datetime"]) if exact and confirmed else None,
        "confirmed": confirmed,
        "required_for": deadline.get("gate_for"),
        "opens_at": str(deadline["opens_at"]) if deadline.get("opens_at") else None,
        "source_url": deadline.get("source_url"),
    }


def _edition(conference: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": conference["id"],
        "year": conference["year"],
        "short_title": conference["short_title"],
        "website": conference["website"],
        "call_url": conference.get("cfp_url"),
        "location": conference.get("location"),
        "mode": conference.get("mode"),
        "start": str(conference["conference_start"]),
        "end": str(conference["conference_end"]),
        "dates_confirmed": conference["confidence"] in {"confirmed", "announced_no_deadlines"},
        "deadlines": [_deadline(conference, item)
                      for item in sorted(conference.get("deadlines", []), key=lambda item: str(item["datetime"]))],
        "last_checked": str(conference["last_checked"]),
        "calendar_url": f"{SITE_URL}conferences/{conference['id']}.ics",
    }


def public_data() -> dict[str, Any]:
    conferences = with_archival(with_scopes(load_conferences(), load_scopes()), load_archival_options())
    icore, ccf = load_icore_rankings()["rankings"], load_ccf_rankings()["rankings"]
    rates = load_acceptance_rates()["rates"]
    series = []
    for slug, group in sorted(series_groups(conferences).items()):
        editions = sorted(group["conferences"], key=lambda item: str(item["conference_start"]))
        latest, name = editions[-1], group["series"]
        rate, archival = rates.get(name), latest.get("_archival")
        series.append({
            "key": slug,
            "name": series_display_name(group),
            "title": latest["title"],
            "topics": latest["topics"],
            "size": latest.get("size"),
            "icore_2026": icore.get(name, {}).get("rank"),
            "ccf_2026": ccf.get(name, {}).get("rank"),
            "acceptance_rate": {
                "percent": rate.get("percent"),
                "band": acceptance_band(rate["percent"]) if rate.get("percent") is not None else rate.get("band"),
                "year": rate["year"], "track": rate["track"], "source_url": rate["source_url"],
            } if rate else None,
            "archival_option": archival["archival"] if archival else None,
            "page_url": f"{SITE_URL}series/{slug}/",
            "calendar_url": f"{SITE_URL}series/{slug}.ics",
            "editions": [_edition(item) for item in editions],
        })
    return {
        "format_version": FORMAT_VERSION,
        "last_updated": str(_load_metadata().get("last_updated") or ""),
        "documentation": f"{REPOSITORY_URL}/blob/main/project_docs/public_data.md",
        "license": "CC BY 4.0 for original content; ICORE and CCF ranks belong to their publishers",
        "credit": f"Based on Venue Radar by Gonzalo Uribarri and contributors, {REPOSITORY_URL}, CC BY 4.0.",
        "series": series,
    }


def build_data(docs_dir: Path) -> Path:
    output = docs_dir / "conferences.json"
    output.write_text(json.dumps(public_data(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return output
