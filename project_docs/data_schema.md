# Conference Data Reference

Reviewed against the implementation: 2026-10-29.

The validators in `scripts/validate.py`, `scripts/catalog_metadata.py` and
`scripts/conference_scopes.py` are the executable contract. This guide explains
how to author correct data, including editorial rules stricter than validation.
It does not replace [the addition checklist](adding_conferences.md) or
[the refresh workflow](data_maintenance.md).

## Editions And Series

`data/conferences.yml` is a YAML list: one record per edition, not per deadline.
The exact `series` string joins families, scopes, ranks and rates. A new annual
edition gets a new `id` and year while retaining its series identity. Keep past
editions; do not overwrite last year's record with next year's dates.

### Required Edition Fields

| Field | Authoring rule |
| --- | --- |
| `id` | Unique lowercase letters/numbers/hyphens, normally series slug plus year. Immutable once published. |
| `series` | Stable exact series key, reused in all series-level mappings. |
| `year` | Integer identifying the edition, even if submission happens in the preceding year. |
| `title` | Full official conference name. |
| `short_title` | Display acronym/name plus edition year. |
| `website` | Official edition/organizer URL. |
| `conference_start`, `conference_end` | ISO dates, with end on/after start. Dates are required; `TBA`/null is not valid here. |
| `topics` | One to four distinct central leaves from `data/topics.yml`; the cap is not a target. |
| `size` | `S`, `M`, `L`, `XL` or `XXL`; qualitative scale, not an attendance guarantee. |
| `submission_type` | Descriptive text about contribution/publication format, not the status/actionability switch. |
| `deadlines` | List of milestone mappings; `[]` is valid when no reliable submission date is known. |
| `last_checked` | ISO date of actual source review, not merely the edit/build date. |
| `confidence` | Meeting-date evidence; use `confirmed` or `estimated` for new ordinary records. |

### Recommended Edition Fields

| Field | Authoring rule |
| --- | --- |
| `cfp_url`, `source_urls` | Direct CFP/date/source pages. Every new record should have evidence; confirmed meeting dates require a nonempty `source_urls` list. |
| `location` | Clear city/country string, or `To be announced`; add its exact alias to `data/cities.yml` when confirmed. |
| `mode` | Existing conventions: `in-person`, `hybrid`, `online`. Online meetings do not enter the map. |
| `timezone` | IANA meeting-location zone, not a replacement for each deadline's explicit UTC offset. |
| `relevance` | Optional `high`, `medium`, `low` or `watch`; not an acceptance prediction. |
| `notes` | Evidence conflicts, estimation basis, special eligibility, scope/publication caveats and size basis. |
| `continues` | Optional list of other exact series this edition succeeds (e.g. ASLI 2027 continues ASRU and SLT). Links their latest editions to it; ranks and families are not inherited (ADR-046). |

The schema also accepts legacy `announced_no_deadlines`, `not_yet_announced`
and `stale` meeting states. Do not bulk-normalize existing records. Prefer a
confirmed meeting plus `deadlines: []` for a known meeting with an unknown call;
this avoids conflating meeting certainty with submission evidence.

If no next meeting date or defensible recurrence proxy exists, keep the latest
verified historical edition and document the missing next announcement. Do not
invent dates just to satisfy the required fields or make a row appear upcoming.

## Milestone Fields

| Field | Requirement and meaning |
| --- | --- |
| `type` | Required unique stable type within this edition; its slug forms the event UID. Actionability requires a supported type below. |
| `label` | Required human-readable track/action, distinguishing abstracts, papers and production steps. |
| `short_label` | Optional name for the one-line list, at most 34 characters without brackets ("Full paper"). Needed only when the name made from `label` is too long, unclear or drops a limit such as "members only"; `validate.py` says so (ADR-080). Only the list shows it: the feeds and `conferences.json` keep `label`. |
| `datetime` | Required ISO datetime. Author new cutoffs with an explicit UTC offset; do not rely on the execution machine's zone. |
| `source_url` | Direct supporting page. Required by validation for confirmed editions; supply it for every new milestone, including estimates. |
| `confidence` | Optional `confirmed`/`estimated` override; otherwise inherits the edition's confidence. |
| `time_precision` | Optional `exact` (default) or `date` for a known day with an unknown cutoff hour. |
| `gate_for` | Exact type of another, later supported submission in this edition; only when that earlier step is mandatory. |
| `opens_at` | Published opening datetime for this action, with offset and supporting evidence; never a guessed opening. |
| `open_observed_on` | ISO day when this action's live submission portal was actually verified open. |
| `cutoff_note` | Optional, at most 200 characters, only when official sources state conflicting cutoffs. `datetime` then holds the earliest stated instant. The page shows an asterisk and the note; ICS adds it to the description. |

Quote dates/datetimes in YAML for consistency. Use `-12:00` only for explicit
Anywhere on Earth evidence or a documented provisional assumption, not as the
default for every exact cutoff. When official sources state conflicting
cutoffs (for example "Pacific Time (GMT-8)" in a PDT month, or two pages with
different hours), store the earliest stated instant and explain the conflict in
`cutoff_note` (ADR-040); keep longer evidence in `notes`. Never convert silently.

### Four Independent Questions

1. Is the meeting timing confirmed? Set edition `confidence` from meeting evidence.
2. Is this deadline date confirmed? Override the milestone confidence when it
   differs, including a confirmed call on an otherwise estimated meeting.
3. Is its cutoff hour known? For a known day without an hour, use
   `time_precision: date` and a documented provisional end-of-day datetime.
   The list says "no hour given" and counts whole days; ICS exports an all-day event (a known hour
   exports the hour that ends at the cutoff, ADR-076). When that
   datetime is 23:59 AoE and the host city's `tz` (or a real edition
   `timezone`) is known, the countdown and closing use 23:59 in that zone on
   the same day, which is never later than AoE (ADR-040).
4. Is this action's portal known to be open? Record `opens_at` only for an exact
   published opening, or `open_observed_on` after checking the live portal.
   If only an opening day is published, retain it in notes until its precise
   time or actual opening can be verified; do not fabricate midnight.

Estimated dates stay estimated even with exact-looking timestamps, and calendars
show them as a whole day (ADR-078). Do not
mark a known deadline day estimated just because its hour is unknown.

### Supported New-Contribution Types

Only the following `SUBMISSION_TYPES` in `scripts/validate.py` can become
terminal new-contribution opportunities:

```text
full_paper regular_paper short_paper workshop_paper special_session_paper
abstract late_abstract extended_abstract poster
journal_paper discussion_paper resource_paper
```

The contribution must actually be available to fresh submissions. Restricted
invited revisions, paper updates, ARR commitments, camera-ready uploads,
notifications, registration/payment and workshop/minisymposium proposals use
descriptive schedule-only types. A real workshop *paper* can be actionable;
organizing a workshop is not the same thing. A `poster` means a new poster
contribution, not uploading artwork for an already accepted presentation.

Important: validation permits custom type strings for schedule details, but
the website will not recognize `main_full_paper` or `full_paper_round_3` as a
submission merely because its name contains "paper". Types must be unique
within an edition, including after slug normalization. Use an appropriate
existing supported type for each independent route. If the current vocabulary
cannot represent a call faithfully, seek a scoped schema/UI decision and tests;
do not silently use an unsupported custom type or redefine a published type.

### Mandatory Gates And Independent Tracks

An abstract required before a paper needs `gate_for: full_paper` (or its exact
supported target type). Its date must precede the target. The gate is not a
separate terminal opportunity: once it expires, fresh submissions to that
route close even if the paper deadline remains ahead. An estimated gate expires
after its extra days (ADR-078).

An independent presentation abstract or alternate paper track has no
`gate_for` unless it genuinely gates another contribution. Do not link an
optional abstract to the main paper. Keep independent tracks distinct, as in
AAMAS main/Blue Sky or WACV rounds. With multiple mandatory steps, each points
directly to the terminal route; the display uses the earliest required action.
Put opening evidence on that action, not only on its eventual paper deadline.

## Public Status Contract

Status, countdown and collapsed milestone use the same next eligible route
and required author action. See ADR-032 and the browser route fixtures. A row
shows a tag only for exceptions (ADR-073); the opened row states whether the
deadline is confirmed and whether the submission site is open.

| Evidence | Tag in the row | Listed by default? |
| --- | --- | --- |
| Confirmed future action, opening verified | Green `Open now` | Yes |
| Confirmed action, explicit future opening | Green `Opens <date>` | Yes |
| Confirmed action, opening unverified | No tag | Yes |
| Estimated action or mandatory eligibility | No tag; a ring, "Around May 4" and its likely weeks (ADR-080) | Yes |
| Estimated action less than a week away, or passed at most 14 days ago, before the meeting | No tag; `any day`, and "Expected by Apr 28" once the day has passed (ADR-078) | Yes |
| Published mandatory step passed, its paper still ahead and at most 31 days after it | `Registered papers only`; counts down to the paper (ADR-080) | Yes, but not counted as open |
| Main paper tracks closed, another track open | `Main papers closed` beside the open track's step (ADR-080) | Yes |
| Only expired/blocked supported routes | No tag; Time left says `Closed` | No |
| No supported submission deadline recorded | Grey `Deadline unannounced`; no submission countdown | No |

Opening dates, organizer proposals and production deadlines remain expanded
schedule details, never submission countdown targets. Closed/unannounced rows
retain their next chronological schedule milestone when showing all. At
conference start the edition leaves Upcoming Deadlines and joins the separate
ongoing/past conference section. The client re-evaluates these states each minute.

Abstract-only formats remain documented in `submission_type`, labels, notes
and evidence documents. An abstract book is not a full-paper proceedings claim.
The archival option tag and filter (ADR-047) are the only approved publication
UI: one sourced value per series in `data/archival_options.yml`, never inferred
from `submission_type`. Do not add other publication columns, badges or status
behavior without approval.

## Companion Files And Stable Identity

- `topic_families.yml`: each family also needs a short `chip` name (at most 18
  characters) shown in the filter bar and in the radar (ADR-049, ADR-083). A topic
  whose label has more than 20 characters needs a name of at most 20 under `short:`,
  for the radar's rows; the full label is its tip.
- `conference_families.yml`: mandatory one-to-three central family IDs per exact
  series, not inferred from the presence of a generic ML leaf.
- `conference_scopes.yml`: optional sourced profile, zero-to-six additional
  leaves and at most 1,200 characters of characteristic prose. New series should
  receive a reviewed profile where evidence exists; absent is better than guessed.
  See [the exact five-field schema](conference_scopes.md).
- `cities.yml`: exact location aliases, approximate city centers and a valid
  IANA `tz` per city (used for day-only cutoffs and, via `city_region()`, the
  map index region; validation names any zone without a region); distinguish different cities
  sharing a name. Confirmed/announced, mapped, non-online future
  meetings appear on the map; estimated dates do not.
- `archival_options.yml` (ADR-047): under `options`, one entry per exact
  series with `archival` (quoted `"yes"`/`"no"`; bare yes/no would load as
  booleans), `estimated`, `track`, HTTPS `source_url`, `source_year` (edition
  whose call was read, 2015 to the latest tracked edition) and `checked` (not
  in the future), plus optional `venue` and `note`. A row shows "(est.)" when
  `estimated` is true or `source_year` is earlier than its own edition year.
  Yes requires a fresh-submission track published in the conference's own
  proceedings or journal; citable abstract volumes do not count (owner,
  2026-11-05). Absent means Not checked yet, never No.
- `paper_facts.yml` (ADR-075): under `facts`, one entry per edition ID with
  `applies_to` (the submission it covers, at most 40 characters), `checked`,
  and any of `length` (free text, at most 70 characters), `review`
  (`double-blind`, `single-blind`, `author's choice`, `open`), `preprints` and
  `dual` (`allowed`, `allowed, with limits`, `not allowed`). Each rule has a
  `value` and an HTTPS `source_url`; "with limits" also needs a `note` (at most
  90 characters). Use only that edition's pages or a policy they link as
  applying. Leave out what is not stated.
- `icore_rankings.yml`: release, review date, official source and exact-series
  `rank`/`portal_id` mapping. `ccf_rankings.yml` additionally separates catalog
  PDF/page evidence from its official navigation `page_url`.
- `acceptance_rates.yml`: historical `year`, `track`, HTTPS source and `percent`
  on a 0-100 scale; use `approximate` for rough published evidence. Qualitative-only
  entries require a supported `band` and sourced `basis`. Missing stays Unknown;
  neither ranks nor abstract acceptance are proxies for full-paper selectivity.
- `metadata.yml`: `last_updated` is a dataset-review date, not a build timestamp.
  Update it before generating reviewed data, not for a documentation-only change.

UIDs are `<id>-conference@scientific-conference-calendar` and
`<id>-deadline-<type-slug>@scientific-conference-calendar`. Correct dates, labels
and sources in place; preserve IDs/types and the historical namespace after
rebrands. Topic feeds use stable leaf slugs; series feeds (`docs/series/`) use
the slug of the exact `series` key, so changing a series key moves its feed. A genuinely new route needs its own
unique type; changing a type is an identity migration, not cosmetic cleanup.

CI's identity check (`scripts/check_identity.py`) fails when a published event
UID or edition ID disappears from every feed. A past edition leaving the
combined feeds is not a removal: its own feed keeps its events (ADR-053). An intentional, reviewed removal needs an entry
(`id`, `reason`, ISO `date`) in `data/retired_identities.yml`; a retired edition
ID also covers its generated UIDs. Never reuse a retired ID.
