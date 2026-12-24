import re
import unittest
from pathlib import Path

DOCS = Path(__file__).resolve().parents[1] / 'docs'


class VisitCounterTests(unittest.TestCase):
    """ADR-071: a cookie-free counter on every page, and no Google tag on any."""

    def test_no_page_loads_a_google_tag(self):
        for path in [DOCS / 'index.html', *DOCS.glob('series/*/index.html'), DOCS / 'static/series.js']:
            with self.subTest(path=path.relative_to(DOCS)):
                self.assertNotRegex(path.read_text(encoding='utf-8'), r'googletagmanager|google-analytics|gtag\(|GTM-')

    def test_every_page_counts_visits_once(self):
        address = 'https://venue-radar.goatcounter.com/count'
        self.assertEqual((DOCS / 'index.html').read_text(encoding='utf-8').count(address), 1)
        self.assertEqual((DOCS / 'static/series.js').read_text(encoding='utf-8').count(address), 1)
        for path in DOCS.glob('series/*/index.html'):
            self.assertEqual(len(re.findall(r'static/series[.]js', path.read_text(encoding='utf-8'))), 1, path)


if __name__ == '__main__':
    unittest.main()
