from __future__ import annotations

import sys
import unittest
from contextlib import redirect_stderr
from datetime import date
from io import StringIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import validate
from build_ics import feed_reference_date
from step_names import NAME_LIMIT, missing_name, shorten, step_name, valid_short_label
from validate import SUBMISSION_TYPES, load_conferences, missing_step_names, parse_date, validate_conferences

LONG = {"type": "full_paper", "label": "Research, applications and demonstrations paper submission deadline"}
MEMBERS = {"type": "poster", "label": "Poster abstracts (NCM members only)"}


class StepNameTests(unittest.TestCase):
    """ADR-080: the short name of a deadline in the list."""

    def test_the_rule_drops_what_the_opened_row_says(self) -> None:
        for label, name in {
            "Full paper submission deadline (extended)": "Full paper",
            "Full-paper submission deadline (6 pages, IEEE Xplore)": "Full paper",
            "Estimated main-track paper deadline": "Main-track paper",
            "Extended regular paper submission deadline": "Regular paper",
            "Extended abstract (2-page, in-person poster) submission deadline (extended)": "Extended abstract",
            "Short paper submission, 4 pages, Companion Proceedings (no extension)": "Short paper",
            "Paper submission on OpenReview (proceedings track)": "Paper",
            "Long and short paper submission deadline": "Long & short paper",
            "Mandatory title and abstract registration": "Mandatory abstract",
            "Mandatory abstract registration for full papers": "Mandatory abstract",
            "Abstract registration deadline (both tracks)": "Abstract registration",
            "Journal-track submission deadline": "Journal-track submission",
            "Poster papers": "Poster papers",
        }.items():
            with self.subTest(label=label):
                self.assertEqual(shorten(label), name)

    def test_a_name_written_by_hand_wins(self) -> None:
        self.assertEqual(step_name(MEMBERS), "Poster abstracts")
        self.assertEqual(step_name({**MEMBERS, "short_label": "Poster abstract, members only"}), "Poster abstract, members only")
        for name in ("Poster abstract, members only", "x" * NAME_LIMIT):
            self.assertTrue(valid_short_label(name), name)
        for name in ("x" * (NAME_LIMIT + 1), "Full paper (8 pages)", "", "  ", None, 34):
            self.assertFalse(valid_short_label(name), name)
        paper = {**LONG, "short_label": "Full paper (8 pages)", "datetime": "2027-01-04T23:59:00-12:00"}
        errors = validate_conferences([{"id": "demo-2027", "deadlines": [paper]}], None)
        self.assertIn(f"short_label must be a name of at most {NAME_LIMIT} characters without brackets", " ".join(errors))

    def test_a_name_is_missing_when_the_rule_is_not_enough(self) -> None:
        missing = lambda label: missing_name({"label": label})
        self.assertIn("which is longer than 34 characters", missing(LONG["label"]))
        for label in ("Submission deadline", "Submissions due", "Full submission deadline"):
            self.assertIn("does not say what is due", missing(label))
        for note in ("(NCM members only)", "(student authors only)", "(non-archival)", "(2 pages; not in the proceedings)",
                     "(required first step)", "(dates subject to change)"):
            self.assertEqual(missing(f"Poster submission {note}"), f"the list would show 'Poster' and drop '{note}'")
        # Notes that change nothing for an author may go.
        for note in ("(extended)", "(up to 8 pages, no extension)", "(poster-only session)"):
            self.assertIsNone(missing(f"Poster submission {note}"), note)
        self.assertIsNone(missing_name({**MEMBERS, "short_label": "Poster abstract, members only"}))

    def test_a_limit_outside_brackets_is_not_dropped_either(self) -> None:
        # The rule also cuts "for ..." and page counts, with everything behind them.
        for label in ("Abstract submission for SNL members only", "Short paper submission, 4 pages, non-archival"):
            with self.subTest(label=label, shown=shorten(label)):
                self.assertIsNotNone(missing_name({"label": label}))

    def test_validation_reports_the_steps_an_author_takes(self) -> None:
        def problems(deadline: dict, end: str = "2027-08-22") -> list[str]:
            return missing_step_names([{"id": "demo-2027", "conference_end": end, "deadlines": [deadline]}], date(2027, 1, 2))

        self.assertEqual(problems(LONG), ["demo-2027: full_paper: the list would show 'Research, applications & demonstrations paper', "
                                          "which is longer than 34 characters; add a short_label"])
        self.assertEqual(problems(MEMBERS), ["demo-2027: poster: the list would show 'Poster abstracts' and drop '(NCM members only)'; "
                                             "add a short_label"])
        self.assertEqual(problems({**LONG, "short_label": "Research or demo paper"}), [])
        self.assertEqual(problems({**LONG, "type": "camera_ready"}), [])
        self.assertEqual(len(problems({**LONG, "type": "registration", "gate_for": "full_paper"})), 1, "a required first step")
        # Editions that are over keep their labels as they are.
        self.assertEqual([len(problems(LONG, end)) for end in ("2027-01-01", "2027-01-02")], [0, 1])

    def test_every_submission_step_in_the_data_has_a_name_that_fits(self) -> None:
        conferences, today = load_conferences(), feed_reference_date()
        self.assertEqual(missing_step_names(conferences, today), [])
        names = [(conference["id"], deadline["type"], step_name(deadline))
                 for conference in conferences if parse_date(conference["conference_end"]) >= today
                 for deadline in conference["deadlines"] if deadline["type"] in SUBMISSION_TYPES or deadline.get("gate_for")]
        self.assertTrue(names)
        self.assertEqual([item for item in names if not valid_short_label(item[2])], [])

    def test_validate_stops_without_a_usable_name(self) -> None:
        conferences = load_conferences()
        steps = ((item, step) for item in conferences for step in item["deadlines"] if step["type"] in SUBMISSION_TYPES)
        last, step = max(steps, key=lambda pair: str(pair[0]["conference_end"]))  # ahead for as long as possible
        step["label"] = LONG["label"]
        step.pop("short_label", None)
        with patch.object(validate, "load_conferences", return_value=conferences), redirect_stderr(StringIO()) as errors:
            self.assertEqual(validate.main(), 1)
        self.assertIn(f"{last['id']}: {step['type']}: the list would show", errors.getvalue())


if __name__ == "__main__":
    unittest.main()
