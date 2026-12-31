import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from archival_options import archival_value, load_archival_options
from catalog_metadata import CITIES_PATH, load_mapping, map_events
from validate import load_conferences


class DecemberReviewTests(unittest.TestCase):
    """Official-source corrections reviewed on 2026-12-06."""

    @classmethod
    def setUpClass(cls):
        cls.conferences = load_conferences()
        cls.records = {item["id"]: item for item in cls.conferences}

    def deadlines(self, edition):
        return {item["type"]: item for item in self.records[edition]["deadlines"]}

    def test_nice_extension_does_not_invent_an_exact_decision_day(self):
        deadlines = self.deadlines("nice-2027")
        self.assertEqual(deadlines["regular_paper"]["datetime"], "2026-12-01T23:59:00-12:00")
        self.assertIn("niceworkshop.org", deadlines["regular_paper"]["source_url"])
        decision = deadlines["notification"]
        self.assertEqual(decision["datetime"][:10], "2027-01-09")
        self.assertEqual(decision["confidence"], "estimated")
        self.assertEqual(decision["time_precision"], "date")
        self.assertIn("early January", decision["label"])
        self.assertNotIn("open_observed_on", deadlines["late_abstract"])

    def test_mlhc_published_days_do_not_imply_a_clock_or_open_portal(self):
        deadlines = self.deadlines("mlhc-2027")
        for kind, day in (("full_paper", "2027-04-16"), ("notification", "2027-07-02")):
            item = deadlines[kind]
            self.assertEqual(item["datetime"][:10], day)
            self.assertEqual(item["confidence"], "confirmed")
            self.assertEqual(item["time_precision"], "date")
            self.assertNotIn("opens_at", item)
            self.assertNotIn("open_observed_on", item)

    def test_sfn_independent_abstract_routes_have_different_precision(self):
        deadlines = self.deadlines("sfn-neuroscience-2027")
        regular, late = deadlines["abstract"], deadlines["late_abstract"]
        self.assertEqual(regular["datetime"], "2027-05-25T17:00:00-04:00")
        self.assertNotEqual(regular.get("time_precision"), "date")
        self.assertEqual(late["datetime"][:10], "2027-08-12")
        self.assertEqual(late["time_precision"], "date")
        for item in (regular, late):
            self.assertEqual(item["confidence"], "confirmed")
            self.assertNotIn("gate_for", item)
            self.assertNotIn("opens_at", item)
            self.assertNotIn("open_observed_on", item)
            self.assertIn("neuroscience-2027/general-information", item["source_url"])

    def test_confirmed_meetings_enter_map_but_unknown_days_do_not(self):
        mapped = {item["id"] for item in map_events(self.conferences, load_mapping(CITIES_PATH))}
        self.assertTrue({"chil-2027", "biosig-2027"} <= mapped)
        # IVA 2027 published its days (read 2026-12-31).
        self.assertIn("iva-2027", mapped)
        self.assertNotIn("dynamics-days-europe-2027", mapped)
        self.assertEqual(self.records["biosig-2027"]["location"], "Darmstadt, Germany")
        self.assertEqual(self.deadlines("chil-2027")["doctoral_symposium"]["confidence"], "estimated")

    def test_biosig_dates_do_not_guarantee_xplore_approval(self):
        deadlines = self.deadlines("biosig-2027")
        for kind, day in (("full_paper", "2027-07-15"), ("notification", "2027-09-15"),
                          ("camera_ready", "2027-10-15")):
            self.assertEqual(deadlines[kind]["datetime"][:10], day)
            self.assertEqual(deadlines[kind]["time_precision"], "date")
            self.assertEqual(deadlines[kind]["confidence"], "confirmed")
            self.assertIn("BIOSIG2027/", deadlines[kind]["source_url"])
        value = archival_value(load_archival_options()["BIOSIG"], 2027)
        self.assertEqual(value, {"archival": True, "estimated": True})

    def test_isbi_workshop_papers_are_not_main_track_final_uploads(self):
        deadlines = self.deadlines("isbi-2027")
        workshop = deadlines["workshop_paper"]
        self.assertEqual(workshop["datetime"], "2027-01-26T23:59:00-05:00")
        self.assertEqual(deadlines["camera_ready"]["datetime"], workshop["datetime"])
        self.assertIn("individual workshop", workshop["label"])
        self.assertNotIn("gate_for", workshop)
        self.assertNotIn("open_observed_on", workshop)

    def test_new_rates_keep_their_main_track_denominators(self):
        import yaml

        rates = yaml.safe_load((ROOT / "data/acceptance_rates.yml").read_text())["rates"]
        self.assertEqual((rates["NeurIPS"]["year"], rates["NeurIPS"]["percent"]), (2026, 25.7))
        self.assertIn("30,709 valid", rates["NeurIPS"]["track"])
        self.assertEqual((rates["ICML"]["year"], rates["ICML"]["percent"]), (2026, 26.57))
        self.assertIn("24,661 submissions", rates["ICML"]["track"])
        # A future edition's reported outcome is documented, not relabelled
        # as a completed-year historical rate to bypass the schema.
        self.assertEqual(rates["EACL"]["year"], 2024)


if __name__ == "__main__":
    unittest.main()
