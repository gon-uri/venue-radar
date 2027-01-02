import re
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_ics import feed_reference_date, is_past_edition, series_groups
from build_series import MAIN_PAPER_TYPES, _first_step_name, _route_name, describe
from build_site import _grace_days
from validate import load_conferences


def step(kind, day, label="Paper", **extra):
    return {"type": kind, "label": label, "datetime": f"{day}T23:59:00-12:00", **extra}


def edition(year, *deadlines, **extra):
    return {"short_title": f"X {year}", "conference_start": f"{year}-08-01", "conference_end": f"{year}-08-03",
            "location": "Oslo, Norway", "confidence": "confirmed", "deadlines": list(deadlines), **extra}


def dates(day, *deadlines, past=False, later=()):
    """The deadline sentences of a description written on the given day."""
    text = describe("X", edition(2027, *deadlines), past, date.fromisoformat(day), later)
    return text.split("August 1-3, 2027.", 1)[1].split("All X dates")[0].strip()


class SearchDescriptionTests(unittest.TestCase):
    """ADR-078: search results name the next step an author can still take."""

    gate = step("abstract", "2027-01-04", "Abstract submission deadline", gate_for="full_paper")
    paper = step("full_paper", "2027-01-11")
    poster = step("poster", "2027-03-01")
    both = "Abstract deadline: January 4, 2027. Full paper: January 11, 2027."

    def test_a_required_first_step_leads_and_stays_named(self):
        self.assertEqual(dates("2027-01-02", self.paper, self.gate, self.poster), self.both)
        self.assertEqual(dates("2027-01-08", self.paper, self.gate, self.poster),
                         "Abstract deadline: January 4, 2027 (closed). Full paper: January 11, 2027.",
                         "the paper date alone would look open to everyone")
        self.assertEqual(dates("2027-01-02", self.gate, dict(self.paper, confidence="estimated")),
                         "Abstract deadline: January 4, 2027. Full paper: January 11, 2027 (estimated).")

    def test_nothing_that_has_closed_is_offered(self):
        self.assertEqual(dates("2027-01-11", self.paper), "Submission deadline: January 11, 2027.", "the last day still counts")
        self.assertEqual(dates("2027-01-12", self.paper, self.gate, self.poster), "Poster deadline: March 1, 2027.")
        self.assertEqual(dates("2027-03-02", self.paper, self.gate, self.poster), "")
        self.assertEqual(dates("2027-01-02", self.paper, past=True), "")

    def test_our_own_estimate_stays_for_two_weeks(self):
        guess = dict(self.paper, confidence="estimated")
        self.assertEqual(dates("2027-01-11", guess), "Submission deadline: January 11, 2027 (estimated).")
        for day in ("2027-01-12", "2027-01-25"):
            self.assertEqual(dates(day, guess, self.poster), "Submission deadline: expected by January 25, 2027.",
                             "another track would make the main call look closed")
        self.assertEqual(dates("2027-01-26", guess, self.poster), "Poster deadline: March 1, 2027.")
        first = dict(self.gate, confidence="estimated")
        self.assertEqual(dates("2027-01-08", first, guess), "Abstract deadline: expected by January 18, 2027.")
        self.assertEqual(dates("2027-01-19", first, guess, self.poster), "Poster deadline: March 1, 2027.")
        late = step("late_abstract", "2027-07-25", "Late-breaking abstract submission", confidence="estimated")
        self.assertEqual(dates("2027-07-30", late), "Late-breaking abstract deadline: expected by July 31, 2027.", "the day before the meeting")
        self.assertEqual(dates("2027-08-01", late), "", "nothing is due once the meeting has begun")
        # A first step is due before the published date of its paper.
        self.assertEqual(dates("2027-01-08", first, self.paper), "Abstract deadline: expected by January 11, 2027.")
        self.assertEqual(dates("2027-01-12", first, self.paper, self.poster), "Poster deadline: March 1, 2027.")

    def test_only_submission_steps_get_extra_days(self):
        decision = step("notification", "2027-05-01", "Decision", confidence="estimated")
        camera = step("camera_ready", "2027-06-01", "Camera-ready", confidence="estimated")
        guess = dict(self.paper, confidence="estimated")
        conference = edition(2027, guess, decision, camera, self.poster)
        self.assertEqual([_grace_days(conference, item) for item in conference["deadlines"]], [14, 0, 0, 0])

    def test_a_closed_call_gives_way_to_the_next_edition(self):
        later = [edition(2028, step("full_paper", "2027-01-01")), edition(2029, self.gate, self.paper)]
        self.assertEqual(dates("2027-01-02", step("full_paper", "2026-12-01"), later=later),
                         "X 2029 abstract deadline: January 4, 2027. Full paper: January 11, 2027.")
        self.assertEqual(dates("2027-01-02", self.poster, later=later), "Poster deadline: March 1, 2027.")
        demo = edition(2028, step("short_paper", "2027-03-09", "Show & Tell paper and video submission deadline"))
        self.assertEqual(dates("2027-01-02", later=[demo]), "X 2028 Show & Tell paper and video deadline: March 9, 2027.")

    def test_a_meeting_that_was_never_confirmed_does_not_read_as_a_fact(self):
        for past, words in ((True, "X 2027 was expected around"), (False, "X 2027 is expected around")):
            text = describe("X", edition(2027, confidence="estimated"), past, date(2027, 1, 2))
            self.assertTrue(text.startswith(f"{words} August 1-3, 2027 in Oslo, Norway (estimated). All X"), text)

    def test_other_tracks_keep_the_organizers_name_where_the_type_would_mislead(self):
        for kind, label, name in (("short_paper", "Industry track paper submission (4 pp plus 1 p references)", "Industry track paper"),
                                  ("short_paper", "Estimated work-in-progress paper deadline", "Work-in-progress paper"),
                                  ("short_paper", "Short-paper submission deadline (independent route)", "Short paper"),
                                  ("abstract", "Paper or abstract submission deadline", "Paper or abstract"),
                                  ("abstract", "Late-breaking abstract submission", "Late-breaking abstract"),
                                  ("abstract", "1-page abstract submission deadline", "Abstract"),
                                  ("extended_abstract", "Research summary submission (2 pages; not in the proceedings)", "Research summary"),
                                  ("late_abstract", "Late-breaking result submission (1-2 pages, poster)", "Late-breaking result"),
                                  ("poster", "Posters submission deadline", "Poster")):
            self.assertEqual(_route_name({"type": kind, "label": label}), name)

    def test_main_papers_come_before_other_routes(self):
        self.assertEqual(dates("2027-01-02", step("short_paper", "2027-01-05"), self.paper), "Submission deadline: January 11, 2027.")
        self.assertEqual(dates("2027-01-12", self.paper, self.poster, step("workshop_paper", "2027-04-01")),
                         "Workshop paper deadline: April 1, 2027.")

    def test_first_steps_are_named_by_what_authors_send(self):
        for label, name in (("Mandatory paper registration (title, abstract, authors)", "Paper registration"),
                            ("Paper enrollment deadline", "Paper registration"),
                            ("Technical-paper submission form deadline", "Submission form"),
                            ("Stage 1 extended abstract submission deadline", "Extended abstract"),
                            ("Main-track title and abstract submission deadline", "Abstract")):
            self.assertEqual(_first_step_name(label), name)

    def test_published_pages_never_give_a_gated_paper_date_alone(self):
        reference, checked = feed_reference_date(), 0
        for slug, group in series_groups(load_conferences()).items():
            page = (ROOT / "docs" / "series" / slug / "index.html").read_text(encoding="utf-8")
            description = re.search(r'<meta name="description" content="(.*?)">', page).group(1)
            lead = next(c for c in group["conferences"] if description.startswith(f"{c['short_title']} "))
            papers = {d["type"] for d in lead["deadlines"] if d["type"] in MAIN_PAPER_TYPES}
            if papers and papers <= {d.get("gate_for") for d in lead["deadlines"]} and not is_past_edition(lead, reference):
                checked += 1
                with self.subTest(series=slug):
                    self.assertNotIn("Submission deadline:", description)
        self.assertGreater(checked, 20)


if __name__ == "__main__":
    unittest.main()
