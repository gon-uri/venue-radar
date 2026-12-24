import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_site import _region, _short_dates, _where_when


class WhereAndWhenTests(unittest.TestCase):
    """ADR-069: host city, meeting dates and region on Upcoming Deadlines."""

    def test_short_dates(self) -> None:
        self.assertEqual(_short_dates("2027-07-13", "2027-07-17"), "Jul 13–17, 2027")
        self.assertEqual(_short_dates("2027-07-31", "2027-08-05"), "Jul 31–Aug 5, 2027")
        self.assertEqual(_short_dates("2027-05-04", "2027-05-04"), "May 4, 2027")
        self.assertEqual(_short_dates("2027-12-30", "2028-01-02"), "Dec 30, 2027–Jan 2, 2028")

    def test_unknown_places_and_estimated_dates_say_so(self) -> None:
        base = {"short_title": "ICML 2027", "conference_start": "2027-07-13", "conference_end": "2027-07-17"}
        known = _where_when({**base, "location": "Lisbon, Portugal", "confidence": "confirmed"})
        self.assertIn('<span class="where">Lisbon, Portugal</span>', known)
        self.assertNotIn("(est.)", known)
        # ADR-073: the year shows only when the name does not already give it.
        self.assertIn("Jul&nbsp;13–17<", known)
        unnamed = _where_when({**base, "short_title": "ICML", "location": "Lisbon, Portugal", "confidence": "confirmed"})
        self.assertIn("Jul&nbsp;13–17, 2027", unnamed)
        unknown = _where_when({**base, "location": "To be announced", "confidence": "estimated"})
        self.assertIn("Location to be announced", unknown)
        self.assertIn("(est.)", unknown)

    def test_regions_come_from_known_host_cities(self) -> None:
        self.assertEqual(_region({"location": "Tokyo, Japan"}), "Asia")
        self.assertEqual(_region({"location": "To be announced"}), "")


if __name__ == "__main__":
    unittest.main()
