from __future__ import annotations

import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from paper_facts import load_paper_facts, paper_rules_html, validate_paper_facts, with_paper_facts
from validate import load_conferences

CONFERENCES = [{"id": "alpha-2027", "short_title": "ALPHA 2027"}, {"id": "alpha-2028", "short_title": "ALPHA 2028"}]
URL = "https://alpha.example.org/2027/cfp"
GOOD = {
    "applies_to": "Main track papers", "checked": "2026-12-31",
    "length": {"value": "8 pages + references", "source_url": URL},
    "review": {"value": "double-blind", "source_url": URL},
    "dual": {"value": "allowed, with limits", "note": "workshops only", "source_url": URL + "/policy"},
}
TODAY = date(2026, 12, 31)


class PaperFactsTests(unittest.TestCase):
    def errors(self, **changes):
        entry = {key: value for key, value in {**GOOD, **changes}.items() if value is not None}
        return validate_paper_facts(CONFERENCES, {"alpha-2027": entry}, TODAY)

    def test_valid_entry_passes(self) -> None:
        self.assertEqual(self.errors(), [])
        self.assertEqual(self.errors(length=None, dual=None), [])

    def test_validation_rejects_bad_fields(self) -> None:
        cases = {
            "applies_to must be non-empty": {"applies_to": None},
            "checked must not be in the future": {"checked": "2027-01-01"},
            "unknown fields": {"template": "LaTeX"},
            "review must be one of": {"review": {"value": "blind", "source_url": URL}},
            "length must be at most 70": {"length": {"value": "x" * 71, "source_url": URL}},
            "source_url must be HTTPS": {"length": {"value": "8 pages"}},
            "dual needs a note": {"dual": {"value": "allowed, with limits", "source_url": URL}},
            "note is only for": {"dual": {"value": "not allowed", "note": "x", "source_url": URL}},
        }
        for message, change in cases.items():
            self.assertTrue(any(message in error for error in self.errors(**change)), (message, change))
        self.assertTrue(any("needs at least one" in error for error in self.errors(length=None, review=None, dual=None)))
        self.assertEqual(validate_paper_facts(CONFERENCES, {"beta-2027": GOOD}, TODAY),
                         ["Paper facts beta-2027: unknown edition"])

    def test_rules_never_carry_to_another_year(self) -> None:
        this_year, next_year = with_paper_facts(CONFERENCES, {"alpha-2027": GOOD})
        self.assertIn("8 pages + references", paper_rules_html(this_year))
        self.assertEqual(paper_rules_html(next_year), "")

    def test_only_stated_rules_and_each_source_once(self) -> None:
        html = paper_rules_html({**CONFERENCES[0], "_paper_facts": GOOD})
        self.assertIn("Allowed, with limits: workshops only", html)
        self.assertNotIn("Preprints", html)
        self.assertEqual(html.count("<a "), 2)

    def test_tracked_facts_are_valid(self) -> None:
        self.assertEqual(validate_paper_facts(load_conferences(), load_paper_facts()), [])


if __name__ == "__main__":
    unittest.main()
