import json
import re
import sys
import tempfile
import unittest
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from build_ics import CONTENT_LICENSE_URL, CREDIT, SITE_URL, series_groups
from build_series import build_series, describe
from validate import load_conferences


class Page(HTMLParser):
    def __init__(self, text: str) -> None:
        super().__init__()
        self.links: list[str] = []
        self.ids: list[str] = []
        self.feed(text)

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        self.links += [values[key] for key in ("href", "src") if values.get(key)]
        if values.get("id") and tag == "section":
            self.ids.append(values["id"])


class SeriesPageTests(unittest.TestCase):
    """ADR-070: every series has a complete static page."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.folder = tempfile.TemporaryDirectory()
        cls.root = Path(cls.folder.name)
        cls.outputs = build_series(cls.root)
        cls.groups = series_groups(load_conferences())
        cls.pages = {slug: (cls.root / "series" / slug / "index.html").read_text(encoding="utf-8") for slug in cls.groups}

    @classmethod
    def tearDownClass(cls) -> None:
        cls.folder.cleanup()

    def test_each_page_lists_every_edition_once_with_all_its_dates(self) -> None:
        for slug, group in self.groups.items():
            page = Page(self.pages[slug])
            with self.subTest(series=slug):
                self.assertCountEqual(page.ids, [c["id"] for c in group["conferences"]])
                steps = sum(len(c["deadlines"]) + sum(bool(d.get("opens_at")) for d in c["deadlines"]) + 1
                            for c in group["conferences"])
                self.assertEqual(self.pages[slug].count("data-instant="), steps)

    def test_every_page_credits_venue_radar_and_links_the_licence(self) -> None:
        changes = (self.root / "changes" / "index.html").read_text(encoding="utf-8")
        for slug, text in {**self.pages, "changes": changes}.items():
            with self.subTest(page=slug):
                self.assertEqual(text.count(f'credit to {CREDIT}: <a rel="license" href="{CONTENT_LICENSE_URL}">'), 1)

    def test_relative_links_reach_generated_files(self) -> None:
        for slug, text in self.pages.items():
            for link in Page(text).links:
                if re.match(r"(https?|webcal|data):", link):
                    continue
                path = (self.root / "series" / slug / link.split("#")[0].split("?")[0]).resolve()
                inside = path.relative_to(self.root.resolve())
                with self.subTest(series=slug, link=link):
                    if path.suffix == ".ics":
                        self.assertTrue((ROOT / "docs" / inside).exists())
                    elif inside != Path("."):
                        self.assertTrue(path.exists())

    def test_titles_and_descriptions_are_unique_and_canonical_urls_match(self) -> None:
        heads = {}
        for slug, text in self.pages.items():
            title = re.search(r"<title>(.*?)</title>", text).group(1)
            description = re.search(r'<meta name="description" content="(.*?)">', text).group(1)
            self.assertNotIn(title, heads)
            self.assertNotIn("to be announced", description)
            heads[title] = description
            self.assertIn(f'<link rel="canonical" href="{SITE_URL}series/{slug}/">', text)
        self.assertEqual(len(set(heads.values())), len(heads))

    def test_event_data_only_describes_confirmed_meetings(self) -> None:
        by_name = {f"{c['short_title']}: {c['title']}": c for c in load_conferences()}
        found = 0
        for text in self.pages.values():
            for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', text):
                event = json.loads(block)
                conference = by_name[event["name"]]
                self.assertNotIn(conference["confidence"], {"estimated", "not_yet_announced", "stale"})
                self.assertEqual(event["startDate"], str(conference["conference_start"]))
                found += 1
        self.assertGreater(found, 50)

    def test_sitemap_lists_the_calendar_and_every_series(self) -> None:
        tree = ElementTree.parse(self.root / "sitemap.xml")
        urls = [node.text for node in tree.iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
        self.assertCountEqual(urls, [SITE_URL, f"{SITE_URL}changes/", *(f"{SITE_URL}series/{slug}/" for slug in self.groups)])

    def test_a_replaced_series_links_to_its_successor(self) -> None:
        self.assertRegex(self.pages["asru"], r'It continues as <a href="../[a-z-]+/">ASLI 2027</a>')

    def test_descriptions_never_present_an_estimate_as_fact(self) -> None:
        edition = {"short_title": "X 2027", "conference_start": "2027-05-01", "conference_end": "2027-05-03",
                   "location": "To be announced", "confidence": "estimated",
                   "deadlines": [{"type": "full_paper", "label": "Paper", "datetime": "2027-01-10T23:59:00-12:00"}]}
        self.assertEqual(describe("X", edition, past=False),
                         "X 2027 is expected around May 1-3, 2027 (estimated). Submission deadline: January 10, 2027 (estimated). "
                         "All X dates, past editions, ranks and calendar feed.")


if __name__ == "__main__":
    unittest.main()
