import sys
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

from build_changes import changes_feed, describe_change
from build_ics import REUSE_NOTE
from deadline_changes import load_changes, moved_from, validate_changes
from record_changes import detect, missing
from validate import load_conferences


def edition(*deadlines, confidence='confirmed', identity='demo-2027'):
    return {'id': identity, 'series': 'DEMO', 'short_title': 'DEMO 2027', 'website': 'https://demo.org/',
            'confidence': confidence, 'deadlines': [
                {'type': kind, 'label': 'Paper', 'datetime': f'{day}T23:59:00-12:00', **extra} for kind, day, extra in deadlines]}


class DetectTests(unittest.TestCase):
    """ADR-072: which edits count as a change."""

    def kinds(self, before, after):
        return [(c['kind'], c.get('from'), c['to']) for c in detect([before], [after], '2026-12-24')]

    def test_moved_published_and_new_route(self):
        old = edition(('full_paper', '2027-01-10', {}))
        self.assertEqual(self.kinds(old, edition(('full_paper', '2027-01-17', {}))), [('moved', '2027-01-10', '2027-01-17')])
        guess = edition(('full_paper', '2027-01-10', {'confidence': 'estimated'}))
        self.assertEqual(self.kinds(guess, edition(('full_paper', '2027-01-10', {}))), [('published', '2027-01-10', '2027-01-10')])
        self.assertEqual(self.kinds(edition(), old), [('published', None, '2027-01-10')])

    def test_edits_that_are_not_changes(self):
        old = edition(('full_paper', '2027-01-10', {}))
        self.assertEqual(self.kinds(old, old), [])
        self.assertEqual(self.kinds(old, edition(('full_paper', '2027-02-10', {'confidence': 'estimated'}))), [])
        self.assertEqual(self.kinds(old, edition(('full_paper', '2027-01-10', {}), ('camera_ready', '2027-05-01', {}))), [])
        self.assertEqual(detect([], [old], '2026-12-24'), [], 'A new edition is an addition')

    def test_one_of_two_routes_of_a_type_moves(self):
        old = edition(('full_paper', '2027-01-10', {}), ('full_paper', '2027-06-10', {}))
        new = edition(('full_paper', '2027-01-10', {}), ('full_paper', '2027-06-20', {}))
        self.assertEqual(self.kinds(old, new), [('moved', '2027-06-10', '2027-06-20')])

    def test_logged_changes_are_not_missing(self):
        found = detect([edition(('full_paper', '2027-01-10', {}))], [edition(('full_paper', '2027-01-17', {}))], '2026-12-24')
        self.assertEqual(missing(found, []), found)
        self.assertEqual(missing(found, found), [])


class LogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.changes, cls.conferences = load_changes(), load_conferences()

    def test_log_is_valid_and_bad_entries_are_named(self):
        self.assertTrue(self.changes)
        self.assertEqual(validate_changes(self.changes, self.conferences), [])
        bad = {**self.changes[0], 'edition': 'nope-2027', 'kind': 'extended'}
        errors = ' '.join(validate_changes([bad], self.conferences))
        self.assertIn("unknown edition 'nope-2027'", errors)
        self.assertIn('kind must be', errors)

    def test_corrections_stay_out_of_public_output(self):
        entry = next(c for c in self.changes if c['kind'] == 'moved')
        correction = {**entry, 'kind': 'correction'}
        self.assertEqual(moved_from([correction]), {})
        self.assertNotIn('<entry>', changes_feed([correction], self.conferences))

    def test_wording(self):
        base = {'from': '2027-01-10', 'to': '2027-01-17'}
        self.assertEqual(describe_change({**base, 'kind': 'moved'}), 'January 17, 2027. Moved from January 10, 2027')
        self.assertEqual(describe_change({**base, 'kind': 'published'}), 'January 17, 2027. Published, our estimate was January 10, 2027')
        self.assertEqual(describe_change({'kind': 'published', 'from': '2027-01-17', 'to': '2027-01-17'}), 'January 17, 2027. Published, same as our estimate')
        self.assertEqual(describe_change({'kind': 'published', 'to': '2027-01-17'}), 'January 17, 2027. Newly published')

    def test_published_feed_and_pages(self):
        feed = (ROOT / 'docs/changes.xml').read_text(encoding='utf-8')
        self.assertEqual(feed, changes_feed(self.changes, self.conferences))
        atom = '{http://www.w3.org/2005/Atom}'
        self.assertEqual(ET.fromstring(feed).findtext(f'{atom}rights'), REUSE_NOTE)
        ids = [node.text for node in ET.fromstring(feed).iter(f'{atom}id')]
        self.assertEqual(len(ids), len(set(ids)))
        # An entry id must survive later log entries, or readers show it again.
        self.assertIn('tag:gon-uri.github.io,2026:venue-radar/changes/rldm-2027/2026-12-22', ids)
        page = (ROOT / 'docs/changes/index.html').read_text(encoding='utf-8')
        self.assertIn('<strong>January 27, 2027</strong>. Moved from January 20, 2027', page)
        self.assertIn('Moved from January 20, 2027', (ROOT / 'docs/series/rldm/index.html').read_text(encoding='utf-8'))
        main = (ROOT / 'docs/index.html').read_text(encoding='utf-8')
        self.assertIn('data-moved>Moved from January 20, 2027</span>', main)
        self.assertIn('href="changes/"', main)


if __name__ == '__main__':
    unittest.main()
