import re
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_ics import feed_reference_date, is_past_edition, series_groups
from build_series import MAIN_PAPER_TYPES, _first_step_name, describe
from validate import load_conferences


def step(kind, day, label="Paper", **extra):
    return {"type": kind, "label": label, "datetime": f"{day}T23:59:00-12:00", **extra}


def dates(day, *deadlines, past=False):
    """The deadline sentences of a description written on the given day."""
    edition = {"short_title": "X 2027", "conference_start": "2027-08-01", "conference_end": "2027-08-03",
               "location": "Oslo, Norway", "confidence": "confirmed", "deadlines": list(deadlines)}
    text = describe("X", edition, past, date.fromisoformat(day))
    return text.split("August 1-3, 2027.", 1)[1].split("All X dates")[0].strip()


class SearchDescriptionTests(unittest.TestCase):
    """ADR-078: search results name the next step an author can still take."""

    gate = step("abstract", "2027-01-04", "Abstract submission deadline", gate_for="full_paper")
    paper = step("full_paper", "2027-01-11")
    poster = step("poster", "2027-03-01")
    both = "Abstract deadline: January 4, 2027. Full paper: January 11, 2027."

    def test_a_required_first_step_leads_and_stays_named(self):
        self.assertEqual(dates("2027-01-02", self.paper, self.gate, self.poster), self.both)
        self.assertEqual(dates("2027-01-08", self.paper, self.gate, self.poster), self.both,
                         "the paper date alone would look open to everyone")
        self.assertEqual(dates("2027-01-02", self.gate, dict(self.paper, confidence="estimated")),
                         "Abstract deadline: January 4, 2027. Full paper: January 11, 2027 (estimated).")

    def test_nothing_that_has_closed_is_offered(self):
        self.assertEqual(dates("2027-01-11", self.paper), "Submission deadline: January 11, 2027.", "the last day still counts")
        self.assertEqual(dates("2027-01-12", self.paper, self.gate, self.poster), "Poster deadline: March 1, 2027.")
        self.assertEqual(dates("2027-03-02", self.paper, self.gate, self.poster), "")
        self.assertEqual(dates("2027-01-02", self.paper, past=True), "")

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
