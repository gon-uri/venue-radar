"""The list in the built file stands in the page's own order (ADR-081)."""

from __future__ import annotations

import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_site import _milestones, _next_summary, in_list_order, next_open_step

TODAY = date(2027, 1, 20)


def step(kind: str, day: str, confidence: str = "confirmed", **extra) -> dict:
    return {"type": kind, "label": kind.replace("_", " ").capitalize(), "datetime": f"{day}T23:59:00-12:00",
            "confidence": confidence, "source_url": "https://example.org", **extra}


def venue(name: str, *deadlines: dict, start: str = "2027-09-01") -> dict:
    return {"id": name, "title": name, "short_title": name, "series": name, "year": 2027, "conference_start": start,
            "conference_end": start, "location": "Example City", "confidence": "confirmed", "deadlines": list(deadlines)}


def next_type(conference: dict, today: date = TODAY) -> str | None:
    found = next_open_step(conference, today)
    return found and found[1]["type"]


class NextStepTests(unittest.TestCase):
    def test_a_required_first_step_leads_its_paper_and_closes_it(self) -> None:
        paper = step("full_paper", "2027-02-10")
        self.assertEqual(next_type(venue("a", step("abstract", "2027-02-03", gate_for="full_paper"), paper)), "abstract")
        self.assertIsNone(next_type(venue("a", step("abstract", "2027-01-10", gate_for="full_paper"), paper)),
                          "nobody new can send this paper")
        self.assertEqual(next_type(venue("a", step("abstract", "2027-01-10"), paper)), "full_paper", "an optional abstract closes nothing")

    def test_a_passed_estimate_stays_for_its_extra_days_and_counts_by_the_last(self) -> None:
        guess = venue("a", step("full_paper", "2027-01-10", "estimated"))
        listed_at, found = next_open_step(guess, TODAY)
        self.assertEqual(found["type"], "full_paper")
        self.assertEqual(listed_at.date(), date(2027, 1, 25), "January 10 anywhere on Earth, and 14 days more")
        self.assertIsNone(next_type(guess, date(2027, 1, 26)))
        self.assertIsNone(next_type(venue("a", step("full_paper", "2027-01-10"))), "a published date has no extra days")

    def test_decisions_meetings_and_finished_venues_are_no_steps(self) -> None:
        self.assertIsNone(next_type(venue("a", step("notification", "2027-04-01"))))
        self.assertIsNone(next_type(venue("a", step("full_paper", "2027-02-10"), start="2027-01-20")), "the meeting has begun")


class ListOrderTests(unittest.TestCase):
    def test_open_venues_by_next_step_then_closed_ones_by_meeting(self) -> None:
        rows = [
            venue("closed-late", step("full_paper", "2026-12-01"), start="2027-06-01"),
            venue("paper-in-march", step("full_paper", "2027-03-01")),
            venue("same-day-b", step("full_paper", "2027-02-01")),
            venue("abstract-first", step("abstract", "2027-01-30", gate_for="full_paper"), step("full_paper", "2027-04-01")),
            venue("same-day-a", step("full_paper", "2027-02-01")),
            venue("closed-soon", step("full_paper", "2026-12-01"), start="2027-02-01"),
            venue("any-day", step("full_paper", "2027-01-10", "estimated")),
        ]
        ordered = in_list_order(rows, TODAY)
        self.assertEqual([item["id"] for item in ordered],
                         ["any-day", "abstract-first", "same-day-a", "same-day-b", "paper-in-march", "closed-soon", "closed-late"])
        self.assertEqual([item["id"] for item in ordered if item.get("_closed")], ["closed-soon", "closed-late"])
        self.assertEqual(ordered[1]["_step"]["type"], "abstract")
        self.assertNotIn("_step", rows[3], "the data itself is not changed")

    def test_the_file_names_the_step_that_is_next(self) -> None:
        conference = venue("a", step("abstract", "2027-01-10"), step("full_paper", "2027-02-10"))
        milestones = _milestones(conference, {})
        self.assertIn(">Abstract<", _next_summary(milestones))
        self.assertIn(">Full paper<", _next_summary(milestones, "", next_open_step(conference, TODAY)[1]))


if __name__ == "__main__":
    unittest.main()
