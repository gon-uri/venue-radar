import json
import re
import sys
import unittest
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_data import FORMAT_VERSION, public_data
from build_ics import feed_reference_date, is_past_edition, series_groups
from build_site import listed_editions
from validate import load_conferences


class PublicDataTests(unittest.TestCase):
    """ADR-070: docs/conferences.json is a stable, documented file."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.data = public_data()
        cls.conferences = {item["id"]: item for item in load_conferences()}
        cls.editions = {e["id"]: e for s in cls.data["series"] for e in s["editions"]}

    def test_published_file_matches_and_has_every_edition(self) -> None:
        published = json.loads((ROOT / "docs" / "conferences.json").read_text(encoding="utf-8"))
        self.assertEqual(published, self.data)
        self.assertEqual(set(self.editions), set(self.conferences))
        self.assertEqual(self.data["format_version"], FORMAT_VERSION)

    def test_credit_matches_the_content_licence(self) -> None:
        licence = " ".join((ROOT / "CONTENT-LICENSE.md").read_text(encoding="utf-8").split())
        self.assertIn(f'"{self.data["credit"]}"', licence)
        self.assertIn("database right", licence)
        self.assertIn("the database", self.data["license"])

    def test_estimates_and_unknown_hours_are_never_given_as_exact(self) -> None:
        for key, edition in self.editions.items():
            source = {(d["type"], d["label"], str(d["datetime"])[:10]): d for d in self.conferences[key]["deadlines"]}
            for item in edition["deadlines"]:
                stored = source[(item["type"], item["label"], item["date"])]
                confirmed = stored.get("confidence", self.conferences[key]["confidence"]) == "confirmed"
                self.assertEqual(item["confirmed"], confirmed, key)
                if not confirmed or stored.get("time_precision") == "date":
                    self.assertIsNone(item["datetime"], key)
                else:
                    self.assertRegex(item["datetime"], r"T\d\d:\d\d.*(Z|[+-]\d\d:\d\d)$")

    def test_every_field_is_documented_and_working_notes_stay_out(self) -> None:
        guide = (ROOT / "project_docs" / "public_data.md").read_text(encoding="utf-8")
        documented = set(re.findall(r"^\| `([a-z0-9_]+)`", guide, flags=re.M))
        fields: set[str] = set()

        def collect(value) -> None:
            if isinstance(value, dict):
                fields.update(value)
                for item in value.values():
                    collect(item)
            elif isinstance(value, list):
                for item in value:
                    collect(item)
        collect(self.data)
        self.assertEqual(fields, documented)
        self.assertNotIn("notes", fields)


class ListedEditionTests(unittest.TestCase):
    """ADR-070: which editions stay on the main page, and where the rest went."""

    def test_finished_editions_leave_only_when_a_later_one_is_listed(self) -> None:
        conferences, reference = load_conferences(), feed_reference_date()
        listed = {item["id"] for item in listed_editions(conferences, reference)}
        for group in series_groups(conferences).values():
            current = {c["id"] for c in group["conferences"] if not is_past_edition(c, reference)}
            shown = listed & {c["id"] for c in group["conferences"]}
            if current:
                self.assertEqual(shown, current)
            else:
                self.assertEqual(len(shown), 1, group["series"])

    def test_moved_editions_point_to_a_page_section_that_exists(self) -> None:
        html = (ROOT / "docs" / "index.html").read_text(encoding="utf-8")
        config = json.loads(re.search(r'id="venue-config">(.*?)</script>', html).group(1))
        on_page = set(re.findall(r'data-edition="([a-z0-9-]+)"', html))
        self.assertEqual(on_page | set(config["movedEditions"]), {c["id"] for c in load_conferences()})
        self.assertFalse(on_page & set(config["movedEditions"]))
        for edition, slug in config["movedEditions"].items():
            page = (ROOT / "docs" / "series" / slug / "index.html").read_text(encoding="utf-8")
            self.assertIn(f'id="{edition}"', page)
        for slug in set(re.findall(r'href="series/([a-z0-9-]+)/"', html)):
            self.assertTrue((ROOT / "docs" / "series" / slug / "index.html").exists(), slug)

    def test_an_edition_ending_on_the_review_day_stays(self) -> None:
        edition = lambda year: {"id": f"x-{year}", "series": "X", "year": year, "short_title": f"X {year}",
                                "conference_start": f"{year}-05-01", "conference_end": f"{year}-05-03", "deadlines": []}
        both = [edition(2026), edition(2027)]
        self.assertEqual([c["id"] for c in listed_editions(both, date(2026, 5, 3))], ["x-2026", "x-2027"])
        self.assertEqual([c["id"] for c in listed_editions(both, date(2026, 5, 4))], ["x-2027"])
        self.assertEqual([c["id"] for c in listed_editions(both, date(2027, 6, 1))], ["x-2027"])


if __name__ == "__main__":
    unittest.main()
