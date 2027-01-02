# Implementation Status

Last synchronized: 2026-11-18. This is the current-state summary, not a release
history. Start with [the documentation index](README.md); technical history
remains in [decisions](decisions.md). Detailed local working notes follow the
[documentation policy](documentation_policy.md) and are not required to onboard.

## Current Snapshot

| Item | Current state |
| --- | --- |
| Repository | `gon-uri/venue-radar`; GitHub Pages publishes `main/docs`. |
| Website | https://gon-uri.github.io/venue-radar/ |
| Architecture | Reviewed YAML + Python generators + standalone static HTML/ICS; no backend or SQL database. |
| Catalog | 263 edition records across 176 distinct series (including ASLI 2027, the ASRU/SLT successor; ECC, ICASSP and CVPR 2028 added 2026-11-18). The 2026-10-31 related-venue additions brought 44 owner-approved series (60 records: 45 confirmed meetings, 15 estimated); earlier batches include 30 next editions added 2026-10-29, AIiH 2027, SD4H 2026 as TS4H's successor and ECC 2027. Website row counts refer to editions, not unique series. |
| Topics | Eight unchanged families; 43 controlled leaves; one-to-three central identities per series. |
| Detailed scopes | All 176 series have a reviewed profile (the last 51 added 2026-11-18); 12 rest on an earlier edition's call and stay queued. |
| Evidence maps | 83 direct ICORE 2026 ranks, 67 direct CCF 2026 ranks, 64 historical rate/qualitative-band entries. |
| Archival option | ADR-047 shipped 2026-11-05: 174 of 176 series have a sourced value (143 Yes, 31 No after CogSci became No on 2026-11-14; Dynamics Days CAC and ICCN not checked yet, neither with an open deadline). Row/card tag, one filter (`archival=1`) and a Format-line value in feeds. Evidence: `project_docs/archival_research/`. |
| Public feeds | 494 ICS files: four aggregates (including submissions-only), eight field, 43 leaf-topic, 263 edition and 176 series feeds. `calendar-all.ics` is 789,942 bytes (2027-01-02): since ADR-053 (2026-11-17) the combined and topic feeds leave out editions that ended before the dataset review date (64 of 263 on 2026-11-18), while edition and series feeds keep them. A test keeps every feed below 1 MB. |
| Review mirror | Retired on 2026-11-17 by the owner (ADR-052): the XLSX workbook and its export/sync scripts are deleted. YAML is the only data store; older entries below that mention the workbook are history. |
| Licensing | MIT code, CC BY 4.0 original content/artwork, preserved third-party notices. |

Counts are a dated catalog snapshot. Recompute them from canonical files after
additions, not from an older session entry or a filtered website screenshot.

## Implemented Behavior

- Two views: Upcoming Deadlines and Conferences & Map, with future editions
  ordered by meeting date and ongoing/past editions separately accessible.
- Status, countdown and collapsed milestone identify the same next eligible
  contribution action, including mandatory abstract/registration gates.
  Rows carry a tag only for exceptions (Open now, Opens <date>, Main papers
  closed, Registered papers only, Deadline unannounced, Non-archival); opened
  rows state the rest. Closed rows say Closed, not time until camera-ready.
  Expanded schedules retain other steps.
- Upcoming Deadlines lists the four eligible states and venues open to registered
  papers only (ADR-080); "Show N closed" adds the rest. Clear filters returns to that list, even when the panel is collapsed. See [the status contract](data_schema.md#public-status-contract).
- Shared topics, search, sizes, independent ICORE/CCF and acceptance filters
  affect both views/map. Whole families use central identities; individual
  leaves use curated main/additional topics. Tables keep four main tags.
- Historical rates have source/year/track context and five bands. Missing
  evidence remains Unknown; ranks are independent, not predicted acceptance.
- Confirmed/announced future, non-online meetings in known cities appear on an
  offline Leaflet/Natural Earth map. Estimates remain in tables, not the map.
  The map code loads when the map is first opened (ADR-079, 2027-01-02); the
  page is about 409 KB gzipped instead of 493.
- Every series has its own static page with all its editions, listed in
  `sitemap.xml`; the catalogue is public as `conferences.json` (ADR-070,
  2026-12-23). The main page keeps current editions plus the latest edition of
  a series with nothing upcoming; old links to moved editions redirect.
- Search matches word starts, common abbreviations, plurals and map regions, and
  suggests the closest word when nothing matches. Deadline rows show the host
  city and meeting dates under the name (ADR-069, 2026-12-22).
- The browser suite runs on a frozen catalogue and fails the Build workflow;
  `scripts/release_check.py` runs everything CI runs (ADR-069).
- An always-visible bar holds search, eight family chips and the archival chip. From
  761 to 1199 px the radar's rows take the place of the chips on Upcoming Deadlines
  (ADR-083).
  The remaining filters sit in "More filters", collapsed below 1200px unless a
  link uses them (ADR-049), and always open in the rail from 1200px (ADR-058). Compact mobile cards put the name and countdown
  on one row, with the status, archival tag and next step below, and a 44px
  chevron that expands More info. Expanded rows show the archival track and a
  closed "About this venue" toggle with the sourced scope summary (ADR-050).
  "Due within" buttons (30 days, 90 days, 6 months, Any) limit Upcoming
  Deadlines to submission steps due in that window, kept as `within=` in the
  link (ADR-051).
  Desktop tables keep their columns
  under a sticky header; Size moves into the opened row below 1440px. Disclosure state survives filters/tabs/resizing; no-JS keeps
  full metadata accessible. Mobile visual refinement is covered by ADR-035.
- Venue Radar branding is identity v2 (ADR-057, 2026-11-21): the SVG Ping tile
  mark and matching favicon, a Sora wordmark, Inter interface text and Geist
  Mono countdowns (embedded OFL fonts), one petrol-teal token scale, a dark
  theme on request (light by default, ADR-067), one set of marks with amber for the
  last seven days (ADR-080), neutral rank badges and one chevron disclosure style.
  A token contrast test and light/dark browser checks guard it. From 1200 px
  the filters form a sticky left rail beside the tables (ADR-058; phones and
  narrower screens keep the ADR-049 bar). Phase 3 (ADR-059) adds
  a "/" search shortcut, a light/dark theme
  toggle (ADR-067), a rail collapse button, a full-screen phone filter sheet and an
  optional Agenda layout; "About this venue" now shows under a phone card's
  More info. Fixes (ADR-060): cutoff notes show once below the schedule when a
  row is opened, ICORE/CCF badges use a green-to-orange scale, and table
  countdowns are larger. The map has a city index beside it, grouped by
  region with a filter box (ADR-061). Design review fixes (ADR-066): the rail
  stops above the footer, rows are top-aligned, tablet columns no longer split
  words, phone cards open the whole schedule, the agenda is evenly spaced, and
  Community links are buttons with comments that follow the theme. Deadline
  rows (ADR-068) open from anywhere on the row or a leading chevron into a
  full-width panel: a horizontal schedule timeline (a vertical line of dots on
  phones) above the venue facts, the submission rules and the links; the
  collapsed cell keeps one short milestone.
- Calmer rows (ADR-080, 2027-01-02): two lines per row, so a laptop shows 11 rows
  instead of 8. Time left counts whole days until the last week; an estimate reads
  "Around May 4 · Apr 13 – May 18" with a ring instead of an exact day with a tag;
  the reader's own time stands under the countdown for the next 31 days. A venue
  whose published first step has passed stays listed for registered papers, and
  venues whose main papers closed say so. 59 steps have a hand-written short name.
  An opened row shows its schedule across the full width with the time between two
  steps, and offers the edition's calendar file. Phone cards get the new texts and
  marks; their layout is a later step of the January review.
- Filters that answer (ADR-081, 2027-01-02): a number beside every option follows the
  other filters; a whole field offers the venues that only have one of its topics;
  each listed row shows the topic, region, field or words that brought it there, on
  phones too; an empty time range names the next venue; Back undoes one choice at a
  time. The list stands in its final order in the file, so it no longer moves while
  the page loads, except that a venue for registered papers only joins it then.
- One question above the list (ADR-082, 2027-01-02): "I have a [full paper] ready [on
  Mar 15]" lists the venues where that works, and each row says how well: days to
  spare, due that day, register first, may close first. Plan B is the same question
  for the day after a decision, in the venue's own field or in every field. The page
  head is one line from 761px. Phones keep their head until the phone step.
- The radar above the list (ADR-083, 2027-01-02): every open call as a mark in its
  field at the day it closes, today on the left. Its rows are the field and topic
  filters with their numbers; pointing at a mark or a row draws that venue's way to the
  decision and the meeting, a press opens its row. With "Starred" on, or in a shared
  list, the rows are the venues with their whole paths (before: the timeline of
  ADR-074). It stands still; motion is the next step. Phones only show the starred
  paths for now.
- Header actions are Share on X, Star the repo and a Subscribe to calendar menu
  (Google/Apple/copy-link/download for submissions, all events, conference
  dates, any topic or series). Neither social action
  posts/stars automatically. Per-edition downloads and a Series feed link stay
  in Conferences & Map, not deadline rows.
- Confirmed exact cutoffs show their clock ("23:59 AoE") and the viewer's local
  time; mobile cards show the counted-down action, rank and rate without opening. Closed or
  unannounced rows link to a tracked successor edition. Empty views explain
  hidden closed/unannounced matches; an active-filter badge shows on the panel.
- Day-only cutoffs count down to 23:59 in the host city (never later than AoE).
  When official sources disagree, the earliest cutoff is stored and shown with
  an asterisk and a note (12 deadlines on 2026-10-29). Rows have deep links
  (`#<edition-id>`, `#<series>`), filters live in the URL, series can be
  starred per browser, and expanded rows show an evidence line with Copy link
  and a prefilled correction form. A guide below the table explains the tags; link
  previews use a 1200x630 card (ADR-040).
- Search is accent-insensitive and matches every word. Re-renders keep keyboard
  focus. Tablet tables wrap between words; focus outlines, captions, a skip
  link and reduced motion are in place; no-JS shows every table and milestone.
- Focus views (2026-11-25): "If rejected" Plan B under future decision
  dates (`?after=`, ADR-064) and a "Share starred" shortlist link
  (`?list=`, ADR-065), one banner for both. Eight per-family submission
  feeds in `docs/families/` with a "Deadlines in one field" picker
  (ADR-062). The browser suite also runs in CI (ADR-063; it fails the build
  since ADR-069). Wording approved by the owner on 2026-11-25.
- Moved and newly published submission deadlines are logged and shown on
  `changes/`, in an Atom feed and as "Moved from" on the deadline (ADR-072).
- Only steps still open (ADR-078, 2027-01-02): search descriptions name a
  required abstract first, skip closed tracks and turn to the next edition when
  a call has closed; an
  estimate that passes reads "any day" for 14 days before the venue counts as
  closed; estimated calendar events last a whole day.
- Small finishes (ADR-076, 2026-12-31): timed calendar events end at the
  deadline instead of starting there and state it; Clear filters is disabled
  while there is nothing to clear and also sits in the phone filter sheet; the
  subscribe pickers start empty; both counts share the toolbar line.
- Submission rules (ADR-075, 2026-12-31): 51 of the 59 editions due within 90
  days show length, review, preprint and dual-submission rules where stated. No
  2027 call yet: ACM MM, AMIA, COLM, IROS, IVA, ProbML. ESWC and FG have only
  closed main routes. The same pass rechecked dates (AMIA's pages were blocked):
  ALIFE paper Feb 21, ICML workshop proposals Jan 29, NER cutoffs in UTC, IVA
  Sep 12-15, COLM abstract estimate moved earlier.
- Reader corrections (issues 19 and 20) checked against the official pages on
  2026-12-31: ICME 2027 moved regular papers to Jan 10, 2027 (no hour given);
  ECAI 2027's call sets a mandatory abstract on Apr 26 and papers on Apr 30.
- Official 2027 calls replace estimates (2027-01-02, each page read by two
  independent readers): EUVIP (Paris, papers May 5), ICONS (Knoxville, Apr 1),
  NOLTA (Perth, Jun 1), SMC (Apr 8) and WASPAA (Levi; Apr 14 and 21 confirmed,
  decision Jun 30). ECC 2028 and ICASSP 2028 are projected from the first
  deadline of their last call, not from its extension. SMC's work-in-progress
  row is a guess that the 2027 call does not support.
- Denser deadline list (ADR-073, 2026-12-24): time left and next deadline follow
  the name, one toolbar line from 1280px, 8 full rows on a 1440x900 screen
  (5 before), rank and rate on phone cards. Wording and layout approved
  by the owner.
- Every ICORE A*/A series has a sourced historical acceptance rate except ICDM
  and ICWSM (no edition-specific organizer figure found) and ACM SIGGRAPH (only
  a rounded total and a conditional list), reviewed 2026-12-24.
- Traffic statistics: every page reports one page view to the owner's
  GoatCounter site (`venue-radar.goatcounter.com`) without cookies; shortlists,
  searches and sign-in codes are never sent (ADR-071, 2026-12-24). The Google
  tag is gone.
- Giscus uses verified repository/category IDs and the stable discussion term;
  GitHub issue links work independently. Public README stays nontechnical,
  credits Gonzalo Uribarri and includes the personal-project clarification.
  It now presents the site with two generated screenshots (desktop/phone hero
  and host-city map, `assets/readme/`), the eight families, feed links, a trust
  section and help links (ADR-041). The README test checks local links/images
  and keeps "170+ conference series" (130+ until 2026-11-17) within the catalog. Verified with
  GitHub's markdown renderer and github-markdown-css at desktop and 390px in
  light and dark themes; GitHub's dark themes show a transparent dark banner.
  The site subtitle (also README's) is now "Find where to submit next:
  conference deadlines for machine learning and AI, neuroscience, healthcare,
  complex systems, and control."

Exact selected wording is owned by [site copy](site_copy.md) and
[sharing](sharing.md); field semantics by [data schema](data_schema.md), not
historical prose in a design proposal.

## Maintenance Is Ready, Not Automatic

[Data maintenance](data_maintenance.md) explains the read-only monthly edition,
rate and scope queues, official-source review and confidence handling.
Cadence-aware rollover previews estimates for an explicit allowlist once a
series' submission routes close; `--write` (optionally `--series`) requires
review, keeps the prior review date and never overwrites existing editions. There is no unattended
source scraping, freshness enforcement or automatic data promotion. The report
tiers the queue by urgency, including a "Recheck before deadline" tier for
confirmed routes due within 21 days on records checked 10+ days earlier, and
lists advisory checks (ADR-042); a weekly workflow rewrites one "Review queue"
issue; `scripts/source_check.py` checks cited links by hand and reports
certificate failures as `tls-error`, not `dead`. Validation rejects future
review days. `.python-version` pins Python 3.12 for CI and the local `.venv`.
CI fails on docs drift, inline-script syntax errors and removed published
identities, and runs Node unit tests for the client logic.

ADR-048 (2026-11-14) keeps the weekly issue to doable work: on that date it
shows 8 advisories instead of 65, 62 scope items instead of 150 and 13
archival items instead of 36, plus Rollover ready (10) and New this week.
`release_check.py` warns at 90% of the 1 MB feed limit and above a 500 KB
gzipped page (540 KB with the embedded fonts of ADR-057, lowered by ADR-070).

[Adding conferences](adding_conferences.md) covers identity/approval, all owning
files, taxonomy, dates, publication caveats and verification. [Development](development.md)
covers Python setup, standalone validation, tests, builds,
browser checks and publication. Optional Node tools are not website/build dependencies.

The onboarding audit added a task index, field/addition guides and six automated
documentation checks; its 87-test baseline and rebuild changed no public
artifact or canonical/mirrored data. The public/private documentation split
adds ignore/tracking checks and keeps onboarding independent of private notes.

## Open Editorial Work

The [2026-11-18 review](review_2026-11-18.md) rechecked the urgent queue
(PAKDD's Research Track extended to Dec 4; BCI Winter to Nov 25), added ECC
2028 (Rimini), ICASSP 2028 (Tokyo) and CVPR 2028 (San Antonio) from official
announcements, confirmed ICANN 2027 in Linköping, re-based CoNLL 2027 and
added 81 decision dates (16 confirmed, 65 projected; ADR-054). Six open
main-paper editions still lack one, listed by the new "Decision dates" queue
section. The same day it completed scope profiles for all 176 series and added
"Last edition" provenance under estimated milestones (ADR-055). Every change
was verified by a second agent.

The [mid-November review](monthly_review_2026-11-14.md) checked all 153
queued or flagged editions against official pages, with a second agent
re-checking every proposed change. It corrects 39 records. The changes
include ESANN's extension to Nov 25, ICML's published Jan 14/22 call, CogSci's
UTC-11 cutoff, and ECAF's and ICIP's 2027 calls (ICIP adds an OJ-SP journal
route). It also confirms meetings for ACM MM, ISWC (Montevideo), ICMLA (Miami)
and RLC (Providence and Nyborg), and refreshes `last_checked` on the 133
editions actually read. The edition queue falls from 141 to 97. Owner
decisions the same day: RLC 2027's unsupported abstract event is removed and
its UID retired, and CogSci is non-archival because its call says its
proceedings are "not considered archival".

The [November review](monthly_review_2026-11-07.md) corrected five editions:
ICML's Rio meeting is confirmed but its call remains estimated; NER replaces
two proxies with official date-only cutoffs; SIGIR finalizes its main-paper
dates; NAACL and COLING gain independent industry-paper routes. The 30-day
edition queue falls from 131 to 127. Unreadable and unannounced sources are
not recertified; the acceptance, scope and archival backlogs remain separate.

- Review future estimates and stale checks against current official CFPs about
  monthly. Validation confirms structure/provenance presence, not factual accuracy.
- Keep scope profiles current as new calls appear; curate characteristic
  categories, never exhaustive CFP inventories or guessed specialist coverage.
- Add rank/rate mappings only from direct supported evidence. Workshops, joint
  editions and similarly named conferences must not inherit a different venue's rank.
- Resolve ICCN's conflicting 2026 dates and the next NODYCON/Dynamics Days
  Asia-Pacific/Dynamics Days CAC announcements. Their gaps are deliberately
  retained in the review queue rather than converted into false future dates.
  On 2026-10-28 iccn2026.jp no longer resolved (registry status Suspended), so
  the estimated ICCN record now rests on unverifiable evidence. The owner
  decided on 2026-10-29 to keep it.
- Owner decisions of 2026-10-29: IAPR's first virtual ICPR (ICPRv, Oct 4-15,
  2027) is not tracked; Structured Data for Health (SD4H, ICML 2026, Seoul) is
  tracked as TS4H's successor under the TS4H series key. SIGIR 2027's draft
  Perspectives track still awaits a final call and a suitable archival type.
- ACPR 2027's acpr2027.com is still a draft site that IAPR does not list, so its
  Suzhou dates stay estimated and off the map until the organizer confirms them.
- Revisit unannounced ALIFE/BCI/SfN calls and BioCAS's exact paper route;
  preserve abstract-only versus full-paper publication notes; the only
  publication UI is ADR-047's archival option tag and filter. Known
  limitation, accepted in ADR-047: the tag describes the conference, so a row
  tagged "Archival option" can count down to a non-archival track (for
  example IUI workshop papers or ICASSP satellite workshops); the filter
  description says to check the track.
- Keep the original AI Deadlines backlog dated: 42 approved additions, 15 still
  deferred, and future-only ICWM separate. Candidates are not approved calendar data.
- Refresh ranking release schemas and evidence together if publishers issue a
  new list. Expand rate evidence only with defensible historical track statistics.

Detailed edition caveats are in [the evidence documents](README.md#evidence-and-design-records)
and [roadmap](roadmap.md). Further venue additions and UI/taxonomy changes still
follow the user's approved scope.

## Verification Baseline

The 2026-12-06 official-source review (published 2026-12-16) updated seven
editions: ISBI 2027 (decision, final and workshop-paper dates), MLHC 2027 and
BIOSIG 2027 (published calls replace proxies; BIOSIG is in Darmstadt), CHIL
2027 (meeting no longer tentative), NICE 2027 (papers extended to Dec 1; the
"early January" decision stays estimated) and SfN Neuroscience 2027 (regular
and late-breaking abstract deadlines). ICML and NeurIPS acceptance rates moved
to 2026, and BIOSIG archival status became estimated pending IEEE Xplore
approval. It passes standalone validation (263 editions), all 227 Python and
36 Node tests, the release check and the identity check (263 editions kept;
1,117 to 1,123 events, none removed). Limitations: only the SfN dates page was
re-read on the publication day; the browser suite was not rerun.

The 2026-11-14 [mid-month review](monthly_review_2026-11-14.md) passes
standalone validation (260 editions), all 198 Python and 33 Node tests (after
ADR-048 and the owner decisions), and
the full browser suite at all six widths. The map shows 152 confirmed editions
in 115 cities, with new Montevideo and Miami markers. A field-level comparison
against the pre-review YAML shows only intended fields changed in 39 records,
plus `last_checked` on 94 more, with key order preserved. Identity check
against `origin/main`: all 260 editions preserved; 19 events added and one
retired with an entry in `retired_identities.yml` (RLC 2027's abstract, owner
decision), 1,014 total. `calendar-all.ics` is 914,436 bytes. Workbook
re-import shows only the five expected catalog-row changes. Uncommitted at
the time of writing.

The 2026-11-07 [monthly review](monthly_review_2026-11-07.md) passes standalone
validation (260 editions), all 189 Python and 33 Node tests, the combined
release gate (two byte-identical builds, staged output, freshness, whitespace
and private-note checks) and full browser smoke at all six maintained widths.
The November industry-route closing transitions are explicitly tested; current
and prior-call evidence fixtures remain distinct. The confirmed map gains ICML
(149 editions in 113 cities on the frozen reference date). All 483 feeds pass
UTF-8/CRLF/folding/UID/balance/size checks. Identity check against `c1a1c73`
preserves all 260 editions and all 994 published UIDs, adding two industry-paper
events (996 total). Workbook re-import matches all 176/43/125 source rows,
with three native tables, no formula errors and inspected previews. This
validates the edited facts and outputs, not unreviewed organizer announcements.

Published as `c6edd4a` on `main`; GitHub
[Build 42390324881](https://github.com/gon-uri/venue-radar/actions/runs/42390324881)
and [Pages 42390324198](https://github.com/gon-uri/venue-radar/actions/runs/42390324198)
passed. Live HTML, four aggregate feeds, the five edited edition feeds and
their five series feeds match local bytes. The full live browser suite passes
at all six widths, including the November industry-route transitions. This
publication note changes no data, workbook, site assets or generated output.

Catalog release `8b351a3` passed 81 Python tests, the full browser suite at
1440/1051/1050/768/390/320px, workbook re-import/render checks, deterministic
builds and ICS CRLF/folding/UID checks. Every existing event in the prior 187
feeds and all 144 prior edition records stayed unchanged. Build `37794093622`
and Pages `37794090302` passed; live HTML and all 28 aggregate/new feeds matched
local output and live browser smoke passed. Documentation follow-up `63ccda5`
changed no data, assets, scripts, tests or generated outputs.

Documentation release `eddd814` passed all 87 Python tests, Build `37841704695`
and Pages `37841704129`; canonical data, workbook, assets and generated outputs
were unchanged. The documentation split likewise changes no conference or UI
behavior: all 89 Python tests pass, 166 records validate, local documentation
links resolve, private notes are ignored/untracked, and a full rebuild leaves
all data, workbook, assets, scripts, public README and HTML/212 feeds unchanged.
No new browser check, source refresh or publication is claimed for this local
documentation split. Record new material checks/limitations here and detailed
working logs locally; do not infer a fresh source review from these baselines.

The 2026-10-28 monthly refresh reviewed all 83 queued editions against official
organizer pages (aggregators used only for discovery), each change re-checked
independently. 76 records advanced `last_checked`; seven (BIOMAG, Dynamics
Days Europe, EUVIP, ICANN, ICCN, S+SSPR, UAI) had no readable official source
for the tracked edition, so they record that in notes and keep their old date. Material
corrections include BCI Winter 2027 (paper deadline Nov 15, not Dec 15), KR 2027
(Buenos Aires, Sep 21-24; April deadlines), NetSci 2027 (Dec 1 abstracts), IDA,
COLT, GECCO, CCN, AIS, OHBM, SIGGRAPH and ICPR 2028 official dates, ICASSP's Sep
23 extension and SSCI's moved site and extensions. ESANN's "before 18.11.2026"
is stored as Nov 17 (Bruges end of day), IEEE CDC 2027's day-only Jan 8 portal
opening moved from a fabricated midnight `opens_at` into notes, and a dead
EUVIP 2024 link was dropped. New supported routes (CHI
posters, WSDM short papers, ICASSP satellite workshops, ICONIP extended
abstracts, SSCI late-breaking abstracts, BHI late abstracts) raise the default
opportunity view from 81 to 87 rows on 2026-10-28. The edition queue fell from
83 to 50 items, all estimates awaiting official calls. A Gran Canaria
island-level city alias maps ITISE and CNS*. Catalog counts and all 212 feeds
are unchanged in number; no existing event UID changed and 49 milestone events
were added. Snapshot fixtures that pinned the earlier review state were updated
to the newly verified facts. Checks: standalone validation, 89 Python tests,
two byte-identical builds, the non-ICS whitespace check and the full browser
suite at 1440/1051/1050/768/390/320px (93 opportunities at its frozen date).
The 12 changed workbook catalog cells were patched in place without the
optional artifact tool. All other workbook parts are byte-identical, and a
re-import matches all 129 exported rows. No visual render of the workbook was
performed. Committed as 5e3b262 on branch `oct-2026-refresh-and-features`;
published with release `923151a` (below).

The 2026-10-29 feature release (ADR-039; committed as d5285e4 and 1bab28a on
the same branch, published with `923151a`) adds
exact cutoff clocks with local time, the subscribe menu and submissions/series
feeds, earlier successor tracking with 30 officially reviewed estimated next
editions (ICDM 2027 Brisbane and ACC 2028 San Francisco have official dates),
normalized search, empty states and the focus, tablet and accessibility fixes.
An adversarial review then fixed 18 issues (menu focus/Escape and restored
picker state, successor month/hidden rows, tablet overlaps, no-JS columns) and
found IFAC SYSID 2027's Nov 15 extension and day-only June 1 opening; ACC
2028's conflicting notification/final dates are now estimated. Validation
now rejects deadline or opening times without an explicit UTC offset.
AIiH (International Conference on AI in Healthcare) was added on request:
AIiH 2027 in Oxford, Sep 1-3, with independent Apr 9 paper/abstract routes
and a Jul 2 late-breaking/STARS route (published as "11.59PM Pacific Time
(GMT-8)"; since ADR-040 stored at the earlier PDT instant with a cutoff note),
a healthcare identity, a sourced scope profile, an Oxford alias and annual
cadence. No ICORE/CCF rank is mapped (the ICORE portal refused automated
access; CCF predates the 2024 series). The workbook gained its catalog and
scope rows (tables extended in place; 130 catalog rows re-import exactly).
Checks: validation of 196 records, 99 Python tests, deterministic builds,
no removed UID versus HEAD, the non-ICS whitespace check, and the full browser
suite at 1440/1051/1050/768/390/320px including tests/venue_features.mjs (123
opportunities at its frozen date). The workbook's 21 changed Source cells
were patched in place and all 129 rows re-import. Calendar-app behavior of the
Google/Apple subscribe links is untested here (no signed-in client).

The 2026-10-29 ADR-040 round (committed on the same branch, published with `923151a`)
records the owner decisions and implements the remaining proposals: earliest
cutoff plus `cutoff_note` on 12 deadlines, SD4H 2026 as TS4H's successor
(workbook TS4H row updated; 130 rows re-import exactly), ISBI 2027's Nov 2
extension, host-zone day-only countdowns, the client-code split, deep links
and URL state, starring, evidence lines with a correction form, compact cards,
link previews and the maintenance/CI tooling. An adversarial review confirmed
21 findings and a second agent pass verified their fixes and found 13 smaller
follow-ups, all fixed. Checks: validation of 198 records, 157 Python and 32
Node tests, deterministic builds, the identity check (658 -> 661 UIDs, 197 ->
198 edition IDs, none removed), the non-ICS whitespace check and the full
browser suite at 1440/1051/1050/768/390/320px (124 opportunities at its frozen
date). Not verified at commit time: the new GitHub workflows, link previews
on real platforms, Giscus sign-in with the new URL handling, and calendar-app
behavior of subscriptions; the release note below says what has since run.

Release `923151a` (2026-10-29) publishes the October refresh, ADR-039 to
ADR-041, the AIiH addition and the README showcase (PR 2). `main` was
fast-forwarded from `eddd814`, so every commit keeps its ID. Before the merge,
`release_check.py`, 32 Node tests, the identity check (513 -> 661 UIDs and
166 -> 198 edition IDs against `eddd814`, none removed) and the full browser
suite at 1440/1051/1050/768/390/320px passed, as did both Build runs on the
final commit (push `40953027530`, pull request `40953032272`), including the
new drift, inline-script and identity steps. On `main`, Build `40953197598`
and Pages `40953197063` passed. Live HTML and nine feeds (the four
aggregates, the NeurIPS and TS4H series, the machine-learning topic, and the
MLSys 2027 and AIiH 2027 editions) are byte-identical to the local output.
The social card and dark README banner load from `main`, a live
`#mlsys-2027` link opens and focuses its row, and README was checked on
github.com in light and dark themes. Still unverified: link previews on real
platforms (they cache), Giscus sign-in with the new URL handling,
and calendar-app subscription behavior. The weekly review-queue workflow
has since run successfully on schedule (2026-11-02 and 2026-11-09).

On 2026-10-30 the owner asked for WSDM 2027, which was already tracked, so it
was rechecked against its official pages instead of added. The meeting and
existing deadlines are unchanged. The WSDM Day call (2-page extended abstracts
on search, data mining and agentic AI; unpublished or under-review work
welcome; in the proceedings; due Nov 30 AoE) is now an `extended_abstract`
route, so WSDM stays open after its Nov 17 short-paper deadline. Industry Day
talk proposals (due Oct 30) are noted but not tracked as a submission route.
Checks: validation, 158 Python and 32 Node tests, the identity check (661 ->
662 UIDs, none removed; edition IDs unchanged), the full browser suite, and
the WSDM row on Oct 30, Nov 20 and Dec 2 at 1440px and 390px. Published to
`main` on 2026-10-30 in the commit that adds this note.

The 2026-10-30 pre-deadline sweep rechecked, against official pages, the 13
editions whose confirmed submission routes fall before December 8 and whose
records were last checked October 5-8; a second agent re-fetched each source
to try to refute every change. Changes: EuroGP 2027 papers extended Nov 1 ->
Nov 16 (EvoStar-wide); FG 2027 workshop/tutorial proposals extended Oct 20 ->
Nov 14; L4DC 2027's paper cutoff stored at the OpenReview portal's 23:59 AoE
instead of a day-only time (the page had closed it about 13 hours early);
WWW 2027 gains a Dec 17 AoE resource-paper route; ECIR 2027's closed
full-paper route now carries the stated 11:59pm AoE; Dynamics Days US early
registration moved Dec 1 -> Dec 7; SIAM DS's minisymposium date gets a
cutoff note (website Oct 26, submission system Oct 28); MIDL's gate label is
corrected. Live portals were recorded for AAMAS Blue Sky, CVPR, L4DC, MIDL,
NICE, SIAM DS, Dynamics Days US and WWW short papers. PAKDD, RSS, AAMAS,
CVPR, NICE and MIDL dates are unchanged. Tracks without a supported
submission type (demos, doctoral consortia, Industry Days, competitions) are
mentioned in notes, not added as schedule events. The owner-approved ECC 2027
(European Control Conference, Brussels, Jul 13-16, 2027; papers extended to
Nov 9; IEEE Xplore; not in ICORE2026 or CCF) was added with an `rl-control`
identity, a Brussels alias and annual cadence; its scope profile is queued.
Checks: validation of 199 records, the Python and 32 Node tests, release and
identity checks (662 -> 671 UIDs, 198 -> 199 edition IDs, none removed), the
full browser suite at 1440/1051/1050/768/390/320px (125 opportunities at its
frozen date; the map gains ECC and Brussels) and a row check of every changed
edition at 2026-10-30. Published to `main` on 2026-10-30 in the commit that
adds this note. Not done: the workbook row for ECC (see Review mirror).

On 2026-10-31 the owner reported that a Google Calendar subscription to the
1.06 MB `calendar-all.ics` works. ADR-044 then made the feeds lean anyway, to
restore room under the reported ~1 MB limit: event titles read
`<short title> (est.) · <label>` (no topic prefix, one estimate marker, no
date-only suffix); descriptions keep the full title, meeting dates for
deadlines, status, date-only and cutoff notes, the submission format (which
carries non-archival caveats), the source (labelled "Previous edition's page"
when it is one), a link to the edition row and the full Notes; the four
display topics move to CATEGORIES; scope prose and evidence leave the feeds
and are not displayed on the site either (they stay in YAML for search and
matching). `calendar-all.ics` is 735,061 bytes (was 1,064,162), and a test
keeps every feed below 1 MB. On the page, exact countdowns show minutes on the
last day (`5h 20m`, `43 min`), estimates use one coarse unit (`~3 weeks`,
`~5 months`; the status guide example matches), and the page re-renders on
each minute and when a tab becomes visible again. An independent review found
13 issues before publication (lost non-archival caveats, prior-edition pages
called official, docs claiming the site shows scope profiles, weak tests and
others); all were fixed. Checks: 199
records validated, 169 Python and 33 Node tests, identity check (671 -> 671
UIDs, 199 -> 199 edition IDs), the full browser suite at
1440/1051/1050/768/390/320px (125 opportunities at its frozen date), and a
browser check of the new countdown states, the visibility refresh and
countdown widths at 1440/390/320px. Published to `main` on 2026-10-31 in the
commit that adds this note. Not yet checked in real calendar apps.

On 2026-10-31 the owner asked for a comprehensive search for related,
well-regarded, non-predatory conferences. Eight family searchers proposed 201
venues; a skeptical reviewer vetted 198 (42 recommended, 16 strong, 65
consider, 71 long shot, 4 rejected); the full data and an offline copy of the
review page are in `project_docs/candidate_search/` (see the
[candidate backlog](conference_candidates.md#related-venue-search-2026-10-3031)).
The owner selected 44 series: ACCV, ALT, AMIA, ASRU, BIOSIG, CHIIR, CLeaR,
CNS CogNeuro (the Cognitive Neuroscience Society, distinct from CNS*), COPA,
EAAMO, ECAF, ENOC, ESWC, FENS Forum, FORC, ICCP, ICDL, ICME, ICMNS, ICONS,
ICWSM, IEEE CEC, IFAC WC, INLG, IPCAI, IPMI, IROS, ISF, IUI, IVA, MTNS,
NAISys, NCM, NetSci-X, Neural Interfaces, PPSN, RLC, RLDM, SIAM MDS, SIGDIAL,
SLT, SNL, UMAP and WASPAA. For each, one agent drafted records from official
pages and an independent agent re-fetched the sources and corrected them (32
of 44 needed corrections). Integration added 60 records, families, 44 scope
profiles, 26 cities, 17 ICORE ranks (matched against the official ICORE2026
export; AMIA is only National: USA), 12 CCF ranks (from the CCF 2026 PDF), 15
sourced acceptance rates and 39 cadences (NAISys, RLDM and Neural Interfaces
are irregular; ASRU and SLT merge into IEEE ASLI from 2027, so no successor
is projected). Editorial fixes during review: IPCAI's journal-presentation
abstracts are schedule-only; a February "CDT" cutoff keeps the earliest
instant with a note; the two-site RLC 2027 stays estimated and off the map;
a date the organizer marks tentative is estimated. The larger catalog pushed
`calendar-all.ics` to 1.21 MB, so ADR-045 puts Notes once per edition
(864 KB). Checks: 259 records validated, 176 Python and 33 Node tests
(including `tests/test_related_venue_additions.py`), the full browser suite at
1440/1051/1050/768/390/320px (169 opportunities at its frozen date; 147
confirmed editions in 113 cities on the map; every added row accounted for),
and a row check of near-deadline additions at 2026-10-31. An independent final
review re-checked the 12 nearest new deadlines on official pages (no
discrepancy) and found 8 smaller issues, all fixed. Published to `main` on
2026-10-31 in the commit that adds this note. Not done: the workbook rows, and
real calendar-app checks of the new events.

The owner then asked to track IEEE ASLI, which replaces ASRU and SLT from
2027. ASLI 2027 (Singapore, Nov 29-Dec 4, 2027; regular papers Apr 21, 2027
AoE; Proceedings and Findings of ASLI in IEEE Xplore) was re-checked on its
official pages on 2026-10-31 and added as its own series with
`continues: [ASRU, SLT]` (ADR-046), so ASRU 2025 and SLT 2026 link to it
without ASLI inheriting their ranks. Checks: 260 records validated, 177 Python
and 33 Node tests, the full browser suite (170 opportunities; 148 confirmed
editions in 113 cities) and the SLT 2026 row's "Next: ASLI 2027" link.
Published to `main` in the commit that adds this note.
