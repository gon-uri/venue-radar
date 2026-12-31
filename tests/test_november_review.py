import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

from validate import SUBMISSION_TYPES, load_conferences


class NovemberReviewTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.records = {item['id']: item for item in load_conferences()}

    def test_icml_meeting_confirmation_does_not_promote_submission_proxies(self):
        item = self.records['icml-2027']
        self.assertEqual(item['location'], 'Rio de Janeiro, Brazil')
        self.assertEqual((item['conference_start'], item['conference_end']),
                         ('2027-07-31', '2027-08-06'))
        self.assertEqual(item['confidence'], 'confirmed')
        # The 2027 calls confirm the paper routes (read 2026-11-14) and the
        # workshop applications (read 2026-12-31).
        deadlines = {d['type']: d for d in item['deadlines']}
        self.assertEqual(deadlines['abstract']['datetime'], '2027-01-14T23:59:00-12:00')
        self.assertEqual(deadlines['full_paper']['datetime'], '2027-01-22T23:59:00-12:00')
        for kind in ('abstract', 'full_paper'):
            self.assertEqual(deadlines[kind].get('confidence', item['confidence']), 'confirmed')
        # The decision date is on the 2027 Dates page (read 2026-11-18).
        self.assertEqual(deadlines['notification']['datetime'][:10], '2027-05-03')
        self.assertNotIn('confidence', deadlines['notification'])
        self.assertEqual(deadlines['workshop']['datetime'], '2027-01-29T23:59:00-12:00')
        self.assertIn('2027/CallForWorkshops', deadlines['workshop']['source_url'])

    def test_ner_uses_the_submission_forms_clock_not_the_stale_template(self):
        deadlines = {d['type']: d for d in self.records['ieee-ner-2027']['deadlines']}
        # The official OpenReview forms (read 2026-12-31) state UTC cutoffs.
        for kind, cutoff in [('full_paper', '2027-03-15T23:59:00Z'), ('abstract', '2027-06-02T21:59:00Z')]:
            deadline = deadlines[kind]
            self.assertEqual(deadline['datetime'], cutoff)
            self.assertNotIn('time_precision', deadline)
            self.assertNotIn('confidence', deadline)
            self.assertIn('openreview.net/group?id=IEEE.org/EMBS/NER/2027', deadline['source_url'])
        self.assertNotIn('gate_for', deadlines['abstract'])

    def test_industry_papers_are_independent_of_expired_arr_submissions(self):
        for key, day in [('naacl-2027', '2026-11-13'), ('coling-2027', '2026-12-07')]:
            item = self.records[key]
            deadlines = {d['type']: d for d in item['deadlines']}
            industry = deadlines['regular_paper']
            self.assertIn(industry['type'], SUBMISSION_TYPES)
            self.assertEqual(industry['datetime'], f'{day}T23:59:00-12:00')
            self.assertIn('Industry-track', industry['label'])
            self.assertFalse(any(d.get('gate_for') == 'regular_paper' for d in item['deadlines']))
            self.assertEqual(deadlines['full_paper']['datetime'][:10], '2026-10-12')
            self.assertNotIn(deadlines['commitment']['type'], SUBMISSION_TYPES)
            self.assertNotIn('opens_at', industry)
            self.assertNotIn('open_observed_on', industry)

    def test_sigir_final_dates_follow_the_policies_page_and_open_form(self):
        item = self.records['sigir-2027']
        deadlines = {d['type']: d for d in item['deadlines']}
        self.assertEqual(deadlines['abstract']['gate_for'], 'full_paper')
        for kind, day in [('abstract', '2027-01-14'), ('full_paper', '2027-01-21'),
                          ('camera_ready', '2027-04-30')]:
            deadline = deadlines[kind]
            self.assertEqual(deadline['datetime'][:10], day)
            self.assertEqual(deadline['confidence'], 'confirmed')
            self.assertNotIn('Proposed', deadline['label'])
            # 11:59 pm AoE and the form's opening were published by 2026-12-31.
            self.assertEqual('opens_at' in deadline, kind != 'camera_ready')
            self.assertEqual(deadline['datetime'][10:], 'T23:59:00-12:00')
            self.assertNotIn('open_observed_on', deadline)


if __name__ == '__main__':
    unittest.main()
