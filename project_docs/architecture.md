# Architecture

Last synchronized: 2026-10-30.

## System In Brief

Venue Radar is versioned YAML plus Python generators and a self-contained static
HTML page. GitHub Pages publishes committed `docs/` from `main`. There is no
SQL database, backend, paid hosting or OpenAI API dependency. Python/PyYAML are
the required build tools. CI also runs Node's built-in test runner on the client
logic; optional Node tools support branding and browser QA.

Repository: https://github.com/gon-uri/venue-radar
Website: https://gon-uri.github.io/venue-radar/

```text
reviewed YAML + local assets
        -> validate.py + Python tests
        -> build_all.py
        -> committed docs/: index.html, series pages, conferences.json, ICS feeds
        -> GitHub Pages (main/docs)

```

Organizer pages are reviewed by maintainers, not fetched by the website.
No map tiles, geocoder or organizer API is called at runtime. The optional,
lazily loaded Giscus client uses public GitHub Discussions; it is not a project
backend. No calendar/ranking/filter feature depends on it. Each page also
reports one cookie-free page view to the owner's GoatCounter site (ADR-071);
it is not a dependency either, and blocking it changes nothing on the page.

## Source Ownership

| Path | Owns |
| --- | --- |
| `data/conferences.yml` | Edition identities, meeting dates, milestones, evidence, confidence, main display topics. |
| `data/topics.yml` | Stable controlled leaf vocabulary. |
| `data/topic_families.yml` | Eight-family IDs/names/order, short `chip` names for the filter bar (ADR-049), leaf ownership and compact display labels. |
| `data/conference_families.yml` | One-to-three central family identities per exact series. |
| `data/conference_scopes.yml` | Sourced series prose, curated extra leaves and independent review date/year. |
| `data/cities.yml` | Exact location aliases, approximate city centers and each city's IANA time zone (`tz`), which also gives its map-index region (ADR-061). |
| `data/icore_rankings.yml` | Direct current-release series ranks and official portal IDs/evidence. |
| `data/ccf_rankings.yml` | Direct series ranks, PDF/page evidence and separate navigation webpage. |
| `data/acceptance_rates.yml` | Historical track/year/percentage or sourced qualitative-only bands. |
| `data/archival_options.yml` | One sourced archival-option value per exact series (ADR-047). |
| `data/paper_facts.yml` | Sourced submission rules per edition ID (ADR-075). |
| `data/metadata.yml` | Published dataset review date. |
| `data/retired_identities.yml` | Reviewed list of intentionally retired edition IDs or event UIDs (normally empty). |
| `assets/` | Embedded site CSS/JS, the SVG mark and favicon, fonts, map geometry, link-preview card and vendor notices. |
| `docs/` | Generated public HTML and ICS only; never edit by hand. |
| `project_docs/` | Public handbook, source evidence and technical decisions. |
| `private_notes/` | Optional gitignored working logs, brainstorming and design/copy history; not a build input. |
| `.github/ISSUE_TEMPLATE/` | Public conference request and correction forms. |
| `.github/workflows/build.yml` | CI: validation, Python and Node unit tests, build, then docs-drift, inline-script and identity checks. Never commits. |
| `.github/workflows/maintenance-report.yml` | Weekly rewrite of the single "Review queue" issue. Never commits. |
| `.github/pull_request_template.md` | Publication checklist for pull requests. |

Each record is an edition; shared maps join by exact `series`. Ranks/rates/scopes
are not copied into each edition. See [data schema](data_schema.md) for fields
and [adding conferences](adding_conferences.md) for all companion updates.

## Code Ownership

| Module | Responsibility |
| --- | --- |
| `scripts/validate.py` | Edition/rank/rate validation, date parsing (review days such as `last_checked` may not be in the future), slugs, supported submission types and acceptance bands. Its CLI also validates families/cities/scopes. |
| `scripts/catalog_metadata.py` | Family/city and complete series-family validation; confirmed-city event payload; `successor_map` shared by the site's "Next:" links and the review queue (ADR-046/048). |
| `scripts/step_names.py` | The short name of a submission step in the list, from `short_label` or `label`, and the checks behind `validate.py` (ADR-080). |
| `scripts/paper_facts.py` | Submission-rules loading, validation and HTML block (ADR-075). |
| `scripts/archival_options.py` | Archival-option loading, validation, per-row value and "(est.)" rule, tag and feed labels (ADR-047). |
| `scripts/conference_scopes.py` | Profile validation, deduplicated topic union and missing/stale/prior-edition scope queue. |
| `scripts/build_ics.py` | Escaped/folded VCALENDAR output, stable ordering/UIDs, exact and all-day deadline events. |
| `scripts/build_site.py` | HTML/table/milestone generation, head metadata, icon sprite, evidence lines and host-zone cutoff instants. Embeds the assets below and a small JSON config. |
| `assets/logic.js` | Pure client logic: search matching, aliases and suggestions (ADR-069), countdown text (whole days, hours in the last week, coarse units for estimates; ADR-044/080), the weeks an estimate may fall in, UTC/local clocks and submission-route state. Unit-tested in `tests/js/`. |
| `assets/core.js` | Page wiring: filters, URL state and deep links, starring, row ordering, next-step/successor lines, the collapsed milestone summary, opening rows (whole-row click, timeline marks and scrolling; ADR-068), empty states and the minute refresh. Conferences-tab rows take their search text from the deadline row's `data-search-base` prefix (ADR-048). |
| `assets/plot.js` | Where things stand on the radar: scale, rings, labels and names (ADR-083). No page access; unit-tested in `tests/js/plot.test.mjs`. |
| `assets/radar.js` | The radar above the list: its rows as filters, the marks of the calls, the paths of starred venues, pointing and pressing (ADR-083). `core.js` calls `renderRadar` once per filter pass. Which dates make a path is in `logic.js` (`pathOf`, `venuePath`, `comparedEditions`). |
| `assets/matches.js` | What the filters find (ADR-081): a number beside every option, the wider field, the reason a row is listed, marked words and the nearest venue after an empty range. Which words and topics count is in `logic.js` (`findTerm`, `matchReasons`). |
| `assets/map.js` | The offline map with its city index (token colours). Built with Leaflet and the land shapes into `docs/static/map.js`, which the page loads when the map is first opened (ADR-079). |
| `assets/site.js` | Mobile cards, family/leaf matching, calendar menu, instant `data-tip` tooltips, loading the map code, optional Giscus loading, opening More filters for the 1200 px rail (ADR-058), and the phase 3 aids: theme toggle, "/" search, rail collapse, phone filter sheet and the Agenda layout (ADR-059); the Giscus theme follows the page theme (ADR-066). |
| `data/deadline_changes.yml`, `scripts/deadline_changes.py`, `scripts/record_changes.py`, `scripts/build_changes.py` | The deadline-change log, its checks, and its page and feed (ADR-072). |
| `assets/visits.js` | The cookie-free visit counter on every page (ADR-071). |
| `assets/base.css`, `assets/site.css` | Base tokens and layout, then brand/mobile/feature styling; embedded in that order. |
| `assets/question.js` | "I have a … ready …" above the list, the answer in every row, Plan B and the shared shortlist with their banner (ADR-082, ADR-064, ADR-065). Which steps count is in `logic.js` (`readyOn`, `routesFor`, `answerState`, `spareText`). |
| `scripts/build_series.py`, `assets/series.css`, `assets/series.js` | One static page per series, shared `docs/static/` files and `sitemap.xml` (ADR-070). Colours come from the tokens in `base.css`; the countdown comes from `logic.js`. |
| `scripts/build_data.py` | The public data file; fields are listed in [public data](public_data.md). |
| `scripts/build_all.py` | Validate source data, build ICS and standalone HTML. Run the standalone validator too; do not skip registry checks. |
| `scripts/maintenance_report.py` | Read-only edition queue with urgency tiers (including a pre-deadline recheck), advisory checks, and acceptance/scope backlogs (text, markdown or JSON). |
| `scripts/source_check.py` | Manual, networked check of cited URLs and successor pages. Report-only; never run in CI. |
| `scripts/check_identity.py` | Fails when a published UID or edition ID disappears without a retirement entry. |
| `scripts/release_check.py` | Local release gate covering what CI covers (ADR-069): validation, Python and Node tests, published identities, logged deadline changes, browser checks, build, determinism, docs drift, non-blocking size budgets (WARN at 90% of the 1 MB feed limit or above 500 KB gzipped page; ADR-048, ADR-070), whitespace, private notes and dataset freshness (`last_updated` not before the newest review and not in the future). |
| `scripts/rollover_editions.py` | Preview or explicitly append cadence-based estimates; never overwrites existing edition IDs. |
| `scripts/build_readme_banner.mjs`, `scripts/build_social_card.mjs` | Optional tools rendering the README banners and link-preview card from `assets/venue-radar.svg` and the embedded fonts (ADR-057). |
| `scripts/build_readme_images.mjs` | Optional tool rendering the README screenshots (`assets/readme/`) from the committed page, offline and with a pinned clock. |
| `tests/test_*.py` | Unit/data/rendering/workflow/documentation regressions. |
| `tests/js/*.test.mjs` | Node built-in-runner tests for `assets/logic.js` and `assets/plot.js`. |
| `tests/browser_smoke.mjs` and imported suites | Interactive desktop/mobile, route, map and overflow regressions using a frozen reference date and the frozen catalogue. |
| `tests/build_fixture_page.py`, `tests/fixtures/catalog/` | Builds the browser suite's page from a frozen copy of `data/`, selected with `VENUE_RADAR_DATA` (ADR-069). Test input only; never current data. |
| `tests/series_pages.mjs` | Data-independent browser check of every series page. |
| `tests/live_page.mjs` | Data-independent browser check of the published page. |

Client code lives in `assets/` (ADR-040). Pure functions that need no page go
in `logic.js` with a unit test; code that reads or changes the page goes in
`core.js`, `radar.js`, `matches.js`, `question.js` or `site.js`. The generator emits markup, the
`#venue-config` JSON and the asset contents in this order: map events and site.js,
config, logic.js, plot.js, radar.js, matches.js, question.js and core.js. `map.js` is the only page script outside the page.
Prefer these boundaries; a documentation cleanup is not a reason to move
behavior.

## Generated Outputs And Identity

- `docs/index.html`: HTML with the inlined SVG mark, SVG favicon, embedded
  Sora/Inter/Geist Mono fonts, light and dark tokens and CSS/JS; complete
  without other files except for the map. Its link-preview image is `assets/branding/social-card.png`, served from the
  repository's `main` branch because `docs/` holds only generated output.
- `docs/static/map.js`, `docs/static/map.css`: pinned Leaflet, Natural Earth land
  geometry and the map code, without conference data. The page asks for them
  with a hash of their content in the address (ADR-079).
- `docs/calendar-all.ics`: meeting dates plus recorded deadlines.
- `docs/deadlines.ics`: recorded deadlines, including schedule-only steps.
- `docs/conferences.ics`: meeting dates only.
- `docs/submissions.ics`: supported fresh-submission deadlines and their mandatory gates.
- `docs/tags/<leaf-slug>.ics`: topic-union events, not broad central-family feeds.
- `docs/families/<family-id>.ics`: submission deadlines of the series whose
  central identities include that family (ADR-062).
- These six kinds of combined feed leave out past editions: those whose
  meeting and every milestone ended before `metadata.yml`'s `last_updated`
  (ADR-053). The two feed kinds below keep every edition.
- `docs/conferences/<edition-id>.ics`: one edition's meeting and milestones.
- `docs/series/<series-key-slug>/index.html`: every edition of one series; the
  address is as stable as the feed key.
- `docs/changes/index.html`, `docs/changes.xml`: recent deadline changes.
- `docs/conferences.json`: the whole catalogue; `docs/sitemap.xml`: all pages.
- `docs/series/<series-key-slug>.ics`: every edition of one series; subscriptions
  roll forward as new editions are added. Keyed by the exact `series` value.

Every feed asks clients to refresh daily (REFRESH-INTERVAL/X-PUBLISHED-TTL).
The header's Subscribe to calendar menu offers Google/Apple/copy-link/download
for the aggregate, topic and series feeds (ADR-039).

All recorded milestones can enter ICS even if they are not fresh-submission
opportunities. The website's "Show closed" button does not change downloads.
A timed milestone exports the last hour before its cutoff, so the event ends at
the deadline, and its description states the cutoff (ADR-076). Date-only cutoffs
and every estimated milestone export all-day events (ADR-078). A `cutoff_note` is added to the event
description. Event titles are `<short title> (est.) · <label>`; descriptions
carry status, submission format, the source and a link to the edition row;
an edition's Notes appear once, on its meeting event (ADR-045). The four
display topics travel as CATEGORIES. A test keeps every feed below
1 MB (ADR-044). UTF-8 line folding and CRLF are
intentional; do not trim folded content spaces as cosmetic whitespace fixes.

Published edition IDs/deadline types determine UIDs. Keep the historical
`scientific-conference-calendar` namespace despite the repository rename.
Correct timing/source/labels in place without creating duplicate subscription
identities. Topic slugs and Giscus IDs/mapping are similarly durable.

## Current Browser Contracts

- Shared search, sizes, independent ICORE/CCF ranks, acceptance bands and topics
  filter both tabs and the map. OR applies within each metadata group; separate
  metadata groups combine with AND.
- Whole-family selection matches curated central identities; partial leaf
  selection matches the primary/additional union with OR within a family and
  ANY/ALL across selected families. Selecting every child equals the parent.
  "Show them too" widens whole fields to venues with one of their topics
  (`wide=1`). Every option shows how many venues it lists together with the other
  filters, and a listed row shows why it is there (ADR-081).
  Tables show at most four main topics; scope prose is searchable.
- Status, countdown and collapsed milestone share the same next required author
  action. Mandatory gates precede paper deadlines and can close that route.
  Organizer proposals, openings and production dates stay schedule-only.
  A passed estimate of a submission step keeps it open for up to 14 days as "any
  day" (`grace_days` in `validate.py`; `stepIsOver`, `latestTime` in
  `logic.js`; ADR-078).
- "I have a … ready …" above the list (ADR-082; `question.js`, rules in `logic.js`):
  a kind and a day decide which steps count (`routesFor`), `answerState` gives the
  state every part of the page uses, and each row says how well the day fits. A Plan
  B (`after=`) is the same question for the day after a decision. Venues that do not
  answer count with the closed ones.
  Exact status/evidence rules are in [data schema](data_schema.md#public-status-contract).
- Upcoming Deadlines lists open, scheduled, confirmed opening-unverified and
  estimated routes, and venues open to registered papers only; "Show N closed" adds the rest and "Hide closed" removes
  them (`openOnly` in `core.js`). Clear filters returns to that default list.
  `build_site.py` writes the rows in the page's order on the review date
  (`in_list_order`), so nothing moves when the script starts; only a venue for
  registered papers joins the list then.
- Each filter choice is one step in the browser's history (`setAddress` in
  `core.js`); `window.restoreView` in `site.js` reads the address again on Back.
- Deadline columns: Conference, Time left, Next milestone, ICORE / CCF,
  Accept. rate, Topics, and Size from 1440px (below it in the opened row). A row
  has two lines, its marks say published or estimated, and it shows one state,
  the first that applies: closed, registered papers only, any day, main papers
  closed, open now or opens on a date (ADR-073, ADR-080).
- A required first step that has passed closes a route to new papers. When its date
  was published and the paper follows within 31 days, the venue stays listed as
  `registered` (`registeredRoutes` in `logic.js`), never counted as open.
- At meeting start, the edition leaves Upcoming Deadlines and the future table;
  ongoing/past editions remain in a separate collapsible conference table.
  Map markers require confirmed/announced, mapped, non-online future meetings.
- Mobile is up to 760px: compact cards put the name and countdown (or dates)
  on the first row with the next milestone and any known rank and rate below,
  plus independent More info disclosures. Desktop keeps its columns under a sticky header, with two topics, one per line, and
  Size from 1440px. Search and the family/archival chips stay visible (from 761 to
  1199px the radar's rows replace the family chips on Upcoming Deadlines, ADR-083); "More
  filters" starts collapsed below 1200px unless the link uses one of its
  filters (ADR-049, ADR-058). Expanded rows add the archival track line and a closed
  "About this venue" disclosure with the scope summary (ADR-050). "Due
  within" buttons limit Upcoming Deadlines by next-action time, using
  `logic.js` `withinWindow` (`within=` link key; ADR-051). Resizing
  preserves the user's disclosure choices; no-JS retains full metadata access.
- Abstract-only publication formats use existing milestone/status wording and
  documented notes (ADR-036). The archival option tag and filter (ADR-047)
  are the one publication UI: a Non-archival tag beside the next milestone (Upcoming Deadlines;
  ADR-073), both kinds under the dates (Conferences & Map) with an instant `data-tip` bubble, a full-width
  filter row with visible description, `archival=1` in the link, and a
  result-line count of conferences hidden as not checked yet.
- Confirmed exact cutoffs show their stored clock ("23:59 AoE", "20:00 UTC")
  and, in the last 31 days, the viewer's local time; estimated/date-only ones
  never show an hour.
  Mobile cards show the counted-down action under the name (ADR-073).
- Search is accent-insensitive and requires every word; short words match word
  starts. Empty views explain hidden closed/unannounced matches; closed rows
  link to a tracked successor edition. Re-renders never move focused rows.
- A day-only cutoff stored as 23:59 AoE counts down to 23:59 in the host city's
  zone (cities.yml `tz`, else a real edition `timezone`) on that day, never
  later than AoE; the tooltip names the zone. A cutoff with a `cutoff_note`
  shows an asterisk and the note (ADR-040).
- Rows have stable anchors: `#<edition-id>` opens that edition and
  `#<series-slug>` the series' next edition, revealing it if filters hide it.
  Filters, search, match mode, tab and toggles live in the query string; a
  followed hash is dropped once the visitor changes the view. Series
  can be starred per browser (localStorage `venue-radar:starred`), with a
  Starred filter that turns the radar into their whole paths (ADR-083), and
  feed shortcuts. Expanded schedules and mobile More
  info show an evidence line: sources, review date, Copy link and a prefilled
  correction form.

UI dimensions/colors and their approved history are covered by source assets,
regression tests and ADR-022/024/025/032-036, not repeated in every handbook file.
Selected copy lives in [site copy](site_copy.md) and [sharing](sharing.md);
selected assets/provenance in [branding](branding.md).
Licensing: MIT code, CC BY 4.0 original content/artwork, preserved vendor notices.
Both licenses permit commercial reuse with their respective notices/attribution.

## Change And Publication Boundaries

Maintainers review official sources, edit owning YAML, update actual review
dates, validate/test/build, inspect results and
commit source/output together when publishing. CI validates, runs the Python
and Node unit tests and rebuilds. It fails when committed `docs/` differ from
the fresh build, when an inline script has a syntax error, or when a published
identity disappears without a retirement entry. It does not scrape sources,
refresh evidence, enforce freshness, or commit its build output. Pages serves
the committed files, not CI's working copy.

Use [data maintenance](data_maintenance.md), [adding conferences](adding_conferences.md)
and [development](development.md) for commands and acceptance criteria. Current
state and release verification belong in [implementation status](implementation_status.md),
future work in [roadmap](roadmap.md), and technical rationale in [decisions](decisions.md).
Detailed working logs stay local under the [documentation policy](documentation_policy.md);
private notes are never a required input for agents, contributors or builds. Follow
[AGENTS.md](../AGENTS.md) and the [documentation index](README.md), not a requirement
to read every historical proposal before a small change.
