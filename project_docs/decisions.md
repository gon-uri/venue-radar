# Architecture Decision Records

Last synchronized: 2026-11-14

This is a dated decision history, not the current operating manual. Later
explicit refinements take precedence. Current rules live in
[architecture](architecture.md), [data schema](data_schema.md) and the
[task guides](README.md); older catalog counts remain historical snapshots.

## Current Decision Map

| Area | Active decisions and refinements |
| --- | --- |
| Static architecture, YAML ownership, committed outputs | ADR-001/002/003/005/007 |
| Stable identities, joint editions, renames | ADR-004/009/019/026 |
| Agent handbook and documentation ownership | ADR-038 refines ADR-006/008/037; private working logs are optional |
| Reviewed evidence, date-only precision, conservative recurrence | ADR-011/015/017/024/031/036 |
| Direct ranks and historical rates | ADR-012/014/018/025 |
| Eight central families and curated leaves/scopes | ADR-028/030/036; ADR-020's earlier seven-family matching is superseded |
| Submission action/status/countdown/ordering | ADR-032 refines ADR-013 and supersedes the relevant parts of ADR-016 |
| Offline confirmed-city map | ADR-021; tab naming refined by ADR-034; loaded on demand since ADR-079 |
| Brand, licensing, copy and community | ADR-022/023/026/034; ADR-041 (README showcase, dark banner and the current subtitle; refines ADR-034) |
| Filters and default opportunities | ADR-025/033; responsive defaults refined by ADR-035; ADR-049 adds the always-visible bar (search, family and archival chips) and a collapsed More filters panel at all widths; ADR-051 adds "Due within" time-range buttons |
| Mobile cards and visual hierarchy | ADR-035 and its approved 36px refinement; ADR-039 adds the mobile next-step line; ADR-049 replaces the full-width More info bar with a 44px corner chevron and puts the archival tag beside the status |
| Cutoff clocks, subscriptions, successors, search and empty states | ADR-039 (refines ADR-017, ADR-024 display and ADR-034's header action) |
| Conflicting cutoffs, date-only countdowns, deep links, starring, compact cards, code layout | ADR-040 (refines ADR-024, ADR-027's MLSys choice, ADR-035 and ADR-039) |
| Archival option tag and filter (publication UI) | ADR-047 (refines ADR-036's "Add no publication UI" for this tag and filter only) |
| Cross-series successors (merged or renamed venues with distinct ranks) | ADR-046 (`continues`; complements the same-key TS4H/SD4H and LOD/AIS precedents) |
| Calendar event titles, descriptions and feed size; countdown precision | ADR-044 (refines ADR-028's ICS clause and ADR-032's countdown text); ADR-045 puts Notes once per edition |
| Expanded-row venue facts (archival track line, "About this venue" toggle) | ADR-050; ADR-055 adds "Last edition" provenance under estimated milestones |
| Review-queue truthfulness, size guardrails, search-text deduplication | ADR-048 (refines ADR-040/042's queue and ADR-047's archival queue rule) |
| XLSX review mirror retired | ADR-052 (earlier ADRs' workbook clauses are historical) |
| Traffic statistics (GoatCounter, no cookies) | ADR-071 (replaces ADR-056's Google tag) |
| Deadline-change log, page and feed | ADR-072 |
| What counts as still open: search descriptions, Plan B rows, passed estimates, estimated events | ADR-078 (refines ADR-032/059/064/070/076) |
| Deadline rows: two lines, marks, whole days, windows for estimates, registered papers, short step names; the opened row | ADR-080 (refines ADR-032/044/059/068/069/073) |
| Numbers beside the filters, the wider field, why a row is listed, Back button, list order in the file | ADR-081 (refines ADR-028/030/040/058/073) |
| "I have a … ready …", what a row answers, Plan B as the same question, the page head on one line | ADR-082 (refines ADR-034/041/051/059/064/073/078) |
| Deadline list layout, status tags, one toolbar line, phone card content | ADR-073, rows since ADR-080 (refines ADR-032/033 labels and default, ADR-035/039/049 cards, ADR-040 guide, ADR-047 tag place, ADR-068/069 rows) |
| The radar above the list: all calls by field and time, starred venues as whole paths | ADR-083 (replaces ADR-074's panel; refines ADR-049's chips on tablets) |
| Submission rules in opened rows and series pages | ADR-075 (adds to ADR-050's venue facts) |
| Calendar event times; idle Clear filters, subscribe pickers, counts line | ADR-076 (refines ADR-044's events, ADR-039's pickers, ADR-059's phone sheet) |
| Per-family submission feeds | ADR-062 (refines ADR-053's combined-feed rule to cover them) |
| Browser suite in CI | ADR-063, made blocking on a frozen catalogue by ADR-069 |
| Series pages, sitemap, public data file, past editions off the main page | ADR-070 (reverses the 2026-11-17 rejection of series pages; refines ADR-040's archive) |
| Search matching, place and dates in deadline rows, one release command | ADR-069 (refines ADR-040's search and ADR-068's collapsed row) |
| Colour theme: light by default, light/dark toggle | ADR-067 (replaces ADR-057's system-following dark mode and ADR-059's three-way toggle) |
| Opening a deadline row (whole-row click, leading chevron, schedule timeline) | ADR-068 (refines ADR-040's expanded row, ADR-050's venue facts and ADR-066's phone schedule) |
| Focus views: Plan B after a rejection, shared shortlist link | ADR-064 (its rules since ADR-082), ADR-065 (refine ADR-040's shareable state) |
| Decision dates and next-edition announcements | ADR-054 (refines ADR-039's rollover and ADR-048's queue) |
| Past editions leave the combined feeds | ADR-053 (refines ADR-044/045's feed-size levers; identity check reads per-edition feeds) |

## ADR-001: Keep the Project Static

- Date: 2026-07-08
- Context: The calendar needs to be public, cheap to host, easy to inspect, and maintainable without operational infrastructure.
- Decision: Use a static repository with YAML data, Python generation scripts, committed `docs/` outputs, and GitHub Pages hosting.
- Alternatives considered: Backend service with a database; scheduled hosted job; external calendar API integration.
- Consequences: Hosting and operations stay simple. Generated files must be rebuilt and committed when data changes.

## ADR-002: Use YAML as the Canonical Data Source

- Date: 2026-07-08
- Context: Conference metadata needs to be human-editable and reviewable in pull requests.
- Decision: Treat `data/conferences.yml` as the canonical source of truth, with `data/topics.yml` as the controlled topic vocabulary and `data/metadata.yml` for site-level metadata.
- Alternatives considered: CSV spreadsheet only; JSON; SQLite; remote database.
- Consequences: YAML supports nested deadline records and source URLs cleanly. Validation is required to prevent schema drift.

## ADR-003: Validate Before Generating Outputs

- Date: 2026-07-08
- Context: Published calendar feeds and the website should not be regenerated from malformed or misleading data.
- Decision: Run `scripts/validate.py` before `scripts/build_ics.py` and `scripts/build_site.py`; CI also validates before building.
- Alternatives considered: Let builders fail ad hoc; rely on manual review only.
- Consequences: Data errors fail early with specific messages. Builders can assume required fields and normalized topics exist.

## ADR-004: Use Deterministic Calendar UIDs

- Date: 2026-07-08
- Context: Calendar subscribers need stable events across rebuilds.
- Decision: Derive UIDs from conference `id` and event type using the `scientific-conference-calendar` UID domain.
- Alternatives considered: Random UUIDs; timestamp-based UIDs; generated hash values.
- Consequences: Rebuilds do not create duplicate calendar events. Conference IDs and deadline types must remain stable once published.

## ADR-005: Commit Generated Public Outputs

- Date: 2026-07-08
- Context: GitHub Pages can serve static files directly from the `docs/` folder.
- Decision: Write and commit generated `.html` and `.ics` files under `docs/`.
- Alternatives considered: Generate during deployment; serve from a separate build artifact branch.
- Consequences: The published site does not need a runtime build step. Maintainers must regenerate outputs after source data changes.

## ADR-006: Maintain Persistent Project-State Documentation

- Date: 2026-07-08
- Refinement: ADR-038 keeps public project state self-contained while moving
  detailed session diaries to optional ignored local notes.
- Context: Codex chat context may expire, but future sessions must be able to continue from repository state alone.
- Decision: Maintain `project_docs/implementation_status.md`, `project_docs/roadmap.md`, `project_docs/architecture.md`, `project_docs/decisions.md`, and `project_docs/session_log.md` as required project-state files.
- Alternatives considered: Rely on chat history; keep notes outside the repo; use only `README.md`.
- Consequences: Every coding session must read these docs first, update affected docs after changes, and append a session log entry before ending.

## ADR-007: Separate Project-State Docs from Public Generated Outputs

- Date: 2026-07-08
- Context: The `docs/` directory is both the GitHub Pages publishing root and the generated output target for HTML and ICS files. Keeping maintained project-state Markdown files there makes the directory harder to reason about.
- Decision: Move maintained project-state files to `project_docs/` and reserve `docs/` for generated public site and calendar artifacts.
- Alternatives considered: Keep the Markdown files in `docs/`; move generated site outputs to another folder; store project-state docs in hidden metadata directories.
- Consequences: `docs/` has one clear meaning as public generated output. `project_docs/` has one clear meaning as maintained project memory. Existing GitHub Pages publishing can remain configured to serve `/docs`.

## ADR-008: Keep AGENTS.md as a Lightweight Entrypoint

- Date: 2026-07-08
- Context: `AGENTS.md` is useful because coding agents discover it automatically, but the previous version duplicated details now maintained in `project_docs/`.
- Decision: Keep `AGENTS.md`, reduce it to concise onboarding instructions, and point agents to `project_docs/` for durable status, roadmap, architecture, decisions, and session history.
- Alternatives considered: Delete `AGENTS.md`; keep the full duplicated project specification in `AGENTS.md`.
- Consequences: Future agents still get immediate repository-specific guidance, while long-lived project knowledge has a single maintained home in `project_docs/`.

## ADR-009: Represent Joint Conference Editions Once

- Date: 2026-08-20
- Context: IJCAI and ECAI are holding a joint 2026 event. Separate records would create duplicate public site and calendar entries for the same dates and venue.
- Decision: Model the edition as one `ijcai-ecai-2026` conference record, retaining both organizations in its name, sources, topics, and search coverage.
- Alternatives considered: Duplicate the joint event as individual IJCAI and ECAI records; omit one conference from the catalog.
- Consequences: Subscribers receive one accurate event. Future editions can use individual records when the conferences resume separate schedules.

## ADR-010: Add a Dedicated NLP and LLM Topic

- Date: 2026-08-31
- Context: EACL is a core computational-linguistics venue. The controlled vocabulary had no topic that could accurately represent NLP and language-model research.
- Decision: Add `Natural Language Processing & LLMs` to `data/topics.yml` and the synchronized workbook vocabulary, then tag EACL with it alongside its relevant ML and responsible-AI topics.
- Alternatives considered: Tag EACL only as generic machine learning; add an EACL-specific tag; defer EACL until a later taxonomy revision.
- Consequences: The public site and generated ICS feeds gain a focused NLP/LLM subscription filter while retaining reusable, controlled taxonomy terms.

## ADR-011: Do Not Publish Unverified Workshop Editions as Current Events

- Date: 2026-10-05
- Context: The TS4H site still documents its 2025 workshop, and the official NeurIPS 2026 workshop list does not include TS4H. FMTS 2026 is on that list but its one-day slot is still either Dec 11 or Dec 12.
- Decision: Keep TS4H as a documented 2025 edition instead of a fabricated 2026 event. Track FMTS 2026 using Dec 11 as an explicitly estimated one-day calendar placeholder until NeurIPS assigns the exact day.
- Alternatives considered: Retain the unsupported TS4H 2026 dates; represent FMTS as a two-day event even though it lasts one day.
- Consequences: Calendar subscribers are not shown a false TS4H 2026 workshop. FMTS remains discoverable with visible date uncertainty and must be revisited when the day is announced.

## ADR-012: Source ICORE Ranks by Conference Series

- Date: 2026-10-06
- Context: The user selected ICORE for a webpage rank column. The official ICORE 2026 export provides ranks for selected computing venues but does not assign a rank to every tracked series or to satellite workshops.
- Decision: Keep a separate, validated series-level mapping of A*/A/B/C ranks and ICORE portal IDs in `data/icore_rankings.yml`. Show linked ranks in both website tables; use a dash when no direct rank is mapped. Do not transfer constituent ranks to the joint IJCAI-ECAI edition or a parent rank to a workshop.
- Alternatives considered: Duplicate ranks in every edition record; infer ranks from acronym similarities; treat unlisted venues as C or Unranked.
- Consequences: Rank provenance is auditable, edition data remains canonical for conference facts, and missing ranks do not imply low quality. The mapping and workbook require review when ICORE releases new rankings.

## ADR-013: Determine Open Submissions From Actionable Paper Routes

- Date: 2026-10-06
- Context: A future camera-ready, workshop-proposal, or commitment deadline can make a conference appear open even when a new paper can no longer be submitted. A past mandatory abstract or registration gate can also close a paper route ahead of its paper deadline.
- Decision: Keep one compact expandable deadline row per edition, but derive submission status from future paper/abstract/poster routes. Link mandatory earlier steps to their target with `gate_for`. Retain passed milestones in the expanded list with muted red-grey styling. The later opportunities filter includes confirmed and estimated future routes; a portal is Open now only with evidence of its opening.
- Visual refinement (2026-10-07): Open abstract/paper statuses use bold green text and a pale green background without a decorative leading dot. Status wording and eligibility logic are unchanged.
- Alternatives considered: Show every milestone as a separate top-level row; use the chronologically next milestone as the countdown; hide all passed milestones.
- Consequences: Users can quickly identify where a paper can still go. Maintainers must record mandatory gates accurately, and unknown/estimated routes never masquerade as confirmed openings.

## ADR-014: Keep Rankings And Historical Rates As Separate Evidence Maps

- Date: 2026-10-06
- Context: Subjective Difficulty labels were opaque, while ICORE does not cover every tracked computing venue. CCF provides complementary direct coverage, and acceptance rates must not be invented from a rank or a subjective label.
- Decision: Add an independently sourced CCF 2026 map beside ICORE 2026. Replace Difficulty with sourced historical acceptance rates and five fixed percentage-derived bands. Store year, track, URL, and approximation flag in `data/acceptance_rates.yml`; show Unknown when evidence is insufficient. The ICORE filter remains separate and simple.
- Alternatives considered: Blend ICORE and CCF into one score; inherit ranks from parent conferences; convert old Difficulty labels into unsourced percentages; show a numeric estimate for every venue.
- Consequences: The page gains useful coverage and clearer selectivity context without implying precision it does not have. Historical figures must be refreshed and read in their edition/track context.

## ADR-015: Use An Editorial Review Queue, Not Automatic Scraping

- Date: 2026-10-06
- Context: Organizer pages change format and publish provisional schedules, so unattended scraping could silently turn a placeholder into a misleading confirmed deadline.
- Decision: Add `scripts/maintenance_report.py` with distinct edition and acceptance-evidence queues, plus `project_docs/data_maintenance.md`. A maintainer checks official sources, edits YAML, validates, rebuilds, reviews, and commits.
- Alternatives considered: Live browser scraping on page load; a backend database; automatic scheduled mutations.
- Consequences: The static architecture and reviewable provenance remain intact. Regular manual review is still required.

## ADR-016: Order Milestones Chronologically And Separate Past Editions

- Date: 2026-10-06
- Status: Countdown, summary selection, opportunity labels and eligible-row
  ordering superseded by ADR-032. Past-edition separation and chronological
  schedule fallback for closed rows remain in effect.
- Context: A closed paper route may still have a future camera-ready date, while another conference has a later paper deadline. Submission status and time ordering need to answer different questions.
- Decision: Order deadline-table rows by the next future milestone, including the conference start. Show submission status independently as Open, Upcoming, Upcoming (estimated), Closed to new submissions, or Deadline unannounced. Remove the redundant Confidence column and label estimated dates in the milestone itself. Keep the expanded deadline list for details. Move ongoing and past meetings into a separate conferences table.
- Alternatives considered: Sort by only actionable paper deadlines; hide all rows with closed submissions; keep a Confidence column and a separate countdown.
- Consequences: A camera-ready milestone can place a closed edition among upcoming events without suggesting new submissions are possible. The submission-opportunities checkbox includes open, upcoming, and estimated paper routes and removes closed editions.

## ADR-017: Project Recurring Editions Conservatively

- Date: 2026-10-06
- Context: Once a conference passes, the calendar should surface its next annual or biennial opportunity even if the organizer has not published exact dates.
- Decision: Materialize a next edition only for explicitly supported recurring series, preserving the established cadence and prior lead times. Set projected meeting and deadline dates to estimated, leave unknown locations unannounced, and keep deadline-level confidence separate from meeting confidence when only one has been confirmed. The projection tool is idempotent and does not overwrite reviewed editions.
- Alternatives considered: Add one year to every record; leave all unannounced future editions absent; present inferred dates as confirmed.
- Consequences: The static site remains useful between organizer announcements. Monthly source reviews must compare every estimate with official CFPs and revise dates without changing stable event identifiers.

## ADR-018: Allow Sourced Qualitative Acceptance Estimates

- Date: 2026-10-06
- Context: Many smaller conferences and workshops lack a recent published acceptance percentage, but some have reliable historical evidence supporting a selectivity band.
- Decision: Keep sourced numeric historical rates when available. Permit a qualitative-only band marked `(estimated)` when direct organizer or proceedings evidence supports it; otherwise show Unknown. Never infer a band from ICORE, CCF, or the retired Difficulty field.
- Alternatives considered: Fill every missing rate from rank or reputation; leave all qualitative gaps blank.
- Consequences: Coverage improves without fabricating numerical precision, and each estimated band remains auditable from its source.

## ADR-019: Preserve Series Identity Across A Rename And A Joint Edition

- Date: 2026-10-06
- Context: The LOD organizer renamed its annual conference AIS in 2026, while IJCAI-ECAI 2026 was a joint edition followed by separate IJCAI and ECAI events in 2027.
- Decision: Keep the existing `lod-2026` ID and `LOD` series key for stable calendar subscriptions and workbook continuity, but display the official AIS name and use organizer-confirmed 2026 facts. Add a distinct estimated AIS 2027 edition under that series. Add IJCAI and ECAI 2027 under their own series, with directly sourced ranks; do not transfer those ranks to the joint 2026 event.
- Alternatives considered: Silently keep the outdated LOD title and dates; rename the existing edition ID; treat the joint and standalone IJCAI editions as one series with inherited ranks.
- Consequences: Search for LOD still finds the successor, existing subscriptions keep their UIDs, and ranking provenance stays accurate.

## ADR-020: Derive Seven Topic Families From Central Subtopics

- Date: 2026-10-06
- Status: Family count and parent matching superseded by ADR-030; stable leaves
  and curated display-topic limits remain. Do not implement the old model.
- Context: Added dynamics/control venues and responsible-AI coverage made a flat
  topic list harder to scan, while overly broad tags obscured conference scope.
- Decision: Store up to four central leaves per edition. A validated registry
  assigns each leaf exactly one family and a compact display label. Family
  checkboxes select their children; use OR within a family and selectable
  ANY/ALL across families. Keep stable topic/feed keys. Federated learning is
  an ML leaf, not automatically an ethics/privacy classification.
- Consequences: No redundant per-edition parent metadata; partial family
  selections are indeterminate. Taxonomy edits require source review and rebuild.

## ADR-021: Add An Offline Confirmed-City Map To Conferences

- Date: 2026-10-06
- Context: The second table's main extra value is dates/location, not submission
  status. A geographic overview helps planning without crowding deadlines.
- Decision: Rename the tab Conferences, remove submission status there, and add
  a Leaflet/Natural Earth map with one marker per explicitly mapped city. Only
  officially announced future meeting dates appear; estimates remain in tables.
  Shared filters apply to map/table; submission opportunities applies only to
  deadlines. Provide hover, click, keyboard popups and city-link alternatives.
- Consequences: No external tile/geocoder dependency or new backend; coordinates
  represent approximate city centers, not exact venues. Past editions stay separate.

## ADR-022: Use Venue Radar And Split Code/Content Licenses

- Date: 2026-10-06
- Context: The user selected Venue Radar, a calendar/radar symbol, a sober visual
  refinement, and permissive code/content licensing after discussing restrictions.
- Decision: Initially keep repository/Pages URLs and UID domain unchanged (the
  later user-requested repository migration is recorded in ADR-026). Use a refined
  transparent PNG mark, neutral surfaces, teal accents, and semantic status colors.
  MIT licenses code; CC BY 4.0 licenses original editorial content/artwork. Preserve
  third-party notices and do not claim ownership of conference facts/rankings.
- Consequences: Both selected licenses allow commercial reuse with required
  attribution/notices; neither imposes a noncommercial restriction. README stays
  simple, with development/maintenance details in project_docs.
- 2026-10-07 typography refinement: enlarge the title proportionally more than
  the mark, but keep its font family unchanged pending approval. Compare five
  actual font files at equal size/color/mark dimensions; preview fonts must not
  become public runtime dependencies. Preserve native filter disclosure
  semantics while explicitly controlling its indicator size and text spacing.
- 2026-10-07 selection: the user chose Audiowide. Embed its Latin WOFF2 only
  for the title, using native weight 400 without synthetic bold and preserving
  the original OFL notice. Keep body/table fonts and existing brand colors.
  Apply small optical vertical offsets and allow word wrapping on narrow
  mobile screens. No external font service becomes a runtime dependency.
- 2026-10-07 palette refinement: the user approved direct pixel recoloring
  after generated edits introduced subtle shape/color drift. Preserve every
  original foreground pixel's alpha; map both blues to #38A6B0, the location
  dot to #C85C62, and the border to #263238. Fill only the calendar interior
  white and retain exterior transparency. A browser-rendered white README
  banner uses the real Audiowide font, avoiding generated lettering. Keep the
  pre-recolor source and original generation unchanged for provenance.
- 2026-10-07 table hierarchy refinement: make conference-name links semibold
  at weight 600 in both tables and archived editions. Scope the rule to their
  existing Conference cells, keeping inherited size/color and other link
  weights unchanged. Check wrapping and cell bounds on desktop and mobile.

## ADR-023: Use Optional Giscus For Community Requests

- Date: 2026-10-06
- Context: Users need to request conferences and corrections on a static site.
- Decision: Lazily load Giscus backed by public GitHub Discussions with a stable
  specific discussion term. Also provide a structured issue form and direct
  Discussions link independent of the widget. Enable Discussions; owner installs
  the Giscus app for this repository only.
- Consequences: No project backend, but comments require GitHub sign-in and an
  optional external service. Do not claim activation until live widget verification.

## ADR-024: Keep Published Deadline Days Separate From Unknown Hours

- Date: 2026-10-06
- Context: Several new official CFPs announce a day without a cutoff hour. A
  synthetic exact AoE timestamp would overstate evidence; date-level uncertainty
  would also misrepresent the published day.
- Decision: Use time_precision: date, note provisional ordering assumptions,
  label the site cutoff as time-estimated, and emit all-day ICS deadlines. Keep
  UID keys stable when an exact hour is later confirmed. Extend rollover with
  explicitly sourced triennial SYSID cadence, not a blanket annual assumption.
- Consequences: Calendar clients do not receive a fabricated hour. Editorial
  reviews still must check organizer portals for precise timezone/cutoff updates.
- Same-day display refinement: put `(time est.)` under the next-milestone
  countdown in Time left, and preserve explanatory tooltips on date-only dates
  in Next milestone. Do not change estimated-date labels, cutoff assumptions,
  calendar exports, or submission-opportunity semantics.

## ADR-025: Separate Rank Navigation From Evidence And Group Filters

- Date: 2026-10-06
- Context: Users requested compact expandable filtering, complementary CCF
  selection, and ranking webpages instead of direct PDF downloads.
- Decision: Keep all controls in one initially collapsed native disclosure.
  Add independent CCF A/B/C/Unranked matching alongside ICORE, using OR within
  a group and AND across groups. Preserve CCF PDF/page provenance and validate
  a separate official `page_url` for filter headings and table-score links.
- Consequences: Both tables and the confirmed-city map share the added filter;
  the opportunities checkbox remains deadlines-only. Rank scores and calendar
  data do not change, and workshops remain unranked. Disclosure state survives
  viewport changes without an extra UI dependency.
- Same-day placement refinement: keep shared metadata controls and Clear
  filters in Filters & search, but move the deadline-only opportunities
  checkbox outside beside the tabs. Align Search after Acceptance rate and
  expose native topic-family disclosure markers alongside plus/minus signs.
  This supersedes only the original all-controls-inside placement, not any
  ranking or submission-matching semantics.
- 2026-10-07 default refinement: Filters & search starts expanded at all
  viewport widths using the native open attribute. Users can collapse it;
  resizing preserves their selection, and Clear filters does not change it.
  This supersedes only the original initially collapsed default.
- Later responsive refinement: ADR-035 keeps that expanded default only above
  760px; mobile starts collapsed. State preservation and clearing are unchanged.

## ADR-026: Migrate Repository URLs Without Changing Stable Identities

- Date: 2026-10-07
- Context: The user renamed the repository to gon-uri/venue-radar. Repository
  redirects do not cover the old GitHub Pages site or calendar-feed URLs.
- Decision: Use https://github.com/gon-uri/venue-radar and
  https://gon-uri.github.io/venue-radar/ for maintained public references and
  local Git origin. Keep relative calendar download paths, the published
  scientific-conference-calendar UID namespace, existing Giscus repository
  and category IDs, and its specific discussion term unchanged.
- Consequences: The new site, request links, attribution, and comments follow
  the rename without creating new event identities. Existing calendar
  subscribers must update their feed address. The old Pages address is not
  retained; no second repository or custom-domain infrastructure is introduced.

## ADR-027: Preserve A Dated Candidate Backlog And Track Independent Routes

- Date: 2026-10-07
- Context: AI Deadlines retained 2025-2026 entries identify 57 untracked series;
  the user approved 11 additions and asked to retain the other candidates.
- Decision: Keep 11 sourced additions in canonical YAML and preserve the 46
  remaining candidates, all original names/links, and retrospective scope
  limitations in project_docs/conference_candidates.md, linked from AGENTS.
  ICWM's future-only listing is separate. Add three focused leaves within
  existing families for evolutionary computation, cognition, and ML systems.
  Use independent gated routes for AAMAS main and Blue Sky papers; revisions,
  paper updates, and camera-ready events never become new-paper opportunities.
- Evidence: Unannounced AutoML/ProbML 2027 schedules and GECCO/CogSci submission
  dates remain estimates. Official date-only ICIP/Interspeech cutoffs remain
  all-day ICS events. Prefer explicit MLSys CFP UTC times over its conflicting
  homepage conversion and flag the discrepancy for review. Do not infer ranks
  for unmatched series or rates from accepted-only paper lists.
- Consequences: The catalog expands without silently broadening its approved
  scope or overstating date/rank/rate confidence; monthly reviews include the
  additions and explicitly configured annual recurrence.

## ADR-028: Curate Series Scope Separately From Four Display Topics

- Date: 2026-10-07
- Context: Four visible tags are useful for scanning, but insufficient for
  detailed venue discovery. Organizer CFPs can list many incidental areas;
  blindly copying them would make filters less useful.
- Decision: Store optional profiles by exact series in conference_scopes.yml,
  with zero to six characteristic additional controlled leaves, concise prose,
  official evidence URLs/year, and an independent review date. The cap is a
  guardrail, not a target. Prioritize defining research categories; do not infer
  specialist coverage from incidental applications or individual workshops.
- Matching: join profiles at build time. Keep four primary display topics;
  search, filters, map matching, and topic feeds use the deduplicated union.
  Search also uses detailed prose. ICS descriptions retain the evidence year
  and review date, without changing dates, UIDs, or submission semantics.
- Maintenance: add a third missing/stale/prior-edition review queue and a
  separate workbook mirror sheet. The canonical edition data remains unchanged.
  Missing profiles fall back to primary topics, rather than guessed detail.
- Coverage: initially 30 of 82 series, including all 11 approved additions;
  the 52 missing profiles remain explicit editorial work. Do not report this
  initial pass as a complete scope review of all tracked conferences.
- Consequences: richer discovery without a wider table or a backend. Profiles
  describe series using dated sources, not exact historical-edition CFPs.
  Monthly source checks remain necessary, particularly when a new CFP appears.

## ADR-029: Distinguish AI, Multimedia And Biometrics Communities

- Date: 2026-10-07
- Context: The user approved EuroGP/KR/ICAPS, broadened vision additions to all
  vision/imaging/multimedia candidates, and requested all dedicated biometrics
  candidates from the original remaining 46.
- Decision: Add 15 series and 18 editions with independently curated profiles.
  FG and IJCB already cover the two dedicated biometrics candidates; do not
  count them twice or split IJCB into incorporated BTAS/ICB predecessor rows.
  Extend the existing seven families with five focused leaves for reasoning,
  planning, graphics, multimedia retrieval, and biometric/human sensing. Tables
  still display at most four primary leaves; curated detail drives discovery.
- Evidence: Keep direct ICORE/CCF matches independent; 3DV has CCF-only coverage.
  Preserve Unknown for ten unsourced acceptance rates. ECCV/ICCV are biennial;
  other additions follow documented recent annual recurrence. Store estimates
  independently from confirmed hosts/meetings and keep date-only cutoffs honest.
  The named-venue ICCV homepage takes precedence over conflicting generic
  Dates text, with an explicit reconciliation task. WACV's two new-paper rounds
  have separate enrollment gates; camera-ready/checksum/presentation uploads
  cannot open a new submission route.
- Consequences: The catalog is 97 series / 122 editions, detailed profiles
  45 / 97, and the original backlog 31 untracked candidates. Evidence and monthly
  follow-ups are maintained in vision_ai_expansion.md. This is targeted expansion,
  not a claim of a complete refresh of every previously tracked edition.

## ADR-030: Separate Eight Central Families From Specific Scope Matching

- Date: 2026-10-07
- Refinement: ADR-033 removes the duplicate Time series shortcut. The normal
  leaf, curated union matching and all eight families remain unchanged.
- Context: The user wants eight intuitive topics, preserving healthcare,
  neuroscience, complex systems/time series and responsible AI while adding
  established language, agents, retrieval and robotics communities. Generic
  ML tags should not flood broad-family searches with every specialist venue.
- Decision: Keep 40 stable leaves in eight families. Store one to three central
  identities for every series in conference_families.yml, validated for complete
  coverage. Whole-family selection matches those identities. Partial child
  selections match the curated primary/additional union, OR within a family
  and ANY/ALL across selected groups. Selecting all children is equivalent to
  selecting the parent. The Time series shortcut contributes that leaf as
  another selected group; Clear filters resets it too.
- Editorial structure: NLP/agents/retrieval and RL/robotics/control are separate;
  biometrics belongs with healthcare. Graphs, nonlinear dynamics, complex
  systems, time series and signals share the complex-systems family. Human-AI
  interaction sits with responsible AI. Keep four visible main tags and up to
  six genuinely characteristic extra tags, not blanket CFP inventories.
- Consequences: Specific deep-learning searches can find MICCAI without
  labeling it a general ML venue. LoG is centrally ML and graph/complex systems;
  L4DC is centrally control/dynamics. Existing leaf feeds remain union-based;
  family filters intentionally need not equal the union of all leaf feeds.
  Preserve full one-line family labels via layout and narrow-screen spacing.

## ADR-031: Preserve Eligibility, Provisional Dates And Irregular Recurrence

- Date: 2026-10-07
- Decision: Add the approved 13 language/retrieval/web series plus ICRA, RSS
  and SMC. Keep stable WWW and IJCNLP aliases; ISWC is Semantic Web, never
  Wearable Computers. ARR commitment deadlines are non-submission milestones.
  RSS's six-page stage 1 gates invited stage 2. ECIR resource papers get their
  own archival submission type, independent of the other abstract gates.
- Evidence: SIGIR explicitly labels its future deadlines PROPOSED, so confirmed
  meeting dates do not promote those deadlines to confirmed. SMC's proposal-
  only dates stay estimated; conflicting 2026 camera-ready blocks are omitted.
  Preserve literal ICRA PST and flag the civil-time discrepancy for review.
  LREC is biennial; NAACL/COLING/IJCNLP remain outside automatic annual rollover.
- Consequences: 113 series / 144 editions; 63 reviewed profiles; 66 ICORE,
  55 CCF and 34 acceptance mappings. Twelve new rates remain Unknown. The original
  57-candidate gap is now 42 added / 15 deferred, with ICWM separate. Deferred
  does not mean all venues are minor. Sources, workbook, tests and publication
  documentation remain synchronized; event UIDs and old date fields are stable.

## ADR-032: Align Submission Status, Countdown And Required Author Action

- Date: 2026-10-07
- Context: AAMAS 2027's closed main-track paper cutoff was counting down while
  status referred to its independent Blue Sky track; MLSys 2027 counted down to
  its portal opening rather than paper submission. Missing opening evidence
  also incorrectly suggested a known future opening.
- Decision: Define eligibility by enabling a new research contribution. Select
  the earliest required action of the next eligible route, including mandatory
  abstract/registration gates, and use that same track/action for countdown,
  collapsed milestone and eligible-row ordering. An expired mandatory gate
  closes the route to fresh submissions. Keep all other schedule milestones
  expanded, including organizer proposals, openings and camera-ready dates.
- Evidence and colors: confirmed routes are Open with recorded opening evidence,
  Scheduled submission with an explicit future opening, or Submission opportunity
  when opening is unverified. All three are green. Submission opportunity
  (estimated) is yellow, Closed to new submissions red, Deadline unannounced
  grey. Estimated prerequisites or terminal deadlines make the route estimated;
  no inferred opening becomes Open. Status explains the evidence in a tooltip.
- Closed rows: Time left says Closed, not time until a production deadline.
  Retain the next future schedule milestone as their summary and sorting key
  when showing all conferences; do not force closed rows to the bottom.
  Unannounced rows use a dash instead of a non-submission countdown.
- Consequences: AAMAS on Oct 7 targets Nov 5's mandatory Blue Sky abstract
  deadline, with opening-unverified status. MLSys targets Oct 30 and switches
  from Scheduled to Open at its published Oct 10 20:00 UTC opening. Existing
  dates, expanded schedules, YAML schema and all calendar feeds remain unchanged.

## ADR-033: Keep Clearing Accessible And Default To Submission Options

- Date: 2026-10-07
- Decision: Remove the duplicate Time series shortcut, keeping the subtopic
  inside its existing family. Give the topic tree a 20rem maximum height so
  eight collapsed families fit; expanded children scroll internally. Move
  Clear filters outside native details into the heading row so it is visible
  when collapsed, without nesting an interactive button inside summary.
- Default: Show submission options only starts checked, retaining ADR-032's
  four eligible states. Unchecking reveals closed/unannounced rows. Clear
  filters still means remove every restriction, including this checkbox,
  rather than silently restoring it to checked. It never opens the panel;
  focus stays on Clear filters when Search is hidden.
- Sharing: Group calendar download, Share on X and Star the repo in the header.
  Use a prefilled X draft with approved text and the canonical site URL, and
  a repository link for starring. Neither publishes or mutates an account
  automatically; no third-party widget script is required. Preserve Lucide
  release/license provenance and use safe new-tab relationships.
- Branding: A simple radar-only SVG with opaque white background is the favicon.
  The selected PNG logo, README banner and font remain unchanged. Copy choices
  are recorded in sharing.md. No conference data, calendar feeds or UIDs change.

## ADR-034: Keep Header Actions And Public Attribution Compact

- Date: 2026-10-07
- Decision: Order header actions Share on X, Star the repo, All events (.ics),
  with Download calendar below the last button. Align buttons at the top on
  desktop and preserve last/rightmost download placement while wrapping mobile.
  Remove the redundant On the map heading but keep the count and accessible
  map-section label. Shorten website attribution to the author's name and
  preserve all profile/license links; README affiliation remains plain text
  without the redundant department hyperlink.
- Copy: Three introduction alternatives, Conferences & Map as the recommended
  tab label, and a README-only personal-project clarification are proposals
  awaiting user selection. Current introduction/tab text stay unchanged until
  approved; site_copy.md preserves the exact choices.
- Approved follow-up: the user selected Conferences & Map and the disclaimer,
  placed at the end of README's final licensing paragraph. Only the introduction
  is pending; five new ML/AI-first alternatives highlight neuroscience,
  healthcare, complex systems and control as fields or applications.
- Final copy selection: use Find your next conference in machine learning and
  AI, or explore related opportunities in neuroscience, healthcare, complex
  systems, and control. This replaces only the website subtitle; README and
  X sharing descriptions remain independent. No copy choice remains pending.
  The user also requested ML, AI, neuroscience, and related fields in the X
  draft's opening; retain all other wording and the canonical website URL.
- Consequences: No changes to conference facts, filters, submission routes,
  map eligibility, artwork, fonts, calendar downloads or event UIDs.

## ADR-035: Compact Mobile Cards With Independent Details

- Date: 2026-10-07
- Context: Eight stacked fields make every mobile conference card too tall
  for scanning, while desktop tables still benefit from all columns.
- Decision: At widths up to 760px, initially show Conference, Submission status
  and Time left for deadlines; show Conference, Dates and Location for the map
  tab. Keep the five other cells in the same row and reveal them with an
  independent More info / Less info button. Include archived conference cards.
  Preserve the existing nested milestone arrow and all submission semantics.
- Accessibility: Native buttons have 44px minimum tap targets, aria-expanded,
  per-row aria-controls IDs, conference-specific labels and a pinned Lucide
  chevron. Only enable hiding after handlers initialize; without JavaScript
  full metadata stays visible and inert controls stay hidden.
- State: Card expansion survives sorting, filtering, tab changes, minute
  refreshes and resizing. Desktop ignores the collapsed presentation and always
  shows all original columns. Filters & search initially closes on mobile and
  opens above 760px; later resizing preserves the user's current state. Clear
  filters does not change filter or card disclosure states.
- Consequences: No data, metadata matching, calendar feeds, event UIDs, desktop
  column order, brand assets or map eligibility changes. Browser regressions
  cover both tabs, the breakpoint, keyboard, persistence and no-JS behavior.
- Approved visual refinement: reduce the full-width disclosure from 44px to
  36px with 4px vertical padding and a white resting background. Increase all
  mobile field labels to .8125rem (13px at the default root size), retaining
  bold weight and using darker grey #526267. Give the Conference row a pale
  teal #edf5f5 background, strengthen the existing 1px outline to #bdc9cc and
  increase card gaps from 10px to 14px. Avoid thick borders and shadows.
  The smaller target is an explicit compactness tradeoff from the original
  44px control, still above WCAG 2.2 AA's 24px target-size minimum:
  https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html.
  Apply the same refinement to both tabs and archived cards, never desktop.

## ADR-036: Respect Abstract-Based Venues Without Changing The Interface

- Date: 2026-10-08
- Context: Add 16 respected complex-systems/neuroscience series, including all
  five regional Dynamics Days branches, AREADNE and SfN. Some publish papers,
  some accept only abstracts, and historical proceedings are not promises for
  the current edition. The user explicitly wants the existing website intact.
- Decision: Record publication formats and caveats in edition metadata and
  dynamics_neuroscience_expansion.md. Reuse existing abstract contribution
  types, milestone labels and submission statuses. Add no publication UI,
  status type, CSS or behavior change. Preserve all eight family IDs/names/order;
  add only three characteristic leaves for artificial life, neuromorphic
  computing and systems/experimental neuroscience.
- Evidence: Meeting and deadline confidence stay independent. Confirmed host
  dates do not confirm a proxy CFP. Date-only cutoffs remain all-day events.
  Independent abstract tracks do not gate full papers. NODYCON's presented-work
  journal manuscript step is not a fresh conference submission. A preliminary
  IEEE BioCAS abstract date is not renamed as a paper deadline or a gate.
- Recurrence: SAB/AREADNE/LAC use verified biennial cadence; Europe/US and other
  verified annual series use annual cadence. No automatic projection for
  NODYCON's changed cadence, irregular CAC, missing-next-edition DDAP or ICCN's
  unresolved date conflict. The maintenance queue preserves these gaps.
- Consequences: Sixteen series/22 editions and profiles are added; old records,
  UIDs and public semantics remain stable. The workbook and generated feeds
  mirror canonical YAML. Missing ranks/rates stay unknown, not inferred from
  loosely matching acronyms or abstract acceptance.

## ADR-037: Separate Current Guides From Historical Project Memory

- Date: 2026-10-08
- Refinement: ADR-038 replaces tracked session/design diaries with local private
  notes; source evidence, current guides and technical rationale stay public.
- Context: A new agent had to reconstruct a conference update from lengthy
  status, architecture, maintenance and history files. No complete addition
  checklist or field guide explained the cross-file requirements and traps.
- Decision: Keep AGENTS.md lightweight and add a documentation index, an
  edition/deadline schema reference and a conference-addition checklist.
  Shorten status to the current snapshot and architecture to file/code ownership
  and stable contracts. Data maintenance owns refresh procedure; development
  owns executable verification/workbook/publication commands. Link to detail.
- History: Preserve dated ADRs, source audits, proposals and session entries;
  clearly distinguish them from current requirements. New session entries go
  at the top in reverse chronological order. Label superseded decisions.
- Authoring corrections: Do not fabricate a midnight opens_at from a day-only
  opening announcement. Run standalone registry validation as well as the
  build. Update dataset review metadata before generation, not after it.
  Rollover writes estimates only after review and can shift old opening metadata;
  its output is not fresh evidence. Arbitrary custom milestone types are
  schedule-only, even if validation accepts them.
- Consequences: Documentation-only work must preserve conference YAML, XLSX,
  website sources, artwork, public copy and generated output. Documentation
  tests check local links, guide coverage and executable schema examples.

## ADR-038: Keep Working Notes Local And Public Guides Self-Contained

- Date: 2026-10-08
- Decision: Ignore the root `private_notes/` directory. Put detailed session
  diaries, brainstorming, unfinished plans, personal preferences and rejected
  design/copy options there. Keep AGENTS, the handbook, evidence, current
  requirements, material release verification and technical decisions public.
- Maintenance: Private notes are optional, never an onboarding/build/CI
  dependency. Update current public guides before relying on a new local note;
  never force-add the private directory. The public documentation policy owns
  this boundary; concise branding/copy guides retain implemented choices.
- Consequences: A fresh clone remains maintainable. Private notes need separate
  backup and are not secured by Gitignore. The move removes current tracked
  diaries/proposals, not previously published Git history; no history rewrite
  is performed. ADR-006/008/037's public session-log requirements are superseded.

## ADR-039: Show Exact Cutoffs, Subscribe To Feeds, Track Successors Early

- Date: 2026-10-29
- Context: The owner approved the top five improvement proposals plus bug
  fixes after a review. Researchers could not see cutoff hours (274 of 396
  deadlines are exact), downloaded calendars never received corrections, 29 of
  129 series had no future deadline (searching "neurips" showed nothing by
  default), filtered views went blank without explanation, and re-rendering
  dropped keyboard focus every minute.
- Display: a milestone shows its clock only when it is confirmed and has an
  exact hour (`time_precision` not `date`): "20:00 UTC", "23:59 AoE" or
  "UTC-5" style offsets taken from the stored datetime, never guessed zone
  abbreviations. Estimated and date-only cutoffs keep the date with "(est.)" or
  "(time est.)" (ADR-024 unchanged). The browser adds "Your time: ..." when the
  viewer's offset differs. Recorded openings are exact and no longer inherit a
  cutoff's date-only precision. Milestone rows show date and clock above the
  label. Up to 760px the Time left cell also shows the counted-down action's
  date and label, refining ADR-035; desktop keeps the Next milestone column.
- Subscriptions: the header's rightmost action is a native "Subscribe to
  calendar" disclosure (refines ADR-034) with Google (render?cid=webcal),
  Apple (webcal), Copy link and Download for submissions.ics, calendar-all.ics
  and conferences.ics, plus topic and series pickers. Outlook has no documented
  deep link, so the menu explains Subscribe from web with a copied link. New
  permanent paths: docs/submissions.ics (supported submission types and their
  gates) and docs/series/<series-key-slug>.ics (every edition of one series,
  keyed by the exact series key so renamed editions such as LOD/AIS stay in one
  feed). Both reuse the existing VEVENT code, so UIDs are identical to the other
  feeds. Every feed carries X-WR-CALDESC, REFRESH-INTERVAL and X-PUBLISHED-TTL
  (P1D). Download links stay relative (ADR-026); subscribe links and feed
  descriptions use SITE_URL, now defined once in scripts/build_ics.py and passed
  to the client as data-site-url on the calendar menu.
- Successors (refines ADR-017): rollover may propose the next edition once all
  fresh-submission routes of the latest edition have closed, not only after the
  meeting. CADENCE_YEARS gains 32 annual and 4 biennial established series;
  irregular, joint, one-off workshop and renamed-ID series stay out. AALTD is a
  reviewed exception: an annual ECML PKDD workshop since 2015. Drafts keep the
  prior edition's last_checked (never stamped as reviewed), drop shifted
  opens_at, and --series limits --write. Thirty successors were then reviewed
  against official future-meeting pages and fact-checked: they stay estimated
  unless an official next-edition source supports a field. Closed or
  unannounced rows link to the successor ("Next: NeurIPS 2027 · ~May 2027 (est.)").
- Search and empty states: search folds accents and punctuation, requires every
  word, matches one- and two-letter words at word starts, and no longer indexes
  source URLs. Filter selections are computed once per pass. When a view is
  empty the page explains how many matching rows are closed or unannounced and
  offers Show them, Clear filters and Request a conference; a "Show N closed or
  unannounced" link and an "N active" badge on the filter summary keep hidden
  restrictions visible. Clear filters keeps ADR-033 semantics.
- Fixes: rows are moved only when out of order and focus is restored, so
  toggles and the minute refresh keep keyboard focus. Tablet tables (761-1099px)
  wrap between words with rebalanced columns. Accessibility: visible
  focus-visible outlines, 3.4:1 control borders, table captions and column
  scopes, a skip link, Home/End on the tablist, aria-controls on milestone
  toggles, reduced motion for CSS and Leaflet. Without JavaScript the conference
  table, every milestone and a short note are visible instead of "Checking...".
  The filter panel's responsive default runs inline before first paint; map and
  Giscus failures show fallbacks.
- Consequences: catalog 196 editions across 129 series; feeds grow to four
  aggregates, 43 topic, 196 edition and 129 series files. No existing UID,
  edition ID, deadline type, topic slug or status semantics changed. Browser
  regressions live in tests/venue_features.mjs.

## ADR-040: Owner Decisions And The Remaining Improvement Proposals

- Date: 2026-10-29
- Owner decisions: (1) IAPR's virtual ICPRv 2027 is not tracked. (2) The
  ICCN 2026 record is kept although its domain is suspended. (3) Structured
  Data for Health (SD4H, ICML 2026) is tracked as TS4H's successor under the
  stable TS4H series key (as LOD/AIS in ADR-019). (4) When official sources
  state conflicting cutoffs for one deadline, store the earliest stated
  instant and record an optional `cutoff_note`; the page shows an asterisk
  after the time plus the note, and calendars add it to the description. This
  supersedes "conflicts stay provisional" for cutoffs and ADR-027's preference
  for MLSys's CFP time. (5) The remaining ranked proposals were approved.
- Date-only cutoffs (refines ADR-024): a published day without an hour is still
  stored as 23:59 AoE, which drives ICS and the maintenance report. When the
  host city (cities.yml `tz`) or a real edition time zone is known, the page's
  countdown, closing and row order use 23:59 in that zone on the same day,
  which is never later than AoE; an unannounced host ("To be announced") has
  no zone. The tooltip names the zone; ICS stays all-day; explicit organizer
  offsets are kept.
- Interface: compact mobile cards put name and countdown (or dates) on the
  first row with status, next step and successor below (refines ADR-035).
  Desktop tables keep a sticky header and show topics as one wrapped line. An
  evidence line (call, dates source, review date, mode, estimate, Copy link,
  Report outdated info -> correction issue form) appears with the expanded
  schedule and in mobile More info; prior-edition links say "Previous call".
  Rows have stable anchors: #<edition-id> opens that edition and #<series-slug>
  its next edition, revealing it (clearing filters, Starred only and, for a
  past edition, opening the archive) if filters hide it. Filters, search, match
  mode, tab and toggles are kept in the query string (q, topics, families,
  size, icore, ccf, acc, match, all, starred, tab); other parameters (such as
  Giscus's sign-in return) are left alone, and starred=1 applies only where
  this browser has stars. A followed hash stays in the address bar until the
  visitor changes the view, so a reload keeps their newer filters; Back and
  Forward restore the controls from the URL; #deadline-<id> and
  #conference-<id> links are rewritten to #<id>. Clear filters resets search, filters, match mode and toggles
  (the URL then keeps all=1, because every row is shown) and removes the hash;
  the active tab is kept. Series can be starred per browser (localStorage, series key),
  with a Starred only filter and feed shortcuts. A status guide explains pills
  and markers; countdowns have screen-reader text.
- Discoverability: search-intent title/description, canonical, Open Graph and
  X card tags with a 1200x630 card (assets/branding/social-card.png, generated
  by scripts/build_social_card.mjs) served from the repository because docs/
  holds only generated output; README mentions subscriptions.
- Performance and code layout: icons come from one inline sprite, conference
  rows omit deadline JSON, land geometry is rounded to 3 decimals and Leaflet
  loads after the page logic, saving roughly 270 KB that the evidence lines,
  star buttons and status guide largely spend again (net 2.62 -> 2.61 MB,
  339 -> 336 KB gzipped, against the ADR-039 page). Client logic moved out of the Python template into
  assets/logic.js (pure, unit-tested with node:test in tests/js/) and
  assets/core.js; generator CSS moved to assets/base.css with one merged token
  set (zero computed-style differences across 18,418 elements at three widths).
- Tooling (report-only, ADR-015 unchanged): urgency-tiered maintenance report
  with markdown/json output and advisory checks, a networked source checker run
  by hand, a weekly workflow that rewrites one "Review queue" issue, and CI
  guardrails (docs drift, inline-script syntax check, pinned PyYAML,
  release_check.py, PR template). A published UID or edition ID may disappear
  only through a reviewed entry in data/retired_identities.yml; CI's identity
  check enforces this (refines ADR-004).
- Review: an adversarial review confirmed 21 findings (none high), all fixed:
  deep links into the archive or past Starred only, malformed hashes, stale
  hashes overriding newer filters, rows without a toggle hiding their evidence
  line, rollover copying cutoff notes into projections, prior-host zones on
  unannounced editions, sticky headers covering keyboard focus, an unfillable
  sprite star and a changing star label, the clipped asterisk, compact-card
  highlight and contrast, an upcoming edition without a call being tiered
  successor-missing (new call-unannounced tier), and the weekly workflow
  adopting anyone's "Review queue" issue (now limited to its own).
- Consequences: no published UID, edition ID, deadline type or topic slug
  changed. Browser regressions: tests/venue_more.mjs; Python: test_page_features.

## ADR-041: A Researcher-Facing README With Generated Screenshots

- Date: 2026-10-29
- Context: The owner asked for a README that looks professional on GitHub,
  often the first page a researcher sees. The earlier README (ADR-022/034) was
  a few plain paragraphs.
- Decision: Keep the approved pieces (banner first, the Open Venue Radar
  heading, plain-text affiliation, the final licensing paragraph with the
  personal-project clarification) and add a centred hero (subtitle, three
  badges, a short facts line, a linked screenshot) plus short sections on
  deadlines, coverage, calendar feeds, how dates are checked and how to help.
  It stays nontechnical; maintainers get one link to the documentation index.
  Screenshots are WebP files rendered from the committed page by
  scripts/build_readme_images.mjs: offline, with the clock pinned to noon UTC
  on last_updated, each on a light-teal card (the hero puts the desktop and
  phone views on one card) so they read as deliberate panels in GitHub's dark
  theme. The website subtitle now also heads README, refining ADR-034's note
  that README's description stays independent; the X draft remains
  independent. Exact structure and wording rules live in site_copy.md.
- Subtitle: the owner replaced ADR-034's final copy selection with "Find where
  to submit next: conference deadlines for machine learning and AI,
  neuroscience, healthcare, complex systems, and control." It names the task
  and what the site lists, keeps machine learning and AI first, and is shorter.
- Dark banner: at the owner's request a `<picture>` source shows a transparent
  1400x175 banner in GitHub's dark themes. Its mark is an exact palette swap of
  the current logo (border to #E6EDF3, white interior back to transparent,
  alpha unchanged) and its title is #E6EDF3. The white banner is unchanged.
  GitHub's markdown renderer moves the image out of a `<picture>` wrapped in a
  link (checked with its API), so the banner is a bare `<picture>` and is no
  longer a link; the "Open Venue Radar" heading and hero image link to the site.
- Alternatives considered: plain screenshots (white slabs in dark mode);
  side-by-side phone and menu screenshots (illegible at phone width); a table
  of families (half-width on desktop, tall cells on phones); license and
  catalog-count badges (developer noise, stale numbers); moving project_docs
  and AGENTS.md out of the repository (the owner kept them tracked).
- Consequences: Catalog size appears only as "130+ conference series", and a
  test fails if that exceeds the series count, if a README image or local link
  is missing, if assets/readme holds an unused image, or if a badge label gains
  a number. Screenshots are illustrations, refreshed when the page's look
  changes rather than on every data update. README's family labels, status
  wording, feed names, menu steps and issue-form links change together with
  the site. No data, feed or UID changes; the generated page changes only in
  its subtitle. Rerunning build_readme_banner.mjs rewrites both banners, and
  antialiasing can differ between Chrome versions, so keep the committed white
  banner unless it is intentionally refreshed.

## ADR-042: Pre-Deadline Rechecks, Review-Day Lints And One Pinned Python

- Date: 2026-10-30
- Context: The 2026-10-30 re-ranking found 17 confirmed submission routes due
  before December 8 on records last checked October 5-8, and none was queued:
  confirmed records entered the review queue only after 30 days, although late
  extensions cluster in the final weeks. The source checker classified TLS
  verification failures as `dead`, so a Python without CA certificates
  reported working organizer pages as gone, and the maintainer machine's
  default `python3` lacked PyYAML.
- Decision: the owner approved this batch with the proposed defaults.
  (1) The maintenance report adds a `recheck` tier ("Recheck before deadline")
  for records queued only because a confirmed route or its mandatory gate is
  due within 21 days and the record was last checked 10 or more days ago. A
  record queued for another reason keeps its tier. (2) An advisory flags an
  `opens_at` at exactly midnight on a route that is still open. It is not an
  error, because some portals publish midnight openings (CoRL 2026's
  OpenReview). (3) Validation rejects `last_checked` and `open_observed_on`
  later than tomorrow in UTC, and the release check rejects a future
  `last_updated`; once valid these checks cannot start failing. (4)
  `source_check.py` reports certificate failures as `tls-error`, never `dead`.
  (5) `.python-version` pins Python 3.12 for both CI workflows
  (`python-version-file`) and local environments; `.venv/` is ignored, and the
  development guide documents uv and venv setup with `certifi` as the source
  checker's optional extra.
- Consequences: report-only tooling (ADR-015 unchanged); no data, page, feed or
  UID change. The weekly Review queue issue gains a section. The thresholds are
  constants in `maintenance_report.py`; changing them needs no data migration.

## ADR-043: Portal Evidence And Untracked Tracks In Rechecks

- Date: 2026-10-30
- Context: The 2026-10-30 pre-deadline sweep (13 editions, plus ECC 2027)
  found portals whose configuration states more than their web pages, and many
  tracks without a supported submission type (demos, doctoral consortia,
  Industry Days, competitions, travel awards). `calendar-all.ics` is already
  above the roughly 1 MB size reported for Google Calendar URL feeds.
- Decision: (1) A portal's own configuration is official evidence. An
  OpenReview submission invitation's `duedate` that matches the page's day
  replaces a day-only cutoff (L4DC 2027: 23:59 AoE instead of 23:59 in
  Stockholm), and a live, unexpired invitation open to any signed-in user
  supports `open_observed_on`. A conference-wide EasyChair "open" message
  counts only for a call with one new-paper track (NICE yes, ECIR no). (2) In
  rechecks, existing schedule events are corrected (FG proposals, Dynamics
  Days US registration), new routes with a supported type are added (WWW
  resource papers), and tracks without one are mentioned in notes rather than
  added as events. (3) A touched day-only cutoff is stored at 23:59 AoE
  (ADR-040), even if it previously used a host-local proxy offset; an
  explicit organizer zone (for example Pacific Time) is kept. A general
  workshop-paper date whose meaning is unclear and whose workshops are not yet
  listed stays in notes (WWW 2027's "Accepted Workshop Paper Submission").
- Consequences: Notes name the portal evidence. Adding an untracked track as a
  schedule event later remains possible and needs no migration. A demo or
  doctoral route that is archival and open to all authors (AAMAS 2027 demos)
  stays visible only in notes until the owner decides how such tracks appear.

## ADR-044: Lean Calendar Events And Honest Countdowns

- Date: 2026-10-31
- Context: `calendar-all.ics` had grown to 1,064,162 bytes, above the roughly
  1 MB that community reports give for Google Calendar URL feeds (the owner's
  subscription still worked on 2026-10-31, so the margin, not the feed, was
  gone). Three quarters of its bytes were descriptions: scope prose and
  evidence (about 250 KB), topic lists, full titles, size and website lines.
  Titles began with two bracketed topics, so "(estimated)" sat near character
  100, where calendar apps truncate, and 21 titles read "Estimated ...
  (estimated)". On the page, estimates showed spurious precision
  ("~616d 14h"), the whole final hour read "<1h", and a background tab could
  show a stale countdown until its next 60-second timer.
- Decision: (1) Event titles are `<short title> (est.) · <label>`. "(est.)"
  follows the site's rules: a deadline uses its own confidence, else the
  edition's; a meeting is estimated only when its confidence is `estimated`,
  `not_yet_announced` or `stale` (so `announced_no_deadlines` no longer reads
  as estimated). An estimated label's leading "Estimated" is dropped. Date-only
  cutoffs lose the "(cutoff time unannounced)" title suffix; the all-day event
  and a description line carry it, worded as an estimated day when the
  deadline is estimated. (2) Descriptions hold, in order: the full title; for
  deadlines, the meeting dates and location; the status with the review day;
  date-only and `cutoff_note` lines; for deadlines, `Format:` with the
  edition's `submission_type` (often the only readable non-archival caveat,
  e.g. LoG extended abstracts, SAB poster abstracts); the source, labelled
  "Previous edition's page" instead of "Official source" when its URL names
  only earlier years (ADR-040's "Previous call" rule); a Venue Radar link to
  the edition row (`#<edition-id>`); and the edition's Notes in full. Scope
  prose and evidence, additional topics, size and website leave the feeds.
  The site does not display scope profiles either: they stay in
  `data/conference_scopes.yml`, where they drive search and topic matching.
  (3) The four display topics travel as `CATEGORIES`, each escaped on its own.
  Topic feeds still match the scope union (ADR-028's matching is unchanged;
  only its clause about ICS descriptions is refined). (4) A unit test keeps
  every feed below 1,000,000 bytes (`FEED_SIZE_LIMIT`). (5) Countdowns: exact
  deadlines show `2d 5h`, then `5h 20m` on the last day and `43 min`, then
  `<1 min`, in the final hour. Estimated deadlines show one coarse unit
  (`~1 hour` at least, `~5 days`, `~3 weeks`, `~5 months`, `~2 years`), and the
  status guide's example became `~3 weeks · (est.)`. A confirmed day with an
  unannounced hour keeps exact units behind `~`. Screen-reader text follows the
  same units. The page re-renders on each wall-clock minute (rescheduling even
  if a render throws) and at once when a tab becomes visible or returns from
  the back/forward cache.
- Identity: UIDs, dates, URLs, feed names and file paths are unchanged
  (671 -> 671 UIDs). Subscribers see retitled events on their next refresh,
  without duplicates.
- Encoding: the title separator ` · ` (U+00B7) is the feeds' only non-ASCII
  character. RFC 5545 makes UTF-8 the default, but GitHub Pages serves
  `.ics` as `text/calendar` without a charset, so a client that guesses
  Latin-1 would show `Â·`. If a real client does, switch the separator to an
  ASCII one; the description already uses commas.
- Alternatives considered: splitting or pruning the aggregate feed (changes
  what subscribers receive); keeping topic prefixes (they push the estimate
  marker out of view); dropping Notes or the format line (hides non-archival
  and publication caveats); keeping "~Xd Yh" for estimates.
- Consequences: `calendar-all.ics` is 735,061 bytes (-31%), about 265 KB of
  room for catalog growth. Outlook may list CATEGORIES as uncoloured
  categories; Google and Apple ignore them. Not yet checked in real calendar
  apps: the owner's next calendar sitting should confirm the new titles, the
  separator and CATEGORIES in Google, Apple and Outlook. Showing scope
  profiles on the site is a separate, unscheduled idea.

## ADR-045: Notes Once Per Edition In Calendar Feeds

- Date: 2026-10-31
- Context: The owner approved 44 related venues (60 edition records). With
  them, `calendar-all.ics` grew from 735,061 to 1,209,059 bytes and ADR-044's
  1 MB test failed. Notes were 433 KB of it, because each edition's notes
  repeated on every milestone; CATEGORIES were 107 KB.
- Decision: refine ADR-044 (2). An edition's Notes appear once, on its
  meeting event. Deadline events keep the full title, meeting dates and
  location, status, date-only and `cutoff_note` lines, the `Format:` line
  (publication and non-archival caveats), the source and the Venue Radar row
  link. CATEGORIES stay, as approved. `calendar-all.ics` is 863,838 bytes.
- Alternatives considered: Notes also on fresh-submission deadlines (about
  1.02-1.06 MB, depending on whether mandatory gates keep them; still over); truncated Notes (about 1.0 MB); also dropping
  CATEGORIES (about 754 KB); pruning past editions from the aggregate feeds.
  The last two remain the next levers and need the owner's decision.
- Consequences: `deadlines.ics` and `submissions.ics` contain no meeting
  events, so they carry no Notes; readers follow the row link. The site does
  not display Notes either, so they are visible only on meeting events and in
  YAML; showing them on the site is an open idea. About 136 KB of headroom
  remains below the test's limit. UIDs, titles and dates are unchanged.

## ADR-046: Cross-Series Successors

- Date: 2026-10-31
- Context: IEEE SPS replaced its ASRU and SLT workshops with one new
  conference, ASLI (first edition Singapore, Nov 29-Dec 4, 2027). The owner
  chose to track ASLI as their successor. Successor links followed only the
  same series key, and reusing ASRU's or SLT's key would make ASLI inherit a
  rank that belongs to a different venue (ASRU: ICORE C, CCF C; SLT: CCF C).
- Decision: ASLI is its own series. An edition may declare
  `continues: [<series>, ...]`; validation requires distinct, existing series
  other than its own. The site links each named series' latest edition to that
  edition when it has no later edition of its own and the successor starts
  later (SLT 2026 and ASRU 2025 now show "Next: ASLI 2027"). Ranks, families,
  scopes and series feeds stay per exact series; ASLI's scope text names ASRU
  and SLT so search finds it.
- Consequences: subscribers of the ASRU or SLT series feeds do not receive ASLI
  events; they subscribe to ASLI's own feed. No UID or existing record changed.

## ADR-047: Archival Option Tag And Filter

- Status: Accepted by the owner on 2026-11-05, as drafted, including the
  public wording. Implemented 2026-11-05 (see Implementation below).
- Date: 2026-11-05
- Context: The owner wants a researcher with a new paper to find conferences
  whose proceedings can publish it archivally, by turning on one filter
  (requested 2026-10-30; per-conference tag chosen over per-track marks for
  simplicity). ADR-036 kept publication formats in notes only; ADR-044 and
  ADR-045 show `submission_type` as a Format line in calendar events, but the
  site shows no publication information and Notes are not displayed at all.
- Decision, definition: a series "has an archival option" when, in its
  latest edition with a published call, at least one track that accepts new
  research papers (a supported fresh-submission type) publishes accepted
  papers in archival proceedings or a journal of the conference itself (for
  example ACM DL, IEEE Xplore, PMLR, Springer LNCS, LIPIcs, IFAC-PapersOnLine,
  ACL Anthology, a journal special issue). Rules agreed with the owner
  (2026-11-05):
  1. Opt-in or opt-out archival publication counts (EAAMO, ECAF, WSDM and
     ASLI "Findings"): the author can choose it.
  2. Only fresh-submission tracks count. Doctoral consortia (PhD students
     presenting thesis plans to mentors), organizer proposals, talks about
     already published journal papers and student-only competitions cannot
     settle Yes. Papers published only by a satellite workshop's own
     proceedings (for example IUI workshops in CEUR) do not count; the
     conference's own proceedings or journal must publish them.
  3. A value from the latest published call is shown as confirmed. When the
     next edition's call is not out yet, the value from the previous edition
     is shown as estimated ("Yes (est.)", "No (est.)"), like other estimates
     on the site, and the review queue re-flags it once the new call appears.
  4. (Owner, 2026-11-14) A call that declares its own proceedings
     non-archival settles No even though it publishes them. CogSci 2027
     says its online proceedings are "not considered archival" for later
     journal submission.
- Values: `Yes`, `Yes (est.)`, `No`, `No (est.)`, and Not checked yet (no
  entry: the default, never shown or filtered as No). Never inferred from the
  free-text `submission_type`, ranks or OpenReview use.
- Storage: a new `data/archival_options.yml`, one entry per exact series,
  joined at build time like ranks and rates:
  `archival: yes|no`, `estimated: true|false`, `track` (the qualifying or
  checked track, short), `source_url` (official call), `source_year` (edition
  whose call was read) and `checked` (review day). Validation: known series,
  HTTPS source, `source_year` not after the latest tracked edition, `checked`
  not in the future, and `estimated: true` whenever `source_year` is earlier
  than the series' next upcoming edition.
  Refinement (2026-11-05, implementation): to keep validation independent of
  today's date, the "(est.)" label is derived per row: a value is shown as an
  estimate when `estimated` is true or when `source_year` is earlier than that
  row's edition year. The validator therefore checks only fixed facts (known
  series, yes/no, boolean `estimated`, non-empty `track`, HTTPS source,
  `source_year` from 2015 to the latest tracked edition, `checked` not in the
  future, optional non-empty `note`). Logic lives in
  `scripts/archival_options.py`.
- Interface: a small tag on each row and mobile card ("Archival option",
  "Archival option (est.)", "Non-archival", "Non-archival (est.)"; nothing
  when not checked). One new filter checkbox, "Archival option", shows Yes and
  Yes (est.) and combines with the other filters; it is kept in the page's
  link (`archival=1`). With it on, the result line adds "N conferences not
  checked yet are hidden". Status, countdown and ordering do not change.
- Public wording (owner approval required; also recorded in site_copy.md):
  - Filter description: "Conferences where at least one track for new
    papers can be published in archival proceedings or a journal (for
    example ACM DL, IEEE Xplore, PMLR, LNCS). Not every track is archival:
    check that the deadline shown belongs to an archival track. (est.) means
    it is based on the previous edition; the new call is not out yet."
  - Tag tooltip: "At least one track for new papers offers archival
    publication; you may need to choose it when submitting. Check which
    track the deadline shown belongs to." Tooltips do not show on phones, so
    the filter description carries the caution.
- Calendar feeds: the Format line gains "Archival option: Yes (est.)" (or the
  current value) when the series has one.
- Maintenance: the weekly review queue gains an advisory for series with an
  open deadline and no value, and for confirmed values whose `source_year` is
  older than a newer edition with a published call.
- Rollout: (1) owner approves this ADR and wording; (2) values are researched
  from official calls, one agent drafting and an independent agent verifying,
  series with open deadlines first; (3) tag, filter, feed line and tests.
  The filter ships only once every series with an open deadline has a value.
- Supersedes: ADR-036's "Add no publication UI" for this tag and filter only.
  On approval, update AGENTS.md ("Abstract-only publication caveats belong in
  notes/docs"), data_schema.md ("Do not add a publication column, badge ..."),
  architecture.md, data_maintenance.md, conference_scopes.md,
  implementation_status.md, dynamics_neuroscience_expansion.md and the
  roadmap milestone.
- Implementation (2026-11-05): research ran as planned (30 batches of six
  series; one agent drafted from official calls, an independent agent
  re-checked; 3 source links corrected, no value changed). Owner decision the
  same day, "papers only": citable abstract volumes (DOIs, ISBNs, journal
  supplements, Zenodo deposits) do not make an abstract-only meeting
  archival, so CNS CogNeuro, OHBM, International BCI Meeting and CNS* are No
  alongside Bernstein, COSYNE, AREADNE and SfN. BIOMAG, whose official pages
  state no publication, is No (est.). Dynamics Days CAC and ICCN stay Not
  checked yet; neither has an open deadline. Result: 174 of 176 series have a value in
  `data/archival_options.yml` (144 yes, 30 no) and the evidence file
  `project_docs/archival_research/archival_options_2026-11-05.json`. Entries
  may also carry an optional `venue` (publisher or proceedings) and `note`.
  Placement (owner, 2026-11-05, after first release): the Conference cell
  holds only the name and star. The tag sits under the submission status in
  Upcoming Deadlines (visible on collapsed phone cards) and under the dates
  in Conferences & Map; no column was added (a separate column was
  considered and dropped to save width). Tips use a shared instant bubble
  (`data-tip`, `initializeTips` in site.js) that opens on hover, keyboard
  focus or tap, because native `title` tips wait about a second, are missing
  in some embedded browsers and never show on phones. A confirmed
  "Non-archival" tag has no tip; estimates add "(est.) means it is based on
  the previous edition; the new call is not out yet." from the approved
  filter text. The filter is a full-width row under the filter grid with the
  approved description as visible text. Deadline events carry the value on
  their Format line: "Format: ...; Archival option: Yes (est.)".
  `maintenance_report.py` adds an "Archival option" backlog:
  series with a new-paper route and no value, values read from an older call
  while a newer edition has confirmed dates, and estimated values.
- Alternatives considered: per-track archival marks (more precise, more
  complex); inferring from `submission_type` (unreliable); counting satellite
  workshop proceedings (does not match the use case); hiding estimates
  (would leave most series unknown between calls).

## ADR-048: A Review Queue That Lists Only Doable Work, And Size Guardrails

- Status: Accepted 2026-11-14 (internal tooling; no public behavior or data
  change, so no owner approval was needed under AGENTS.md).
- Date: 2026-11-14
- Context: The 2026-11-14 improvement audit found that the weekly "Review
  queue" issue was mostly noise. Of 65 advisories, 64 were `old-year-url`
  hits on prior-edition evidence that `source_urls` deliberately keeps. The
  scope backlog requeued every profile older than 30 days (150 of 176 series).
  The archival backlog flagged values whenever a newer meeting had confirmed
  dates, even though its call was not out. ASRU appeared as "successor missing"
  although ASLI `continues` it (ADR-046). Meanwhile `calendar-all.ics` is at
  91% of the 1 MB feed limit, and the page is about 450 KB gzipped.
- Decision:
  1. `old-year-url` checks only a confirmed record's `cfp_url` and the
     sources of its confirmed deadlines, one line per edition.
  2. One successor rule, `catalog_metadata.successor_map`, serves the site's
     "Next:" links and the queue, so `continues` successors count.
  3. `validate.call_is_out(edition)` (a confirmed fresh-submission route)
     gates re-reads: archival values (refines ADR-047's queue rule) and scope
     profiles are requeued for an earlier source year only when a newer call
     is out. Scope age has its own limit, `--scope-max-age-days` (default 365).
  4. The report adds a read-only "Rollover ready" preview and a stateless "New
     this week" list (tiers entered since the same data a week earlier). The
     weekly issue collapses Later and Schedule only into `<details>`. The
     issue title stays "Review queue", because the workflow finds it by title.
  5. `release_check.py` adds a non-blocking `size budgets` check: WARN when
     any feed reaches 90% of `FEED_SIZE_LIMIT` (with an estimate of how many
     editions still fit), or the page exceeds 480 KB gzipped.
  6. Conferences-tab rows no longer repeat `data-search`. They read the
     leading `data-search-base` characters (UTF-16 length) of the same
     edition's deadline row, which always starts with the same text. Search
     results are unchanged. The page shrinks by about 219 KB raw, or 62 KB
     gzipped (to about 390 KB).
- Consequences: The 2026-11-14 queue shows 8 advisories instead of 65, 62
  scope items instead of 150, 12 archival items instead of 36, and ASRU is no
  longer orphaned. Tests cover each rule.
- Alternatives considered: deleting prior-edition URLs from `source_urls`
  (loses cited history); a blocking size check (the hard limit already fails
  the tests); putting counts in the issue title (would break the workflow's
  lookup by title).

## ADR-049: Content-First Filters And Compact Phone Cards

- Status: Accepted by the owner on 2026-11-14 ("Build it as shown", from
  rendered before/after mockups at 1440x900, 1280x720 and 390x844).
- Date: 2026-11-14
- Context: With Filters & search open by default above 760px (the 2026-10-07
  refinement of ADR-033/035), no deadline row was visible at 1440x900 or
  1280x720; the first row started at 836px. Phone cards had a median height
  of about 202px, so one card fit per screen. Search was hidden inside the
  collapsed panel on phones.
- Decision:
  1. An always-visible bar holds Search (placeholder "Search conferences,
     topics, cities"), eight family chips and an "Archival option" chip.
     Chip names come from a new required `chip` field in
     `data/topic_families.yml` (validated, at most 18 characters). Each chip
     mirrors an existing control (the family toggle or the archival box) and
     shows `aria-pressed` true, false or mixed (some subtopics selected). The
     URL keys, filter logic and Clear filters are unchanged.
  2. The former panel becomes "More filters" (hint: "Size · ICORE · CCF ·
     acceptance rate · subtopics"). It starts collapsed at every width and
     opens automatically when the link carries `size`, `icore`, `ccf`, `acc`,
     `topics` or `match`. Its badge counts only restrictions hidden inside
     it. The archival description stays visible inside it, and it is the
     archival chip's tooltip. Clear filters returns focus to search.
  3. Phones (760px and below): Share and Star become icon-only buttons with
     44px targets, keeping their accessible names. The archival tag sits
     beside the status. The full-width More info bar becomes a 44px chevron
     in the card corner, with the same aria-expanded/aria-controls behavior.
- Consequences: Measured with the clock frozen at 2026-11-14:
  - 1440x900: from 0 to 5 full deadline rows visible.
  - 1280x720: from 0 to 3.
  - Phone cards: median height from 202px to 144px.
  - Phones: search is always visible. The first card starts about 40px lower
    than before, because the search box is now shown.
  - The chips fit on one line from 1280px; they wrap on tablets and scroll
    sideways on phones.
  - No data, feed, URL key or UID changes. This supersedes the 2026-10-07
    "filters open by default above 760px" refinement and refines ADR-034's
    mobile header and ADR-035's mobile disclosure control.
- Review fixes (2026-11-14, independent accessibility and behavior review):
  - The second card row now reserves the chevron's width and height. A less
    specific rule had lost to ADR-040's compact-card padding, which let status
    text and the Dates-cell archival tag run under the chevron.
  - Phone chips draw their focus ring inside, because the sideways-scrolling
    chip row clipped the outer ring.
  - "All selected families" counts in the badge only when two or more
    families are chosen.
  - `tests/filter_bar.mjs` checks for chevron overlap on both tabs at 320,
    390 and 760px.
- Alternatives considered: keeping the panel open with less vertical space
  (still no rows at 1280x720); hiding search on phones (the slowest route to a
  venue); a separate chip filter state (two sources of truth).

## ADR-050: Venue Facts In The Expanded Row

- Status: Accepted by the owner on 2026-11-14, after a rendered mockup. The
  owner asked for the summary to need a click, and for a clear + indicator on
  the right.
- Date: 2026-11-14
- Context: 125 sourced scope profiles were only searchable, never shown. The
  archival tag (ADR-047) says whether a venue has an archival option, not
  which track or where papers are published.
- Decision: An expanded deadline row (on phones, under More info) shows,
  below the milestones and above the evidence line:
  1. A visible archival line: "Archival track: <track> · <venue>", or
     "Non-archival: <track>". Estimates add "(est., from the <year> call)".
     Non-archival rows show the track, not the stored venue text, which is
     written in maintainer shorthand ("none stated ...").
  2. A closed native disclosure, "About this venue", with a + on the right
     (− when open, the same cue as the topic families). It shows the series'
     sourced scope summary, plus "(from the <year> call)" when the profile
     predates the edition.
  Collapsed rows are unchanged, because every visible row has an expand
  toggle. Without JavaScript the block is shown in full. Edition notes stay
  off the site (maintainer voice).
- Consequences: The page grows from about 390 KB to 402 KB gzipped, within
  the 480 KB budget. No data, feed, URL or UID changes.
- Alternatives considered: showing the summary open (long on phones);
  putting the archival line behind the toggle too (it answers "will it count?"
  and is short); a left arrow (the owner preferred a right-side indicator).

## ADR-051: "Due Within" Time-Range Buttons

- Status: Accepted by the owner on 2026-11-14 ("Build them", from rendered
  mockups).
- Date: 2026-11-14
- Context: The default Upcoming Deadlines view lists about 150 editions. Most
  are estimates a year or more away, so "where can I submit in the next few
  months?" meant scrolling past them. The roadmap listed deadline-window
  planning filters as a later idea.
- Decision:
  1. Beside "Show submission options only", a labelled group "Due within"
     offers 30 days, 90 days, 6 months (180 days) and Any (the default). It is
     shown on Upcoming Deadlines only.
  2. A range keeps a deadline row only when its next eligible submission
     action (the same one the status and countdown use, including mandatory
     gates and estimates) is due within the window, ending at the instant
     exactly N days from now. Rows with no upcoming submission action are
     hidden while a range is active, so "Show N closed or unannounced" is not
     offered then.
  3. The link keeps `within=30|90|180`; any other value means Any. Clear
     filters and a deep link to a hidden row reset it to Any. It is a visible
     control, so the More filters badge does not count it.
  4. Layout: one toolbar line at 1280px and wider. From 761 to 1439px the
     result count stacks above its link. The hidden "Show N closed" link keeps
     its space (invisible and not focusable), so choosing a range never moves
     the table. On phones the label sits above the
     four buttons, which share one row of targets at least 36px tall.
- Consequences: On 2026-11-14 the ranges show 18 (30 days), 51 (90 days) and
  99 (6 months) of the 151 open options. No data, feed or UID changes. Pure
  helper `withinWindow`, with unit tests and `tests/horizon.mjs`.
- Review fixes (2026-11-14, independent review): only the exact link values
  count (`090`, `+90` and `0x1e` mean Any); the buttons are hidden without
  JavaScript like the other script-only controls; the table jump at
  1321-1439px and on tablets is removed. `tests/horizon.mjs` covers each.
- Alternatives considered: an "after date" bound for rejection planning
  (deferred until more notification dates are stored); month dividers in the
  list; applying ranges to the Conferences tab (it is ordered by meeting
  date, not by deadline).

## ADR-052: Retire The XLSX Review Mirror

- Status: Accepted by the owner on 2026-11-17 ("remove it, I dont use it").
- Date: 2026-11-17
- Context: `data/core_conferences_normalized_tags.xlsx` mirrored each series'
  latest edition, the topic vocabulary and the scope profiles for review in a
  spreadsheet. It was never canonical and nothing built from it, but every
  data change carried a manual export, sync and re-import step that needed an
  optional Node artifact tool outside the release check. The owner said on
  2026-10-31 that they no longer used it.
- Decision: Delete the workbook, `scripts/export_catalog.py` and
  `scripts/sync_workbook.mjs`, and the workbook steps from the maintenance,
  addition, development and scope guides, AGENTS.md and the pull-request
  template. Workbook clauses in earlier ADRs and dated reviews stay as
  history and no longer apply. Do not recreate a mirror; YAML is the only
  data store.
- Consequences: No data, site, feed or UID changes. Three tests that checked
  the export payload now check the same coverage (tracked series, scope
  profiles, no rank inheritance) against the YAML directly. The file remains
  in git history if it is ever needed.
- Alternatives considered: freezing it as a dated snapshot (still invites
  stale reads and keeps the tooling); keeping it synchronized.

## ADR-053: Leave Past Editions Out Of The Combined Feeds

- Status: Accepted by the owner on 2026-11-17 ("leave past editions out of
  the combined feeds").
- Date: 2026-11-17
- Context: `calendar-all.ics` reached 913,523 bytes (91% of the roughly 1 MB
  Google Calendar URL-feed limit; ADR-044), leaving room for about 24 more
  editions. ADR-044/045 named two levers: drop CATEGORIES or prune past
  editions. The owner chose pruning.
- Decision:
  1. An edition is past when its meeting's last day and every recorded
     milestone's day are before `data/metadata.yml`'s `last_updated`. The
     reviewed date, not the build day, keeps builds deterministic; the combined
     feeds change only when the dataset is reviewed.
  2. `calendar-all.ics`, `deadlines.ics`, `conferences.ics`,
     `submissions.ics` and every `tags/` topic feed leave out past editions.
     Topic feed files follow every edition, so no topic URL disappears.
  3. Per-edition feeds (`conferences/<id>.ics`) and series feeds
     (`series/<slug>.ics`, "all editions") keep every edition unchanged.
  4. `check_identity.py` reads `calendar-all.ics` plus every per-edition
     feed. A UID still counts as published while any feed carries it, so a
     past edition leaving the combined feeds needs no retirement entry.
- Consequences: On the 2026-11-14 data, 61 of 260 editions are past;
  `calendar-all.ics` is 722,109 bytes (72%). Subscribers to the combined or
  topic feeds see those past events removed from their calendars at the next
  refresh; series and edition subscribers keep them. UIDs, edition IDs and
  the site are unchanged. Tests cover the cutoff rule, the pruned feeds, the
  stable topic feed set and the identity check.
- Alternatives considered: dropping CATEGORIES (smaller gain, loses topic
  metadata; still available); pruning by build day (non-deterministic, would
  break CI's drift check); pruning series feeds too (they promise every
  edition).

## ADR-054: Maintained Decision Dates And Announced Next Editions

- Status: Accepted by the owner on 2026-11-18 ("Start with 1 and 2", from the
  ranked improvement list).
- Date: 2026-11-18
- Context: Only 28 of 114 open main-paper editions stored when authors hear
  back, so no fallback plan could rest on the data. Twelve to fifteen series
  had no future edition, and the maintenance guide said to add a next edition
  "only from an official announcement" while the roadmap allowed cadence
  projections.
- Decision:
  1. Every edition with an upcoming `full_paper` or `regular_paper` deadline
     should store a `notification` (schedule-only) milestone for its main
     track. Take it from the edition's own call when published. Otherwise
     project it, `estimated`, from the previous edition's official decision
     date, shifted by the same number of days as the stored paper deadline;
     when that previous deadline was extended, use the original
     (pre-extension) deadline and decision pair. The source is the previous
     edition's page.
  2. The maintenance report lists editions still missing one ("Decision
     dates", soonest paper deadline first).
  3. Validation rejects a `notification` before the edition's first
     fresh-submission deadline or after `conference_start`.
  4. A next edition is added only when an official source announces it (a
     next-edition site, host city, dates or a society listing). Its meeting is
     `confirmed` only when official dates and place exist; deadlines stay
     projections until its call is out. Hosting calls (bids) are not
     announcements.
  5. Adding a decision date does not advance `last_checked`.
- Consequences: The 2026-11-18 review added 81 decision dates (16 confirmed,
  65 estimated) and ECC, ICASSP and CVPR 2028; 6 editions remain in the
  queue. New UIDs only; none removed. See review_2026-11-18.md.
- Alternatives considered: shifting by the meeting-date gap (insensitive to
  extensions but further from the deadline-driven schedules organizers use);
  leaving decision dates best-effort; projecting next editions for every
  cadenced series without an announcement.

## ADR-055: Show What An Estimate Rests On

- Status: Accepted by the owner on 2026-11-18 ("continue with 3 and 4", item 3
  of the ranked list: "Last edition: Jan 28, 2026" under estimated rows).
- Date: 2026-11-18
- Context: About half of open main-paper editions are estimated (NeurIPS,
  ICLR, UAI among them), and the site said only "(est.)". The data already
  holds the confirmed dates the projections come from.
- Decision:
  1. Under each estimated milestone in the expanded schedule, show "Last
     edition: <date>": the same milestone type in the nearest earlier edition
     of the series where it was confirmed, linked to that milestone's source.
     An estimated meeting start cites the last confirmed meeting and its
     website. Confirmed rows, and rows with no confirmed precedent, show
     nothing.
  2. The line appears only in expanded rows (and always without JavaScript),
     so collapsed rows and phone cards keep their ADR-049 height.
  3. Estimated rows drop a stored label's leading "Estimated", as calendar
     titles already do (ADR-044).
- Consequences: 213 lines on 2026-11-18, about 2.5 KB gzipped. Built at
  generation time from existing data (`_previous_dates`); no data or feed
  change. Tests: `ProvenanceTests` and `tests/provenance.mjs`.
- Alternatives considered: per-milestone source links on every row (adds
  about 1,100 links for little gain over the evidence line); showing the line
  in collapsed rows (taller cards).

## ADR-056: Count Visits With The Owner's Google Tag Manager Container

- Status: Superseded by ADR-071 on 2026-12-24. Accepted by the owner on
  2026-11-20 ("add the following snippet on venue radar, so I can track the
  traffic using google analytics").
- Date: 2026-11-20
- Context: The owner wants traffic statistics. The page is static and had no
  third-party script besides the optional, lazily loaded Giscus client.
- Decision:
  1. `docs/index.html` loads the owner-supplied snippet first in `<head>`:
     `gtm.js?id=GTM-MKS3WJCL` (constant `GTM_CONTAINER_ID` in
     `scripts/build_site.py`) plus the `dataLayer`/`gtag('js', ...)` stub.
     The container, not the page, decides what is measured; on 2026-11-20 it
     held a GA4 Google tag (`G-QRXSH04HL6`) with enhanced measurement.
  2. No calendar, filter, map or feed feature depends on it; blocking it
     (ad blockers, tests) changes nothing on the page. ICS feeds carry no
     tracking.
  3. Browser checks abort `www.googletagmanager.com` requests, as they do
     Giscus, so local runs never send statistics.
- Consequences: The first runtime request to a Google host. There is no
  consent banner: tags, cookies and consent settings are managed in the GTM/GA
  consoles by the owner, outside this repository. Verified 2026-11-20: over
  http the page loads the container (200) and sends a GA4 `page_view` to
  `region1.google-analytics.com`, with no page errors. Test:
  `tests/test_analytics_tag.py`.
- Alternatives considered: the classic GTM snippet with a `gtm.start` push
  (not needed; the supplied snippet fires the GA4 page view); a cookieless
  counter (not what the owner asked for).

## ADR-057: Identity v2, Ping Tile Mark, New Type And Dark Mode

- Status: Accepted by the owner on 2026-11-21, after reviewing four rendered
  design books (private, linked from the local design notes). The owner chose
  the "Sweep" system with the "Ping tile" mark ("Ping tile"), approved the
  phase 1 plan, the font downloads, the larger page budget ("Yes, both") and
  the shared chevron for "About this venue" ("Yes, use chevron").
- Date: 2026-11-21
- Context: A design audit found a raster logo with a different favicon,
  Audiowide (a 2012 techno display face) for the title, an unloaded body font,
  38 font sizes, 51 hard-coded colours, four teals, two indistinguishable
  status greens, four disclosure styles and no dark mode.
- Decision (phase 1, presentation only):
  1. Mark: the Ping tile, a petrol-teal rounded tile with clipped
     background-coloured ripples and a coral blip, as SVG
     (`assets/venue-radar.svg`). `assets/favicon.svg` is its 16 px variant
     (outer ring dropped) with a dark-scheme media query. Social card and
     README banners are re-rendered from it. In dark mode the tile is
     #22989D and the blip #E8787D, the light coral's hue (owner's choice,
     2026-11-21, over a lighter #F0A3A0).
  2. Type: Sora 600 for the wordmark only, Inter (variable) for the interface,
     Geist Mono for countdowns, cutoff times and rank codes. All SIL OFL 1.1,
     Latin subsets from the Fontsource 5.3.0 packages, embedded in the page
     as Audiowide was (no third-party font request). Audiowide is removed.
  3. Colour: one OKLCH petrol-teal scale for interactive elements, slate
     neutrals, a separate status palette (shape + label, never hue alone),
     amber countdowns under 7 days and coral under 48 hours. The page follows
     `prefers-color-scheme` with a designed dark theme; there is no manual
     toggle.
  4. Components: one chevron disclosure idiom. "About this venue" and the
     topic families use the right-side chevron instead of +/− (updates that
     detail of ADR-050; the disclosure stays closed and on the right). Topic
     families keep their left marker, which is the expand target beside the
     checkbox label.
     Conference names are underlined only on hover/focus; ranks are neutral
     badges. Every status pill now carries a shape (filled dot, ring, half
     dot, dashed ring, bar, dotted ring), which supersedes the 2026-10-07
     refinement that removed the leading dot from Open statuses.
  5. Two presentation-only script changes: the countdown element carries
     `data-urgency` (`calm`, `soon` under 7 days, `final` under 48 hours), and
     the map reads its colours from CSS tokens and follows the colour scheme.
  6. The page gzip budget in `scripts/release_check.py` rises from 480 KB to
     540 KB for the embedded fonts (about 83 KB of WOFF2).
- Not changed: data, feeds, URLs, UIDs, labels, filters, sorting, layout
  order. The filter rail, 90-day runway, agenda view and theme toggle are
  later, separately approved phases.
- Consequences: The generated page grows by roughly 70 KB gzipped. Browser
  checks cover light and dark schemes.
- Alternatives considered: the "Scope" and "Almanac" concepts; system font
  for body text to stay under 480 KB (rejected for cross-platform
  consistency); loading fonts from Google Fonts (rejected: third-party
  request).

## ADR-058: Left Filter Rail On Wide Screens

- Status: Accepted by the owner on 2026-11-21 ("start phase 2"; choices:
  rail from 1200 px, search at the top of the rail, no collapse button,
  phones unchanged). Phase 2 of the identity v2 plan (ADR-057).
- Date: 2026-11-21
- Context: Above the tables, the ADR-049 bar plus the More filters panel push
  the first rows down, and the most-used filters (families, archival, ranks)
  sit behind a disclosure. Wide screens have spare horizontal room.
- Decision:
  1. From 1200 px the filter section becomes a sticky left rail (272 px)
     beside the tables, on both tabs. It holds, in today's order: Search,
     the topic families with their subtopics, Size, ICORE, CCF, Acceptance
     rate, the Archival option with its always-visible note, Match, and
     Clear filters. These are the existing controls; filter logic, URL keys,
     the chips' single source of truth and Clear filters (focus returns to
     search) are unchanged.
  2. In the rail, the family and archival chips are hidden (the rail shows the
     boxes they mirror) and More filters is shown open without its summary.
     A small script opens the panel while the rail is shown and closes it
     again only if it opened it, when the window narrows. This amends
     ADR-049's "starts collapsed at every width" for 1200 px and up. The
     section's existing heading, "Filters and search", becomes visible as the
     rail's label. Without JavaScript the filter section stays hidden and the
     tables span the full width.
  3. Below 1200 px, including phones, the ADR-049 bar, chips and collapsed
     More filters are unchanged.
- Consequences: The tables lose about 300 px of width at 1200 px and up, so
  some rows wrap more. The balanced tablet column split (formerly 761-1099
  px) now applies at every width from 761 px; table countdowns are 13 px Geist
  Mono and small-tablet (761-899 px) status pills are tighter. Together these
  remove cell overflow that ADR-057's mono countdowns and shaped pills had
  introduced at 761-800, 1100-1199 and 1600+ px (measured 0 overflowing cells
  from 800 to 2400 px; five long topic words at 761-780 px predate v2). Measured at 1440x900: the first deadline row starts
  at 331 px (was about 440 px). The rail scrolls on its own when it is taller than the
  window. No data, feed, URL key, label or UID changes.
- Alternatives considered: search at the top of the results column (moves
  markup and tab order); a collapse button remembered per browser and a phone
  filter sheet (new behaviour; deferred to phase 3); series counts per family
  (static counts could be misread as filtered counts).

## ADR-059: Phase 3 Reading Aids, And "About This Venue" On Phones

- Status: Accepted by the owner on 2026-11-21 ("Continue with phase 3, but
  push the horizontal 90 days runway line for a phase 4"; "make sure to make
  it visible", about "About this venue" on phones). Phase 3 of the identity
  v2 plan (ADR-057, ADR-058).
- Date: 2026-11-21
- Context: Book 4 proposed reading aids beyond the restyle. Separately, on
  phones "About this venue" needed two taps (More info, then the inner
  schedule toggle) because its reveal rule only matched desktop's expanded
  rows; ADR-050 intended it under More info.
- Decision:
  1. "About this venue" (and the archival track line) show as soon as a phone
     card's More info is open. Desktop is unchanged.
  2. Horizon bar: a 64 px bar under each countdown shows the share of a
     90-day window still left (longer = more time), in the urgency colour;
     estimated deadlines are hatched. `horizonFraction()` in `logic.js`.
  3. "/" focuses search unless the reader is typing; pointer devices from
     761 px show a quiet "/" hint in the empty search box.
  4. Theme toggle in the header: follows the system, light, or dark; the
     choice is kept in `localStorage` (`venue-radar:theme`) and applied by a
     head script before the first paint. The map follows it.
  5. Rail collapse (1200 px and up): "Hide filters" shrinks the rail to a
     strip with a count of active filters; kept in `venue-radar:rail`.
  6. Phone filter sheet (760 px and below): an open More filters panel is a
     full-screen dialog with Close, Escape, a focus trap and "Show N
     conferences". Filters still apply at once; the button only closes it.
     A link that opens More filters opens the sheet on phones.
  7. Agenda layout: a "View: Table | Agenda" switch above the deadlines. The
     agenda reuses the same filtered, sorted rows with a date margin and
     "This week" (under 7 days), "Next 30 days" and "Later" headings. Table
     is the default and the no-JS view; `view=agenda` in the link, and the
     choice is kept in `venue-radar:view`.
  8. Script-only controls (theme, view switch, rail toggle) are hidden
     without JavaScript.
- Not changed: data, feeds, filters, URL keys (one new optional key, `view`),
  labels of existing controls, calendar UIDs.
- Deferred to phase 4: the 90-day runway strip above the table.
- Consequences: About 6 KB more script and CSS. Browser checks:
  `tests/phase3.mjs`; unit test for `horizonFraction()`.
- Alternatives considered: showing "About this venue" on collapsed phone cards
  (taller cards than ADR-049 aimed for); a separate agenda renderer (two
  sources of truth for rows).

## ADR-060: Cutoff Notes When Opened, Rank Colours, Larger Countdowns

- Status: Accepted by the owner on 2026-11-21 (requested fixes: show the
  conflicting-cutoff note only once a conference is opened, once and below
  all milestones; colour the ranks on an intuitive scale; make the time left
  a little larger; "commit and merge directly").
- Date: 2026-11-21
- Decision:
  1. Cutoff notes (ADR-040): the yellow asterisk stays beside every affected
     date, with the note as its tooltip. The note text shows once per
     conference, deduplicated, in one block below all milestones, and only
     when the row is opened (desktop expand, phone More info), like About
     this venue. Rows with a single milestone and the no-JS view show it
     always. The collapsed phone card keeps only the asterisk.
  2. ICORE and CCF badges use one colour scale from the design palette:
     A* solid dark green, A green, B yellow, C orange (light and dark tokens,
     AA-checked). The letter carries the meaning; colour supports it. This
     replaces ADR-057's neutral rank badges.
  3. Table countdowns are 16 px Geist Mono on one line (was 13 px), 14 px at
     900-1049 px and on the narrowest rail layout (1200-1279 px), and 13 px on
     small tablets (761-899 px), where they may wrap below 800 px. The Time
     left column takes 1% more width from Next milestone. Phones keep 16 px.
- Not changed: data, notes' wording, rank data, filters, URLs, UIDs.
- Consequences: Measured 0 overflowing table cells from 800 to 1920 px; the
  five long topic words at 761-780 px predate v2.

## ADR-061: City Index Beside The Map

- Status: Accepted by the owner on 2026-11-21 ("Option A", chosen from two
  rendered options for the city list under the map).
- Date: 2026-11-21
- Context: The Conferences & Map tab listed about 100 host cities as
  underlined links in date order, in a three-line box that scrolled, with no
  grouping.
- Decision:
  1. From 761 px a 272 px index sits beside the map, the same height (380 px;
     the map was 350 px). Cities are grouped by region (Europe, North America,
     Asia, South America, Oceania, Africa), busiest first, then by name. Each
     row shows city, country and the number of confirmed upcoming editions.
  2. Hovering or focusing a row highlights its marker; choosing it zooms and
     opens the popup, as the old links did. The index follows the page
     filters, like the markers.
  3. A "Filter N cities" box narrows the index only (accent-insensitive); it
     is not a page filter and is not in the link.
  4. Phones: the index is a collapsed "Show N host cities" panel under the map.
  5. Regions are derived from each city's IANA zone (`city_region()` in
     `scripts/catalog_metadata.py`, America split by latitude, Honolulu with
     North America); validation fails when a new city's zone has no region.
- Not changed: data, markers, popups, page filters, URLs, UIDs.
- Consequences: Tests `tests/city_index.mjs` and
  `test_every_city_has_a_map_region`. The map is slightly taller.

## ADR-062: Submission Deadline Feeds Per Topic Family

- Status: Accepted 2026-11-25 (ranked list "family submission feeds"; owner
  chose the batch and approved the menu wording).
- Date: 2026-11-25
- Context: `submissions.ics` holds every field (about 350 events); the 43
  topic feeds hold all events for a leaf, not just deadlines. A researcher in
  one field had no deadline-only subscription.
- Decision:
  1. `docs/families/<family-id>.ics`, one per family in
     `data/topic_families.yml` (8 files), named "Venue Radar: <family label>
     Submission Deadlines".
  2. Membership follows the family chips: a series' central identities in
     `data/conference_families.yml`, not the topic union.
  3. Events are exactly the `submissions.ics` events (new-paper routes and
     their gates) of current and upcoming editions (ADR-053), with the same
     UIDs, so a field feed never introduces a new identity. Every family keeps
     its URL even when empty.
  4. The Subscribe menu gains a "Deadlines in one field" picker beside the
     topic and series pickers.
- Consequences: 21-91 KB per file on 2026-11-25; their union equals
  `submissions.ics`. Tests: `FeedTests.test_family_feeds_*`, the menu
  assertion in `test_site_assets.py`, and `tests/plan_b_shortlist.mjs`.
- Alternatives considered: all events per family (larger, duplicates the
  topic feeds); topic-union membership (a NeurIPS deadline in every family).

## ADR-063: Browser Suite In CI (Advisory)

- Status: Accepted 2026-11-25 (ranked item 5; owner chose the batch).
- Date: 2026-11-25
- Context: Two agents now change the page in parallel, and the Playwright
  suite ran only on a maintainer's machine.
- Decision: A second job, `browser`, in `.github/workflows/build.yml` runs
  `tests/browser_smoke.mjs` against the committed `docs/index.html` on every
  push and pull request. It installs `playwright@1.48.2` without a browser
  download and uses the runner's Google Chrome. It is advisory
  (`continue-on-error`) and keeps screenshots for 7 days when it fails.
  Giscus and Google Tag Manager requests stay blocked.
- Consequences: A red browser job does not block a merge yet. Once it has
  passed consistently on Linux fonts, remove `continue-on-error` (owner
  decision). Local runs remain the release gate until then.
- Alternatives considered: a blocking job at once (risk of font-metric
  failures unrelated to behaviour); Playwright's bundled Chromium (a large
  download on every run).

## ADR-064: Plan B After A Rejection

- Status: Accepted 2026-11-25 (deferred "after a rejection" planner, unblocked
  by ADR-054's decision dates); owner approved the wording.
- Date: 2026-11-25
- Context: The decision date answers "when will I know"; the next question is
  "where can the paper go then". ADR-054 filled decision dates for 81 of 86
  open main-paper editions.
- Decision:
  1. Under each future decision date in an expanded row, a link "If rejected:
     fitting venues still open after this decision" (script-only; hidden until
     the row is opened, like ADR-055's provenance line).
  2. It opens a focus view (`?after=<edition>`): other series that share a
     central family with the edition and whose paper route is still open one
     day after the decision, evaluated with the same rules as the live status
     at that moment (gates that pass before then close the route).
  3. Paper routes only (`PLAN_B_TYPES`: full, regular, short, workshop,
     special-session, journal-track and resource papers); abstract-only,
     poster, extended-abstract and non-archival discussion routes do not
     count. The day's margin covers day-only decisions.
  4. A banner states the rule and the decision date (marked "(estimated)"
     when it is) with "Show all venues"; the view clears search, Starred only
     and the time range so later deadlines are not hidden. Other filters
     (family chips, ranks, archival) still apply.
- Consequences: Computed in the browser from data already on the page; no
  data, feed or identity change. PAKDD 2027 (decision Feb 26) gives 30
  venues on 2026-11-25. Estimated deadlines appear with their usual markers.
- Alternatives considered: topic-union matching (too broad); including
  abstract and poster routes (not a home for a rejected paper); a separate
  page per edition (more surface, no gain).

## ADR-065: Shareable Shortlist Link

- Status: Accepted 2026-11-25 (deferred "shareable shortlist URL"); owner
  approved the wording.
- Date: 2026-11-25
- Context: Stars live in one browser (ADR-040); "?starred=1" shows nothing to
  anyone else, so a student could not send a list to a supervisor.
- Decision:
  1. "Share starred" beside "Starred only" (shown when anything is starred)
     copies `<site>?list=<series slugs>`, sorted, unknown slugs dropped.
  2. `?list=` opens a focus view of those series on both tabs with a banner
     "Shared shortlist: N series (names)." plus "Star these series" (adds
     them to the visitor's own stars; nothing is starred automatically) and
     "Show all venues".
  3. `list` and `after` are owned URL parameters; one focus view at a time;
     Clear filters and a deep link to a hidden row end it.
- Consequences: Links use the stable series slugs already used by series
  feeds and deep links, so they survive edition rollovers. No storage change.
- Alternatives considered: sharing editions instead of series (links would go
  stale every year); encoding stars in the hash (conflicts with row deep links).

## ADR-066: Design Review Fixes And Community Buttons

- Status: Accepted by the owner on 2026-11-25 ("Fix High + Medium" after an
  independent design review; the Community buttons and dark comments were
  requested in the same session).
- Date: 2026-11-25
- Context: A reviewer with no access to earlier design notes checked every
  width, theme and state. It found no overflow, AA contrast in both themes and
  visible focus, but layout faults at specific widths. The owner also asked
  for the Community links as buttons, and the comment box was light in dark mode.
- Decision:
  1. The rail and tables share a new `.app-body` grid (from 1200 px), so the
     sticky rail ends with the tables and never covers the community section
     or footer. The grid moved from `main` to `.app-body`.
  2. Desktop table cells align to the top.
  3. 761–1099 px: the topic and rate columns are rebalanced, Topics shows two
     tags plus "+N" (the others stay in the markup for screen readers), and
     below 900 px ICORE and CCF stack without the slash and the schedule
     toggle keeps its smaller size. From 900 px the rank pair stays on one
     line, the rank column gains 1 %, and the toggle is 28 px.
  4. Separators never start a line: the cutoff clock follows the date after a
     space (no dot), and evidence-line dots sit in a clipped left gutter.
  5. Phones: More info opens the whole schedule. The inner toggle is hidden and
     follows the card, the summary's next step is not repeated, the label
     reads "Schedule", and the size chip keeps its width. Stars get 44 px hit
     areas; feed buttons and filter checkboxes are larger.
  6. Agenda: the facts sit beside rows of matching height (ranks by the name,
     size by the status, rate by the milestone) as label/value pairs.
  7. Topic families: the left marker is removed; the right chevron row toggles
     the subtopics. This supersedes the ADR-057 note keeping the marker.
  8. The search box reserves space for the "/" hint.
  9. Map: 10 px markers (9 px on phones), a start view cropped to latitudes
     −52 to 74, and a 220 px phone map.
  10. Community: the four links are buttons with icons (Request a conference
      filled, the others outlined), with the same text and addresses. Giscus
      uses its `light` theme on the light page and `transparent_dark` on the
      dark page, and switches with the theme toggle or system scheme.
- Not changed: data, filters, feeds, URLs, UIDs, copy, Giscus IDs and mapping.
  The star still follows the name: at tablet widths long names need the whole
  column, so it moves under the name when space runs out.
- Consequences: `tests/review_fixes.mjs`; the mobile-card, provenance, phase 3
  and smoke tests follow the new phone schedule and topic chevron behaviour.
  Low-priority review items (13–26) and the subscribe-menu preselect (an
  ADR-039 behaviour, owner's call) remain open.

## ADR-067: Light By Default, Two-Way Theme Toggle

- Status: Accepted 2026-12-02 (owner request).
- Date: 2026-12-02
- Context: ADR-057 made the page follow the system colour scheme and ADR-059
  added a system/light/dark toggle. The owner wants the light theme for every
  first visit and a simple light/dark switch.
- Decision:
  1. The page is light unless the reader chooses dark; the operating system
     setting is ignored. The head script sets `data-theme="light"` before the
     first paint, or `dark` when `venue-radar:theme` holds `dark`.
  2. The header toggle switches light <-> dark (no "system" option). Dark is
     stored; choosing light removes the key. An old stored `light` reads as
     light.
  3. The dark tokens are unchanged and now live only under
     `:root[data-theme="dark"]`; the duplicate `prefers-color-scheme` block is
     gone. The map land colours and Giscus follow the toggle only. One
     `theme-color` meta, updated by the toggle.
  4. Without JavaScript the page is light.
- Consequences: Supersedes the system-following parts of ADR-057 and ADR-059
  item 4 (and ADR-066's "or system scheme" for Giscus). The favicon and README
  banners still follow the OS/GitHub scheme, as they are outside the page.
  Tests: `tests/phase3.mjs` (dark OS stays light, toggle, reload, two icons),
  the smoke dark-token check and the token contrast test.
- Alternatives considered: keeping "system" as a third state (owner declined);
  light by default but still following the OS once toggled (confusing).

## ADR-068: Rows Open Into A Schedule Timeline

- Status: Accepted by the owner on 2026-12-02 (requested the restructure;
  chose the leading chevron over the trailing one after a UX comparison).
- Date: 2026-12-02
- Context: An opened desktop row stacked every milestone, the venue facts and
  the evidence line in the Next milestone column, leaving most of the row
  empty and making the row very tall. The schedule toggle sat inside that
  column, which also made the gap before it look larger than the gap between
  status and countdown.
- Decision:
  1. A narrow leading column holds the chevron (screen-reader heading
     "Details"). Data-table convention, and at wide screens the state stays
     next to the name instead of ~1,400 px away. Every row has it, including
     single-milestone rows, which used to show their facts inline.
  2. A click anywhere on a row's summary opens or closes it; links, buttons,
     tips, inputs, text selections and clicks inside the open panel keep their
     own behaviour. Hover tints the row and the chevron. The chevron stays the
     keyboard control ("Show/Hide schedule and sources for <name>"). On phones
     a tap on the card works like More info.
  3. The collapsed Next milestone cell shows one milestone: date, cutoff
     clock, a short label and the reader's time. The short label drops long
     parenthetical qualifiers (16+ characters); short ones such as
     "(extended)" stay. Two lines at most; the full label is in the timeline.
  4. The opened row adds a full-width panel below the unchanged summary: venue
     facts (archival track, About this venue, sources, review date, copy and
     correction links) on the left, aligned under Conference and Status, and
     the schedule as a horizontal timeline on the right. 761–1099 px: the
     timeline takes the full width and the facts sit below it.
  5. Timeline: equal stops; the date above the line, the dot on it, then the
     clock, label, reader's time, provenance and Plan B link below. Passed
     stops are grey (dot, line and text, plus "Passed"); the next one is an
     accent dot with a halo; later stops are dark rings; estimated stops have
     dashed rings. Long schedules scroll sideways, open on the stop before the
     next one, and fade at an edge with more stops behind it. Cutoff notes sit
     below the timeline.
  6. Phones keep the card and its next step; the open card shows the schedule
     first, with a quiet vertical line of the same dots, then the facts, then
     topics, rate, ranks and size.
  7. Desktop deadline rows use one CSS grid template per row (header
     included) so the panel can span every column; the gutters are even
     (14 px, 8 px on tablets). The status pill keeps its own width.
- Not changed: data, filters, sorting, feeds, URLs, UIDs, deep links (they
  still open the row), Plan B, copy apart from the toggle's accessible name,
  the Conferences tab on desktop, and the no-JS view (which shows every panel).
- Consequences: `tests/row_timeline.mjs`. Tests that read "the visible
  milestone" as the summary now read `[data-summary]` (set by core.js) or the
  `[data-next-summary]` cell; single-milestone rows are no longer an
  exception; the header-fit checks skip the chevron heading.
- Alternatives considered: a trailing chevron (accordion convention, kept
  names flush left; rejected for distance from the name on wide screens); a
  separate detail `<tr>` (would split each edition across two rows for
  filtering, sorting and deep links); a time-proportional timeline (labels
  collide when milestones are close).

## ADR-069: Search By Meaning, Place In Every Row, Browser Checks That Block

- Status: Accepted by the owner on 2026-12-22, including the new visible
  wording (see [site copy](site_copy.md)).
- Date: 2026-12-22
- Context: A review of the live page found that search matched letters inside
  words ("USA" gave 49 rows, 30 of them outside the USA, through "causal"),
  while "NIPS", "XAI" and misspelt names gave none. Deadline rows did not say
  where or when the meeting is. The advisory browser job had been failing
  on routine data updates since its expected dates and counts came from live
  data, and nobody was told.
- Decision:
  1. Search words match from the start of a word. Words of five letters or
     more also match inside one ("imaging" finds "neuroimaging"). Plurals and
     -able/-ability endings are ignored on long words. A short alias list in
     `assets/logic.js` treats terms such as NIPS/NeurIPS, XAI/explainability,
     LLM/large language model and USA/US/United States as the same. Every
     word must still match. The map region of a known host city is searchable.
  2. When a search alone matches nothing, the empty state repeats it and offers
     the closest known word, series names first.
  3. The host city and meeting dates sit in small text under the name on
     Upcoming Deadlines, in table, agenda and phone cards, with "(est.)" when
     the dates are estimated.
  4. The browser suite runs on a page built from a frozen copy of the data
     (`tests/fixtures/catalog/`, commit `3d23ade`) through the
     `VENUE_RADAR_DATA` variable. A second script, `tests/live_page.mjs`,
     checks the published page without naming any conference, date or count.
     The job no longer has `continue-on-error`.
  5. `scripts/release_check.py` also runs the Node tests, the identity check
     and both browser checks, so one command covers what CI covers. Missing
     tools are reported as SKIP, never as a pass.
- Consequences: Data updates no longer need browser-test edits. The frozen
  copy (about 0.8 MB) changes only with code that needs new fields or cases.
  A failed browser job turns Build red; preventing a merge on GitHub also
  needs a branch rule, which is an owner setting. New abbreviations are
  added to the alias list with a unit test.
- Alternatives considered: a fuzzy-search library (weight, and unexplained
  matches); fuzzy matching without asking (wrong rows look like answers);
  computing the expected counts from live data (the test would repeat the
  code it checks).

## ADR-070: Series Pages, Sitemap And Public Data File

- Status: Accepted by the owner on 2026-12-23 (page design and wording approved
  from samples).
- Date: 2026-12-23
- Context: Everything sat on one page, so a search for one conference's
  deadline had no matching page to find. The page was 533 KB gzipped, near its
  540 KB budget, and finished editions made up a large part of it. Reusing the
  data meant parsing the repository's YAML.
- Decision:
  1. `scripts/build_series.py` writes `docs/series/<key>/index.html` for every
     series: facts, upcoming editions with all dates, scope, feed and past
     editions. All dates are in the HTML; a small script adds the countdown and
     "Passed" marks. Pages share one stylesheet, script and font set in
     `docs/static/`, addressed with a content hash.
  2. Confirmed upcoming meetings carry schema.org Event data. Estimates never
     do, and descriptions say "(estimated)".
  3. The main page keeps editions that were not over at the last data review,
     plus the latest edition of a series that has no such edition. Earlier
     editions are only on their series page. `#icml-2026` and the older
     `#deadline-` and `#conference-` forms redirect there.
  4. `docs/sitemap.xml` lists the calendar and all series pages with their last
     review day.
  5. `docs/conferences.json` publishes the catalogue in a versioned format,
     documented in [public data](public_data.md) and checked against that guide.
     Working notes stay out.
  6. The page budget is now 500 KB gzipped.
- Consequences: Series keys are page addresses too, so they must not change.
  Data updates rewrite the pages of the series they touch. Series pages had
  no analytics tag until ADR-071. The owner submits the sitemap in Google Search Console;
  the `google-site-verification` tag on the main page proves ownership and must stay.
- Alternatives considered: one page per edition (thin pages that compete with
  each other and go stale); keeping all editions on the main page (no size
  gain); removing every finished edition (a search for a series with nothing
  upcoming, such as ASRU, would find nothing).

## ADR-071: Count Visits Without Cookies

- Status: Accepted by the owner on 2026-12-24 ("Go for Cookie free version").
- Date: 2026-12-24
- Context: The Google tag (ADR-056) set analytics cookies without asking, and
  the series pages (ADR-070) had no statistics while that was undecided.
- Decision:
  1. The Google tag is removed. Every page reports one page view to the owner's
     GoatCounter site, `venue-radar.goatcounter.com`. GoatCounter states that it
     stores no cookies or IP addresses and hosts in Finland and Germany.
  2. `assets/visits.js` sends the request itself instead of loading
     GoatCounter's `count.js`. That script sends the whole query string, which
     here can hold a shared shortlist (`list`), a search (`q`) or a Giscus
     sign-in code. Ours sends the page path and title, screen width, campaign
     labels (`utm_source`, `ref` and similar) and the referring address without
     its query. GoatCounter documents the request format as stable.
  3. It runs only on the public host, after load, so local copies and tests are
     not counted and an old link that redirects counts once.
  4. Favourites, theme and view settings stay in the visitor's `localStorage`
     and are never sent.
- Consequences: No consent banner on the owner's reading of GoatCounter's own
  guidance, which is not legal advice. Statistics start from zero; earlier data
  stays in the owner's Google account. Returning visitors across days cannot be
  told apart. Tests: `tests/test_analytics_tag.py`, `tests/visits.mjs`.
- Alternatives considered: Google Analytics behind a consent banner (a pop-up
  for everyone, no data from those who decline); Cloudflare Web Analytics
  (reasonable fallback); Umami Cloud (free plan keeps six months).

## ADR-072: A Log Of Deadline Changes

- Status: Built on 2026-12-24 at the owner's request ("Start Batch C"); the
  owner approved the public wording the same day.
- Date: 2026-12-24
- Context: Extensions and newly published dates were visible only in git
  history. Readers had no way to notice them or to follow them.
- Decision:
  1. `data/deadline_changes.yml` logs changed submission deadlines and their
     mandatory gates. `moved`: the organizers changed a published date.
     `published`: a real date replaced our estimate, or a new route appeared.
     `correction`: our record was wrong; logged, never shown.
  2. `scripts/record_changes.py` finds unlogged changes against a git ref and
     writes them with `--write`. `release_check.py` and CI fail while one is
     missing, so scheduled reviews cannot forget it. A person or agent checks
     each kind, because a diff cannot tell an extension from a correction.
  3. The build reads the file, not git history, so it stays deterministic.
  4. Output: `docs/changes/index.html`, an Atom feed `docs/changes.xml` with
     stable entry ids (edition and day), and "Moved from <date>" on the deadline
     in the main list and on the series page.
- Consequences: The day shown is when a review saw the change. History starts on
  2026-11-14; earlier bulk reviews mixed corrections with news. Decision dates,
  camera-ready dates and proposals are not logged. Tests:
  `tests/test_deadline_changes.py`.
- Alternatives considered: deriving the list from git at build time (needs full
  history, cannot mark corrections); an extensions field on each deadline
  (loses the date seen, and earlier moves).

## ADR-073: Deadline Rows Lead With Time Left And Next Deadline

- Status: Built on 2026-12-24 after the owner chose design suggestions 1-5
  ("Build them"); the owner approved the result and wording the same day.
- Date: 2026-12-24
- Context: A laptop showed five rows. Most rows repeated "Submission
  opportunity", the deadline stood in the fourth column, and four lines of
  controls came before the table. Phone cards hid rank and rate.
- Decision:
  1. Columns: Conference, Time left, Next milestone, ICORE / CCF, Accept. rate,
     Topics, Size. The Submission status column is gone.
  2. A tag beside the date marks exceptions only: Estimated, Open now,
     Opens <date>, Deadline unannounced, and Non-archival while a route is
     open. The opened row states deadline and submission-site facts for every
     venue, so "no tag" is never the only record of an unverified opening.
  3. One toolbar line on common laptop widths (1280px up; from 1440px once
     venues are starred). "Show N closed" / "Hide closed" replaces the
     checkbox. Clear filters returns to the default open list.
  4. Closed rows show two topics and "+N"; a filtered topic comes first.
  5. Phone cards show the milestone, then known rank and rate. The
     introduction and feed caption stay out of the phone header.
  6. The tag guide moves below the table.
- Consequences: State kinds, eligibility and ordering are unchanged (ADR-032).
  "Archival option" is no longer a tag in Upcoming Deadlines; the filter, the
  opened row and Conferences & Map keep it. The Conference cell still holds no
  archival tag (owner, 2026-11-05). Browser tests share `tests/ui.mjs`.
- Alternatives considered: keeping the status column with shorter labels (still
  a column of mostly equal values); hiding Topics or Size (both are used to
  scan).

## ADR-074: Starred Venues On One Timeline

- Status: Replaced by ADR-083, which shows the same paths in the radar; its rules
  for which submission and which decision count (point 3) still hold. Built on
  2026-12-24 from the owner-chosen mock-up ("Build the timeline"); the owner
  approved the result and wording on 2026-12-31.
- Date: 2026-12-24
- Context: Planning a second submission means knowing which deadlines fall
  before another venue's decision. The list shows one next step per venue, so
  the comparison had to be done by hand.
- Decision:
  1. From two starred series on, Upcoming Deadlines shows a panel above the
     list: one line per edition with what is due, the decision and the meeting
     on a shared month scale that starts today.
  2. It follows the stars, never the filters. "Share starred" is unchanged.
  3. Lines (`timelineDates`, `timelineEditions` in `logic.js`): the next edition
     to submit to, plus editions whose decision is still ahead; with neither,
     the next meeting. Main papers come before other paper tracks, a sent paper
     before posters and abstracts. The decision is the first one after that
     submission, so a second round never shows the first round's decision.
  4. A mandatory first step is a small dot; if it has closed, the deadline's
     tip says so. Estimated dates carry "~", a dashed ring and "(estimated)".
     Dates use the deadline's own offset, as in the list.
  5. Six lines, then "Show all N". The panel folds; it starts folded on phones,
     and the choice is remembered (localStorage `venue-radar:timeline`).
  6. Starring keeps the clicked row in place while the panel comes and goes.
  7. The drawing is hidden from screen readers, which get each line as a
     sentence.
- Consequences: The timeline can name another date than the list, because the
  list counts down to any open route (for example a poster call or a journal
  track). Editions without a stored decision date show none. Tests:
  `tests/starred_timeline.mjs`, `tests/js/logic.test.mjs`.
- Alternatives considered: a third layout beside Table and Agenda (the toolbar
  has no room, and the list should stay visible); showing every route of an
  edition (unreadable from two venues on).

## ADR-075: Submission Rules Per Edition

- Status: Built on 2026-12-31 (owner: "Start them"); the owner approved the
  result and wording on 2026-12-31.
- Date: 2026-12-31
- Context: Choosing a venue also depends on length, anonymity, preprints and
  whether the work may be under review elsewhere. Readers had to open each call.
- Decision:
  1. `data/paper_facts.yml` stores up to four rules per edition ID, each with
     the organizer's page it was read on, for one named submission type.
  2. Rules belong to that edition only. They never carry over to the next year,
     not even as an estimate, because they change without notice.
  3. A rule the call does not state is left out. "Original and unpublished"
     alone settles neither preprints nor concurrent review.
  4. The opened row and the series page show them as "Submission rules". There
     is no column, tag or filter, and the calendar feeds do not carry them.
  5. Start with venues due within 90 days; add rules when a call is reviewed.
- Consequences: Most rows show nothing yet, which means "not recorded", never
  "no rule". Tests: `tests/test_paper_facts.py`, `tests/about_venue.mjs`.
- Alternatives considered: series-level rules like the archival option (stale
  by default); a filter for double-blind venues (too few values so far).

## ADR-078: Name Only Steps That Are Still Open

- Status: Built on 2027-01-02 after the January review; the owner approved the
  direction and asked to start ("I like your proposal. Start with the
  implementation."). The exact wording is listed in the pull request.
- Date: 2027-01-02
- Context: A review of the whole site found texts and rows that pointed to the
  wrong date. Search descriptions named the paper deadline where a required
  abstract closes first (IJCAI 2027: January 11 instead of January 4) or a date
  that had passed. Plan B listed the right venues but showed steps that close
  before the decision, and named the day in UTC. An estimate of ours that
  passed closed the venue, although no official date existed yet.
- Decision:
  1. Search descriptions (`next_steps` in `build_series.py`) name the next
     submission that is not over on the dataset's review date, main papers
     first, with the list's rule for estimates (point 3: "expected by <last
     day>"). A required first step leads, in its own words ("Abstract",
     "Paper registration", "Submission form"). A published one stays named, as
     "(closed)", while the paper date is ahead, because that date is then not
     open to everyone; once our own estimate of it is over, the paper is not
     named either. A smaller track keeps the organizers' name where its stored type
     would mislead (an industry paper is a `short_paper`). When the nearest
     edition's call has closed, the next edition with a step ahead is named.
     With nothing ahead, or once the meeting has begun, there is no deadline
     sentence.
  2. With a Plan B active, a row shows the first paper step still open a day
     after the decision (`routesAfter` in `logic.js`). Countdown and "Open now"
     still count from today. The set of venues is unchanged while the decision is
     ahead; once it has passed, rows count from today and only venues with a
     paper step still open are listed. A link to a venue the Plan B hides ends it, and links count from
     today. The decision day is the organizers' own day, and the decision is the
     next one ahead: a second cycle or a final round counts (`DECISION_TYPES`;
     FORC, IPCAI).
  3. An estimated submission step stays open for 14 days after its date, but
     not into the meeting, nor past the published paper date behind a required
     first step. The generator sets the number of days (`grace_days` in
     `validate.py`), the page applies it (`stepIsOver`), and the weekly report
     and the rollover preview use the same number. The row says "any day"
     and "Expected by <last day>"; list order, time ranges and the agenda use
     that day, the opened schedule keeps the estimate. Another track due before
     that day comes first. Venue pages and the starred timeline follow the same
     rule. Confirmed dates, estimated decisions, camera-ready dates and meetings
     get no extra days. In this repository's history, up to this release, 81
     estimates were replaced by an official date: 20 matched, 40 were earlier
     and 21 later, 15 of them by at most 14 days.
  4. Estimated milestones export all-day events, even when the record keeps an
     hour from the last edition. UIDs are unchanged.
  5. Repairs without a new rule: the agenda groups closed venues by their next
     milestone instead of failing; a link to an edition opens its row or card
     ("Next: ..." links too); a card keeps its place while it opens, and folds up
     under the thumb when "Less info" closes it; the refresh each minute leaves
     the rows in view where they are; bars of estimates are hatched
     again; the filter column fits the window; switching the theme changes text
     and row backgrounds together.
- Consequences: The same venue can show different steps with and without a
  Plan B. After two weeks without news an estimate still closes the venue, so the
  weekly review has to replace or move it; until then it stays under "Act
  now". Tests: `tests/test_series_descriptions.py`, `tests/test_maintenance.py`,
  `tests/js/logic.test.mjs`, `tests/passed_estimates.mjs`,
  `tests/plan_b_shortlist.mjs`, `tests/phase3.mjs`, `tests/mobile_cards.mjs`,
  `tests/test_catalog_metadata.py`.
- Alternatives considered: listing passed estimates first (they would push real
  deadlines down); no time limit (stale guesses would pile up); changing the
  stored estimate automatically (dates are only changed after a source check).

## ADR-079: Load The Map Code When The Map Is Opened

- Status: Accepted. Step 2 of the build order the owner approved on 2027-01-02.
- Date: 2027-01-02
- Context: The page stood at 493 KB gzipped, close to the project's 500 KB
  limit, and the next design steps need room. Leaflet, the land shapes and the
  map code were 84 KB of it, but only the second tab uses them.
- Decision: `build_site.py` writes them to `docs/static/map.js` and `map.css`.
  The page loads both when a reader points at the Conferences & Map tab,
  reaches it with the keyboard or opens it, and when a shared link starts there.
  A hash of each file's content in its address replaces an old cached copy. The
  files hold no conference data: what the map shows stays in the page, so page
  and map cannot disagree. While they load, the map's space reads "Loading the
  map…"; if they cannot load, the existing message points to the table below.
- Consequences: The first visit downloads 84 KB less. A saved copy of
  `index.html` alone has no map, only its table. The page's own styles still
  come after Leaflet's. Tests: `tests/map_loading.mjs`,
  `tests/test_site_assets.py`.
- Alternatives considered: loading the map after the page has finished (every
  visitor would still download it); replacing the `:has()` style rules by
  classes (measured: under 0.5 ms per action, not worth the code).

## ADR-080: Calmer Rows And Honest Estimates

- Status: Accepted direction; step 3 of the build order the owner approved on
  2027-01-02, after seeing it in the January review's prototype. The exact
  wording is listed in the pull request.
- Date: 2027-01-02
- Context: A row was usually 83 px high, and date, hour, own time, two ranks, a
  rate and topics all asked for attention at once. 72 of 137 open venues had an
  estimated next date on 2027-01-01, printed like an exact day with a small tag. Once a required
  first step had closed, the venue left the list, also for authors who had
  registered and still owed a paper.
- Decision:
  1. Two lines per row. Name, then dates and place ("Aug 17–22 · Kyoto, Japan";
     US states abbreviated, "No place yet" when unknown; names over 24 characters slightly smaller). Time left, then the same
     moment on the reader's clock ("Tue 12:59 your time"; published hours in the
     next 31 days). The official day ("Mon, Jan 4 23:59 AoE"), then the step's
     short name. Two topics, one per line, with "+N". A single "–" when a venue has
     neither rank. A third line appears only where a long name, place or note needs it
     (at 1440 px, 9 of 137 places).
  2. Time left is a number with its unit: whole days until the last week, then
     "3 d 20 h"; a day without a published hour counts whole days until the last
     day, then about how many hours.
     Under 30 days it is large, over 90 days small. The 90-day bar is gone.
  3. One set of marks. Before the number, in the schedule and on the starred
     timeline: a circle is a step of the author, a diamond a decision, a square the meeting; filled is published, an
     outline is our estimate. Amber means a step of the author due within seven days and nothing
     else, in all three places; in the last two days the time stands in an amber box. Notes such as "was Dec 30" are grey. Paper and high contrast keep the marks.
  4. An estimate reads "Around May 4 · Apr 13 – May 18": 21 days before to 14 days
     after the expected day, never starting in the past. In this repository's history
     66 of 81 estimates fell in such a window. In the last week before that day the
     time left reads "any day", and it stays so, with "Expected by", during the extra
     days of ADR-078. Estimated decisions and meetings count down instead. No "Estimated", "(est.)" or "(time est.)" tag in the row; meeting
     dates keep "(est.)".
  5. Registered papers only: when a published required first step has passed and its
     paper is still ahead, at most 31 days after that step, the venue stays listed
     under the paper's date with this note. It is not counted as open and never in a
     Plan B. A longer gap means a review in between (RSS 2027's invited second
     stage, 133 days), so the venue counts as closed. An estimated first step closes
     the venue after its extra days, as before.
  6. Main papers closed: shown when a venue had a full, regular or journal paper
     track and only other tracks still take new work. The tooltip gives the day, and
     when papers registered in time are due, and says "(estimated)" when that day is
     ours. In a Plan B it is judged at the decision, and once that is out, today.
  7. A row shows one state, the first that applies: closed, registered papers only,
     any day, main papers closed, open now or opens on a date. "was Dec 30" (ADR-072)
     and "Non-archival" may stand beside it, and the opened row names the rest. Venue
     pages follow the same rules, with "(registered papers only)" after the step.
  8. Step names fit one line. `short_label` in `conferences.yml` names a step by hand;
     otherwise `step_name` shortens the label. `validate.py` stops when a listed
     edition's name is longer than 34 characters, unclear, or would drop a limit such
     as "members only". The full label is the tooltip and stays in the opened row.
  9. An opened row shows its schedule across the full width with the time between
     two steps ("8 days", "~3 months"), and below it the venue, the submission rules
     and the links with "Add to calendar". The row above keeps its height; the panel
     names every topic.
  10. Below 1440 px the size moves into the opened row. From 1480 px the page is up
      to 1560 px wide.
- Changes to earlier decisions: ADR-032 (a closed first step no longer always
  hides the venue), ADR-044 (whole days instead of "9d 20h"), ADR-059 (no horizon
  bar), ADR-068 (schedule above the facts), ADR-069 (dates before the place),
  ADR-073 (no Estimated tag; topics on two lines), ADR-074 (marks of the timeline). Feeds, UIDs, addresses, filters
  and ordering rules are unchanged.
- Consequences: At 1440 px a row is usually 56 px high instead of 83 px. A new or
  changed label may need a `short_label`. Phones get the new texts and marks but keep
  their cards until the phone step. Tests: `tests/js/logic.test.mjs`,
  `tests/test_step_names.py`, `tests/test_feeds_and_display.py`,
  `tests/calmer_rows.mjs`, `tests/row_timeline.mjs`.
- Alternatives considered: one line per row (hides the step or the place); the
  estimate as a bare month (hides that it may be next week); keeping the date to the
  hour all year (precise, but nobody plans May by the hour); deriving all short names
  by rule (59 of them lost a limit or read badly).

## ADR-081: Filters That Say What They Find

- Status: Accepted direction; step 4 of the build order the owner approved on
  2027-01-02, after seeing it in the January review's prototype. The exact
  wording is listed in the pull request.
- Date: 2027-01-02
- Context: A reader had to press a filter to learn what it gives, and some gave
  nothing. Choosing a whole field listed the venues centred on it and hid those
  that only take papers in one of its topics (Responsible AI: 7 of 70), without a
  word. In 42% of the rows under a chosen topic nothing in sight explained why they
  were there. The Back button left the page instead of undoing the last choice, and
  the list moved when its script started, because the file held it by meeting date.
- Decision:
  1. A number beside every option says how many venues the open list holds with
     this option and all other filters, so it is never a fixed total. Options of one
     group add up, so a group leaves its own choices out of its numbers. An option
     that finds nothing is muted but stays usable. Chips in the bar show the same.
     Venues for registered papers only are listed, not counted (ADR-080).
  2. A whole field still means the venues centred on it (ADR-028). One line above the
     list offers the rest: "7 venues centred on Responsible & Trustworthy AI. 63 more
     take papers in one of its topics. Show them too". The wider set is `wide=1` in
     the address and ends with the field. With a topic of another field chosen as
     well, the line still speaks of the whole field alone.
  3. A listed row shows why it is there: each choice of topics and each searched word
     has something in sight. The venue's own topics that answer stand first, in bold
     when they were chosen. What they leave open is added, at most two tags, each in
     the place of a topic: a further topic, the world region of the place ("in
     Europe"), the venue's field, or the word as the venue writes it ("mentions
     “robotics”" for robots). A topic shows its long name when only that holds the
     word ("Computer Vision & Pattern Recognition"), and a name that would be cut
     before the word takes both lines. The words are marked wherever they show, also
     in the opened row, which names all topics (CSS highlights, which change no
     markup; older browsers show no mark). A closed phone card shows these reasons
     alone, above its ranks.
  4. An empty time range names the first venue after it, with a button to it.
  5. Back and Forward step through the choices: one entry for each choice, one for a
     search however long it is typed, none for the refresh each minute. Opening a row
     is not a choice, a link to a venue is one also when it clears a filter, and
     going back leaves the filter panel as it is. Addresses are the same as before.
  6. The file lists the venues in the page's own order on the review date, with the
     step that is next then, and hides the closed ones until the script runs. The time
     left appears with the script, which alone knows the time, and so does a venue for
     registered papers only: the file cannot say that it takes no new ones. What else
     the script adds has its room from the start.
- Changes to earlier decisions: ADR-030 (a whole field may be widened), ADR-040
  (addresses were replaced, never added to the history), ADR-058 (it rejected
  counts beside the filters because fixed ones mislead; these follow the list).
- Consequences: Each filter pass counts 72 options: 1 to 4 ms more on a laptop, 5 ms
  more per key while typing a search. `assets/matches.js` is a new page script;
  `matchReasons` in `logic.js` decides what a row must add. Tests:
  `tests/filters_answer.mjs` (every number against its list, every reason against the
  venue), `tests/js/matches.test.mjs`, `tests/test_list_order.py`.
- Alternatives considered: fixed totals (misleading, ADR-058); widening every field
  by default (the centred venues would drown); hiding options that find nothing (the
  list of filters would jump); a history entry for every key (Back would spell the
  search backwards).

## ADR-082: One Question Above The List

- Status: Accepted direction; step 5 of the build order the owner approved on
  2027-01-02, after seeing it in the January review's prototype. The exact
  wording, and one rule that differs from the prototype (point 4), are listed in
  the pull request.
- Date: 2027-01-02
- Context: The list answered "what closes next?". A reader whose paper needs two
  more months, or who waits for a decision, compared dates by eye. Plan B (ADR-064)
  answered one case of that question, with its own rules (a margin of 24 hours,
  seven paper types) and a banner nobody meets before opening a row. The name, the
  introduction, the tabs and the toolbar took 234 px before the first row.
- Decision:
  1. One sentence above the list: "I have a [full paper] ready [on Mar 15]". Both
     parts are menus: "submission" (any step that enables a new contribution),
     "full paper" (`full_paper`, `regular_paper`, `journal_paper`) or "abstract or
     poster" (`abstract`, `late_abstract`, `extended_abstract`, `poster`,
     `discussion_paper`); and "now", the first day of the next four months, or any
     day within five years. "a submission ready now" is the list as it was.
  2. A step counts when it is still open as that day begins on the reader's
     calendar. Without a published hour, and for our estimates, the official day
     decides: it is that day or later.
  3. Each listed row answers in one place, under its time left: "10 days to spare",
     "due that day", "until 12:59 that day", "~25 days to spare", "may close first"
     (the likely weeks of an estimate begin before the day) or "register first". The
     answer takes the place of the reader's own clock, so the row keeps two lines.
     Where the printed day and the reader's clock disagree about the day itself, the
     answer is the reader's hour ("until Tue 12:59").
  4. "register first": the required first step closes before the day, but is still
     ahead, and the paper itself is due on that day or later, at most 31 days after
     that step (`REGISTERED_GAP_DAYS`, ADR-080). An abstract is usually registered
     while the paper is being written. The row names the paper's day beside the step
     ("Paper Jan 22"). The prototype dropped these venues: on 171 of the next 362
     days at least one would be missing, up to five at a time (Jan 22, 2027: ICML,
     SIGIR, GECCO, KDD and ACM SIGGRAPH). All 42 such gaps ahead are 31 days or shorter.
  5. Plan B is this question with the day after the decision (organizers' calendar)
     and "full paper" filled in, for the venue's own fields. Its rows count from the
     decision ("12 days after it"; with "~" when the decision is our estimate, as in the
     sentence: "after AIES decides, ~Jul 15"). "Every field" widens it, a field the reader
     chooses replaces the default, and the other kinds stay available. Point 4 does
     not apply: a paper under review may not be registered elsewhere. After the
     decision the same view says what is open now, without registered-papers-only
     venues.
  6. Venues that do not answer join the closed ones behind the link beside the
     count, which names the main reason: "76 open then", "32 close before"; its tip
     lists all reasons. When shown, their rows say "closes before" or "no full
     paper" in grey, and neither they nor their opened schedules stand in amber. A
     question starts without them: venues that a link had shown although they have
     closed, and the venue whose Plan B is asked for, step back again.
  7. "Due within" counts from the chosen day; "Open now" and the time left always
     mean now. The Conferences & Map tab lists venues, not dates: only a Plan B
     narrows it. A link to a venue is judged as of today and ends the question if the
     venue would be hidden.
  8. The address holds the question: `ready=2027-03-15`, `kind=full`, and for a Plan B
     `after=` as before plus `field=any`. A kind is written only when it is not the
     default (any; full for a Plan B). A day that has come means now and leaves the
     address. Old addresses keep working; one saved with both `all=1` and `after=` now
     shows the venues that do not fit as well. A day is one step for Back, however it is
     typed.
  9. The page head is one line from 761 px: the name, "Find where to submit next" with
     the list of fields below it (as much of both as fits beside the name, the rest for
     screen readers only; with very large letters the line breaks), the two tabs, theme, share, repository, and Subscribe to
     calendar. "Recent deadline changes" stands in the Subscribe panel and in the
     footer. The repository link shows GitHub's mark, so a star only means "save this
     venue"; "Starred" above the list is a switch like the ranges.
- Changes to earlier decisions: ADR-064 (rules and banner words; the link, `after=`
  and the focus stay), ADR-078 (`routesAfter` became `routesFor`), ADR-041 (the
  introduction is split in two lines; same content), ADR-034 and ADR-073 (tabs in the
  head, no caption under the button), ADR-051 (the range follows the day), ADR-059
  (icon of the repository link).
- Consequences: The first row starts at 172 px instead of 234 on a 1440 px screen, one
  more venue is in sight, and 41 px lower on phones, whose layout is a later step.
  In 136 possible Plan Bs a default of full papers leaves out 0.5 venues of 11 on
  average, which only take short, workshop or resource papers. `assets/question.js` is
  a new page script; the rules are in `logic.js` (`readyOn`, `routesFor`,
  `answerState`, `spareText`). Without JavaScript the sentence is not shown. Tests:
  `tests/js/question.test.mjs`, `tests/question.mjs`, `tests/plan_b_shortlist.mjs`.
- Alternatives considered: the strict rule of the prototype (point 4); a column for the
  answer (an empty column without a question); a page limit or page count in the
  question (51 editions state one, the rest would look unsuitable); a slider only
  (no keyboard or phone way to an exact day; the radar's handle will set the same
  value); keeping Plan B's 24-hour margin (two rules for one question).

## ADR-083: The Radar Above The List

- Status: Accepted direction; step 6 of the build order the owner approved on
  2027-01-02, after seeing it in the January review's prototype. Replaces ADR-074's
  panel. Wording and the points that differ from the prototype are listed in the pull
  request. The radar stands still here; motion is a later step.
- Date: 2027-01-02
- Context: The logo is a radar, the page was a table. A reader saw 12 of 137 open
  calls and had to scroll to learn when the others close or which months are busy in
  a field. Starred venues had a timeline with its own scale, key and folding
  (ADR-074), and the chosen day of ADR-082 had no picture. The list says what is next;
  the radar says when.
- Decision:
  1. One picture of all listed calls between the toolbar and the list. Today is the
     edge of the dark field on the left; the further right a mark stands, the later the
     call closes. Rings are the first of every month, or every week or two in a short
     range, and always one week. Near dates get more room (days to the power of 0.6
     over a year); 30 days are drawn evenly. "Due within" moves the radar closer.
  2. The rows are filters with the numbers of ADR-081: the eight fields, or the topics
     of the one chosen field with "All fields" to go back. With two or more chosen
     fields the eight rows stay. In an opened field the first press leaves only that
     topic, further ones add or take away, and none left means the whole field again.
  3. Every listed venue has a mark in each of its central fields, at the date its row
     counts down to, with the shapes, fills and colours of the list (ADR-080). Small grey
     dots are venues that the filters or the chosen day leave out, and nothing else: a
     listed venue that none of the chosen rows holds keeps its colour in its own fields.
     Names stand where there is room, at the first mark of the venue that has some:
     starred first, then due this week, rank and size. No name touches another; the name
     of an A* or starred venue may stand over up to three lesser marks, which step back.
  4. Pointing at a mark, or at a row of the list with the mouse or the keyboard, draws
     the venue's way: first step, paper, decision, meeting. Each date stands beside,
     above or below its mark, where it touches nothing; what lies beyond the last ring is
     written at the right end, and a date without room is in the tip. A pointer or a
     focus that rests keeps its way when the minute changes. A press on a mark opens the
     venue's row.
  5. The day of ADR-082 is a line with its label ("Ready Mar 15", "ICML decides May 3",
     "~Jul 15" for an estimate), also among starred venues. What closes before it is
     grey; venues that close in the 14 days before it keep their name.
  6. With "Starred" on, or in a shared list, the rows are the venues, each with its
     whole path, in the order of what comes next. All filters count, except that a
     range does not cut a path. At most 14 rows; the axis says "+3 more". The next date
     of a row is always written; two steps close together share one label ("Jan 14, 22").
     Pointing at a date draws it through every row, with its tip at the upper end of the
     line, off the rows one compares. Which edition, submission and decision count
     is ADR-074's rule (`comparedEditions`, `venuePath`). A starred series without a
     coming edition is named above the list.
  7. Everything the radar shows stands in the list too, so the drawing is hidden from
     screen readers. The rows are ordinary buttons; a starred venue's button reads its
     dates as a sentence. All measures follow the reader's letters. High contrast uses
     the system's colours, and pressed buttons its selection colours; the arrows of the
     whole page, which vanished in that mode, show again. Paper gets one drawing that
     fits every sheet (43rem). Without JavaScript there is no radar.
  8. Phones show only the paths of starred venues until the phone step. From 761 to
     1199 px the rows take the place of the field chips on this tab, and the search, the
     archival option and "More filters" share one line.
  9. The frame with its height is in the page, so the list does not move when the
     scripts start. `plot.js` (no page access, unit-tested) says where things stand,
     `radar.js` draws. A topic label over 20 characters needs a name under `short:` in
     `topic_families.yml`.
- Changes to earlier decisions: ADR-074 (the panel, its fold state, "Show all N" and
  the automatic start with two stars go), ADR-049 (field chips on tablets stay on
  Conferences & Map only).
- Consequences: On a 1440 x 900 screen the first row starts at 370 px and nine rows are in
  sight, against 172 px and twelve without the radar, and 234 px and eleven before the
  January steps. A filter pass takes about 2 ms longer on a laptop (7.5 ms with the
  processor slowed four times). Sizes are measured only when the radar's own size
  changes, so a press on a filter costs no page layout. Tests:
  `tests/js/plot.test.mjs`, `tests/radar.mjs`.
- Alternatives considered: a round radar in place of the list, and a turning sweep
  (names unreadable, nothing gained; dropped in the review); the path in every row
  (137 paths at once say nothing); naming every mark (names would touch); a canvas (no
  tokens, no high contrast, one more drawing for print).

## ADR-076: Events End At The Deadline, And Small Finishes

- Status: Built on 2026-12-31 (owner: "Start batch D"); the owner approved the
  result and wording on 2026-12-31.
- Date: 2026-12-31
- Context: Timed calendar events started at the cutoff and ran one hour past it,
  so they blocked time when it was already too late and default reminders came
  minutes before the deadline. Five low-priority points from the November design
  review were also open (ADR-066).
- Decision:
  1. A timed milestone exports the last hour before its cutoff: DTEND is the
     stored instant. All-day events, titles and UIDs are unchanged.
  2. Month views show only the start, one hour early, so the description states
     the cutoff: "Deadline: January 14, 2027 23:59 AoE, when this event ends"
     ("Expected by" for notifications).
  3. Clear filters is disabled and muted while nothing would change. The phone
     filter sheet has its own next to "Show N conferences"; it keeps the sheet
     open. The white boxes behind the sheet's check lists are gone.
  4. The field, topic and series pickers start at "Choose a ...", and their
     buttons appear with a choice. Before, the first entry was preselected.
  5. "N confirmed on the map" joins the count on the toolbar line. The city
     count stays in the city list, which already showed it. The count keeps to
     the right edge when "Show N closed" is hidden.
- Not changed: the empty view already repeats the search (ADR-069). The toolbar
  is one or two lines from 761px and three on phones, where a shorter one would
  hide a control.
- Consequences: Subscribed calendars move existing events one hour earlier at
  their next refresh; downloaded files keep the old times. Tests:
  `tests/test_catalog_metadata.py`, `tests/review_fixes.mjs`.
- Alternatives considered: zero-length events (several apps draw them badly);
  putting the hour in the title (long, and in the organizer's zone); greyed-out
  subscribe buttons (the menu almost filled a laptop screen).
