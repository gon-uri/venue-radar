import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_site import _region, _short_dates, _short_place, _where_when


class WhereAndWhenTests(unittest.TestCase):
    """ADR-069, ADR-080: meeting dates, host city and region on Upcoming Deadlines."""

    def test_short_dates(self) -> None:
        self.assertEqual(_short_dates("2027-07-13", "2027-07-17"), "Jul 13–17, 2027")
        self.assertEqual(_short_dates("2027-07-31", "2027-08-05"), "Jul 31–Aug 5, 2027")
        self.assertEqual(_short_dates("2027-05-04", "2027-05-04"), "May 4, 2027")
        self.assertEqual(_short_dates("2027-12-30", "2028-01-02"), "Dec 30, 2027–Jan 2, 2028")

    def test_unknown_places_and_estimated_dates_say_so(self) -> None:
        base = {"short_title": "ICML 2027", "conference_start": "2027-07-13", "conference_end": "2027-07-17"}
        known = _where_when({**base, "location": "Atlanta, Georgia, USA", "confidence": "confirmed"})
        # Dates first. ADR-073: the year shows only when the name does not already give it.
        self.assertIn('<span class="when">Jul&nbsp;13–17</span> <span class="where">Atlanta, GA, USA</span>', known)
        self.assertNotIn("(est.)", known)
        unnamed = _where_when({**base, "short_title": "ICML", "location": "Lisbon, Portugal", "confidence": "confirmed"})
        self.assertIn('<span class="when">Jul&nbsp;13–17, 2027</span> <span class="where">Lisbon, Portugal</span>', unnamed)
        unknown = _where_when({**base, "location": "To be announced", "confidence": "estimated"})
        self.assertRegex(unknown, r'17 <span class="milestone-estimate"[^>]*>\(est\.\)</span></span> <span class="where">No place yet</span>')

    def test_short_places(self) -> None:
        for stored, shown in {
            "Kyoto, Japan": "Kyoto, Japan",
            "Singapore": "Singapore",
            "Oxford, United Kingdom": "Oxford, UK",
            "New York, New York, USA": "New York, NY, USA",
            "Washington, DC, USA": "Washington, DC, USA",
            "Montreal, Quebec, Canada": "Montreal, Canada",  # only the United States keep the state
            "Providence, USA (Brown University) and Nyborg, Denmark": "Providence, USA + Nyborg, Denmark",
            "Europe (city to be announced)": "Europe, no city yet",
            "Mexico or Central America; city to be announced": "Mexico or Central America, no city yet",
            "To be announced": "No place yet", "TBD": "No place yet", "": "No place yet",
        }.items():
            with self.subTest(stored=stored):
                self.assertEqual(_short_place(stored), shown)

    def test_regions_come_from_known_host_cities(self) -> None:
        self.assertEqual(_region({"location": "Tokyo, Japan"}), "Asia")
        self.assertEqual(_region({"location": "To be announced"}), "")


if __name__ == "__main__":
    unittest.main()
