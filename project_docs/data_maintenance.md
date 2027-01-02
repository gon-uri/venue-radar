# Data Maintenance

Last synchronized: 2026-11-18.

Use this guide to refresh tracked information. For a new series/edition use
[adding conferences](adding_conferences.md); for fields and submission semantics
use [data schema](data_schema.md). [Development](development.md) owns build,
browser and publication commands. The database is canonical YAML;
the website never refreshes organizer information automatically.

## Monthly Refresh Checklist

1. Check the working tree and current project state. Run the read-only report
   from the repository root; use an explicit review date when reproducibility
   or the execution host's timezone matters:

   ```sh
   python3 scripts/maintenance_report.py --as-of YYYY-MM-DD --max-age-days 30
   ```

   Replace `YYYY-MM-DD` with the actual review date. Omitting `--as-of` uses
   the host's current date, which is not necessarily the user's local date.
2. Work through the edition queue tier by tier (`act-now`, `recheck`, `soon`, `later`,
   `call-unannounced`, `schedule-only`, `successor-missing`), then the advisory checks and the
   acceptance and scope backlogs, using official sources. `scripts/source_check.py`
   can list dead links and successor pages first (see below). Check current
   CFP/date pages even when a plausible proxy already exists.
   Recheck final extensions, cutoff zones, mandatory gates, opening evidence,
   meeting/location changes and production steps. An aggregator is discovery
   evidence, not a substitute for the official edition's instructions.
3. Correct the owning YAML file, preserving published edition IDs, deadline
   types and series keys. Record direct evidence and uncertainty notes. Change
   confirmed/estimated flags per fact, not with a blanket confidence promotion.
4. Update `last_checked` only for edition sources actually reviewed; separately
   update `scope_last_checked` after scope review and rank/rate `checked_on`
   after reviewing that evidence. A failed fetch is not proof the old facts are
   still correct; record the failed attempt/conflict in notes and retain uncertainty.
   Do not bulk-stamp untouched records as fresh.
5. Set `data/metadata.yml`'s `last_updated` to the dataset-review date **before**
   rebuilding. This describes the published dataset review, not a claim that
   every tracked source was checked that day. Documentation-only changes do
   not advance it.
6. Validate/test/build, inspect the affected
   public behavior/feeds and update project documentation. Follow
   [development's release checklist](development.md#publication-checklist)
   when publishing is requested.

### What The Queues Do And Do Not Prove

- Edition queue: provisional/estimated upcoming records, stale reviews, empty
  deadline lists, confirmed routes due soon on records not checked lately, and
  latest past editions with no tracked successor. The
  special joint IJCAI-ECAI series does not demand a same-name successor.
- Acceptance queue: missing sourced evidence or evidence more than two years
  old. It does not infer a rate or selectivity band.
- Scope queue: missing profiles, profiles older than `--scope-max-age-days`
  (default 365), and profiles based on an earlier edition once a newer call is
  out (a confirmed fresh-submission route). An edition review does not silently
  refresh scope evidence.
- Archival queue: series with a new-paper route and no value, values read
  from an older call once a newer call is out, and estimated values (ADR-048).
- Rollover ready: a read-only preview of the cadence drafts
  `rollover_editions.py` would write. Add one only from an official announcement
  of the next edition (site, host city, dates or a society listing; a call for
  hosting bids is not one), ADR-054.
- Decision dates: editions with an upcoming main-paper deadline and no
  `notification` milestone, soonest first (ADR-054).
- These are advisory checks, not scrapers. They do not validate URL reachability,
  resolve conflicting official pages, detect every missing submission in a
  nonempty schedule-only list, or verify historical statistics. Review those
  cases editorially and never claim that an empty queue proves data accuracy.

### Tiers, Formats And Advisory Checks

Each queued edition gets one tier, most urgent first:

- `act-now`: a fresh-submission route, or its mandatory gate, is due within 30
  days (an estimated route within 90 days).
- `recheck` (Recheck before deadline): a record queued only because a confirmed
  route or its gate is due within 21 days and the record was last checked 10
  or more days ago. Late extensions and corrections cluster in these weeks;
  look for them. A record already queued for another reason keeps that tier.
- `soon`: due within 90 days. `later`: due after that.
- `call-unannounced`: a meeting that has not started and has no recorded
  fresh-submission route (the site's "Deadline unannounced"); find this
  edition's call. Once the meeting starts it counts as closed.
- `schedule-only`: every recorded fresh-submission route has passed.
- `successor-missing`: the series' latest edition is past or has no remaining
  route, and no later edition is tracked (IJCAI-ECAI stays exempt).

Route rules mirror the site: only supported types count, a gate is never a
route on its own, and an estimate of ours that has passed stays open for its
extra days (`grace_days`, ADR-078), so it stays under `act-now` as "N days ago". Advisory checks, listed apart from the queue, flag passed
estimated deadlines of upcoming meetings, an `opens_at` stored at exactly
midnight on a route that is still open (confirm the source publishes that time;
a day-only opening belongs in notes), confirmed future locations without a
city alias, a confirmed record whose call or confirmed deadline cites an
older year's page (one line per edition; `source_urls` may keep prior editions
as cited history), and aggregator or social-media sources. The acceptance and scope backlogs print a count plus a
sample (`--backlog-sample N`); `--full` lists every row. `--format markdown`
writes a GitHub issue body and `--format json` a machine-readable report.

### Weekly Review Issue

A weekly pass of about 20 minutes over the issue's "New this week", Act now
and Recheck sections catches extensions before deadlines close; the monthly
review covers the rest. Later and Schedule only are collapsed in the issue.

`.github/workflows/maintenance-report.yml` runs every Monday at 06:00 UTC (or by
hand) and rewrites the body of the single issue titled "Review queue" that the
workflow itself created (author `app/github-actions`), creating or reopening it
as needed; an issue someone else opens with that title is ignored. It has `contents: read` and `issues: write` only and
never commits, pushes or comments. Ticked boxes reset each week; discuss in
comments. GitHub disables scheduled workflows after 60 days without repository
activity; if the issue stops updating, re-enable the workflow under Actions.

### Source Checks (Manual, Networked)

```sh
python3 scripts/source_check.py --as-of YYYY-MM-DD --limit 20
python3 scripts/source_check.py --id icml-2027 --id kdd-2027
python3 scripts/source_check.py --series NeurIPS --format markdown --output /tmp/source-check.md
```

It fetches every cited URL of upcoming editions (or the selected ones) and
reports `dead`, `tls-error` (certificate not verified), `blocked` (403/429;
check by hand), `robots` and cross-host `redirect` links. For estimated editions it probes next-year URLs, and for HTML
pages it prints keyword/date snippets beside the YAML dates. `--series` is
ignored when `--id` is given. Snippets are hints,
not evidence. It respects robots.txt, waits at least 1 s per host and writes
only the optional `--output` file. A full run takes 10-15 minutes; on macOS wrap
it in `caffeinate -is` (this does not help with the lid closed). Run it from
the project environment ([development setup](development.md#required-setup-and-checks)).
The python.org macOS Python ships without CA certificates: install `certifi`,
run "Install Certificates.command" or use the system `/usr/bin/python3`,
otherwise every HTTPS URL shows as `tls-error`. A `tls-error` on only a few
URLs usually means that site's certificate is broken; check it in a browser.
Neither case is evidence that a page is gone.

### Log Deadline Changes

After editing submission dates, before the release check:

```sh
python3 scripts/record_changes.py --base origin/main --write
```

It adds each changed date to `data/deadline_changes.yml`. Check every new entry's
`kind`: `moved` only when the organizers changed a date they had published,
`published` when a real date replaced our estimate, and `correction` when our
record was wrong. The release check fails while a change is not logged (ADR-072).

### Correction Reports

"Report outdated info" in each evidence line opens the `correction.yml` issue
form with the edition ID and title filled in. Check the reported problem against
the official source, edit the YAML with that source, rebuild and close the issue
with the commit. A report is a lead, not evidence; never apply it unverified.

## Estimates And Next Editions

Preview supported recurrence without changing files:

```sh
python3 scripts/rollover_editions.py --as-of YYYY-MM-DD
```

The helper considers each series' latest tracked edition once that meeting has
ended or once all of its fresh-submission routes have closed (ADR-039), so the
next call can appear early as an estimated row. `CADENCE_YEARS` is an explicit
allowlist, not a recurrence guesser:
annual, biennial and IFAC SYSID's triennial patterns are configured separately.
It skips already tracked next editions, advances by that cadence, and accounts
for leap-day shifts. Irregular/joint/workshop series require individual review.

Only after checking cadence and official sources, append reviewed drafts with:

```sh
python3 scripts/rollover_editions.py --as-of YYYY-MM-DD --write
```

Limit drafting to reviewed series with a repeatable `--series "Exact Key"`
(for example `--series NeurIPS --series ICLR`); unknown keys are rejected.
Drafts keep the prior edition's `last_checked`, so they stay in the review
queue until their sources are actually checked.

Important: without `--series`, `--write` appends **all** candidates in the
preview and writes canonical YAML. It never overwrites an existing edition ID.
Inspect the diff immediately, validate it and do not publish untouched drafts.

The helper copies prior fields/milestones, shifts timing, marks estimates,
sets location unannounced and removes `opens_at` and `open_observed_on`
(openings are never guessed). Review/remove unsupported track/publication
assumptions, extensions, timezones and schedule-only steps; point `website` at
the series home page and replace prior-edition links where a current call
exists. Set `last_checked` only after an actual official-source review.
Shared scope/rank/family mappings are not duplicated into the edition.

A defensible proxy can remain useful with estimated confidence. If recurrence
or next-edition timing cannot be supported, keep the latest historical edition
and its review item instead of inventing future dates or an annual pattern.

## Deadline And Opening Review

Follow [the field and status contract](data_schema.md#milestone-fields).
Meeting confidence, individual deadline certainty, cutoff precision and portal
opening evidence are independent. In particular:

- A confirmed meeting can have an estimated paper deadline or no known call.
- A known deadline day with an unknown hour uses `time_precision: date`; it is
  not an inferred day. Store 23:59 AoE; the site counts down to 23:59 in the
  host city's `tz` instead, so confirmed cities need a correct zone.
- When official sources disagree on a cutoff, store the earliest stated instant
  and a short `cutoff_note`; the page marks it with an asterisk (ADR-040).
- A day-only opening stays in notes until an exact published time or live
  portal can be verified. Do not manufacture midnight `opens_at`.
- A submission portal's own configuration is official evidence (ADR-043).
  OpenReview's public API (`api2.openreview.net/invitations?id=...`) shows a
  submission invitation's opening (`cdate`), due date (`duedate`) and who may
  submit (`invitees: ["~"]` means any signed-in user). A due date matching the
  page's day fixes a day-only cutoff's hour; a live, unexpired invitation open
  to all users supports `open_observed_on`. A conference-wide EasyChair "open"
  message supports it only when the call has one new-paper track. Say in notes
  which evidence was used.
- Mandatory abstract/registration gates close fresh submission routes when
  they pass. Independent abstracts do not gate unrelated papers.
- "Open now" and "Opens <date>" need evidence. An unknown opening shows no tag,
  and the opened row says "opening not verified" (ADR-073).
- After a new or changed `label`, look at the step's name in the list. Add a
  `short_label` when `validate.py` asks for one or the name reads badly (ADR-080).
- Workshop proposals, commitments, revisions and camera-ready dates remain
  schedule details, not fresh research-contribution countdowns.
- Record the main track's decision date as a `notification` milestone
  (ADR-054). Use the edition's own call when it states one; otherwise project
  it, `estimated`, from the previous edition's official decision date, shifted
  by the same days as the stored paper deadline (from the original pair when
  that deadline was extended), sourced to the previous edition's page. It must
  follow the first submission deadline and not be after the meeting starts.
- Project an estimate from the deadline an edition first published, not from an
  extension of it: an extension is granted once the call is out and says little
  about the next call. Say in `notes` which date was used.
- When only a month is announced, store its 16th or 17th as `estimated`: the weeks
  beside the date (21 days before to 14 after) then cover the whole month (ADR-080).
- The estimate of a submission step stays visible as "any day" for 14 days after
  it has passed, fewer right before the meeting (ADR-078). Look for the call in
  that time and replace or move the estimate; after it the venue counts as closed.
- Abstract books/archives are not full-paper proceedings. Keep format caveats
  in labels, descriptive metadata and project notes; current UI stays intact.

## Topics, Profiles And Locations

Use [topic audit](topic_audit.md) and [scope curation](conference_scopes.md).
Keep the eight agreed families and stable leaf slugs. Whole-family filters use
central series identities, not any incidental ML method; individual leaves
use the curated primary/additional union. Main tags cap at four, extras at six;
these are limits, not targets. Never import an exhaustive CFP inventory.

Only confirmed cities get exact `location` aliases, approximate centers and an
IANA `tz` in `data/cities.yml`. Distinguish homonymous cities; do not guess hosts, silently
geocode ambiguous strings or claim venue-level accuracy. When organizers name
only an island or region (CNS* and ITISE: "Gran Canaria"), an explicitly
commented region-level alias may use its geographic centre. Future confirmed/
announced non-online meetings appear on the map; estimates and ongoing/past
meetings do not. The submission-options filter is deadlines-only.

## Ranking And Acceptance Evidence

Match exact main-track series to the configured official releases. Never
borrow a rank from a parent workshop venue, joint edition, homonymous acronym
or old ranking list. Missing mappings show a dash/Unranked filter state, not C.
Keep CCF PDF/page provenance separate from the public navigation webpage.

Re-audit ranks when the publisher changes its list; a new release also requires
updating the validator's release rules, metadata, links and tests.
A review-date edit alone does not migrate a ranking release.

Historical acceptance evidence must retain year, actual track/population,
source and any approximation. Abstract acceptance is not full-paper selectivity.
The numerical bands, implemented in `validate.acceptance_band`, are:

| Band | Historical rate |
| --- | --- |
| Very low | under 20% |
| Low | 20% to under 30% |
| Moderate | 30% to under 40% |
| High | 40% to under 60% |
| Very high | 60% or above |

A sourced qualitative-only entry needs `band` and `basis` and displays
`(estimated)`. Otherwise leave the series absent/Unknown. Do not derive rates
from rankings, the retired Difficulty field, reputation or accepted-only lists.

### Submission Rules (ADR-075)

When you review a call, add or correct its entry in `data/paper_facts.yml`:
length, review, preprints and dual submission, for the main paper route (or the
abstract, where only abstracts are taken). Read this edition's own pages, or a
standing policy they link as applying; never last year's call. Leave out a rule
the call does not state. Set `checked` to the review day. A new edition starts
without rules.

### Archival Option Values (ADR-047)

Work through the "Archival option" backlog in the weekly report. For each
series, read the newest published call and update its entry in
`data/archival_options.yml`. Set `source_year` to that call's edition and
`checked` to the review day. Yes needs a track for new papers whose accepted
papers appear in the conference's own archival proceedings or journal; opt-in
or opt-out counts. Abstract volumes do not count, even with a DOI, ISBN or
journal supplement ("papers only", owner decision 2026-11-05). A call that
calls its own proceedings non-archival settles No (CogSci, 2026-11-14). Neither do
doctoral consortia, talks on already published papers or satellite-workshop
proceedings. Use `estimated: true` when the call is silent and the value rests
on the meeting's format. Never infer a value from `submission_type`, ranks or
OpenReview; leave a series absent when official sources do not settle it.
Quote `"yes"`/`"no"` in YAML. Add new evidence to a dated JSON file under
`project_docs/archival_research/`, or to the entry's `note`.

## Evidence Follow-Ups

Consult the dated records rather than maintaining a second competing list:

- [Candidate backlog](conference_candidates.md): approval/aliases and deferred
  venues; candidates are not confirmed calendar data.
- [AI/vision expansion](vision_ai_expansion.md): FG/IJCB extensions/openings,
  conflicting ICCV dates, biennial editions and rate limitations.
- [Language/robotics expansion](nlp_robotics_expansion.md): ARR versus commitments,
  RSS gates, proposed SIGIR/SMC dates and irregular NAACL/COLING/IJCNLP cadence.
- [Complex-systems/neuroscience expansion](dynamics_neuroscience_expansion.md):
  abstract-only evidence, ICCN conflicts, BioCAS route and unannounced regional calls.

These are dated review priorities. Recheck against current sources; do not
interpret an older phrase such as "upcoming" or "closed" as today's live status.

## Project Services

### Community Setup

Giscus is optional public GitHub Discussions integration. The owner of a fork
must enable Discussions, install the [Giscus app](https://github.com/apps/giscus)
for that repository, choose a category and verify the rendered live widget.
The maintained configuration lives in `assets/site.js`. It uses repository ID
`R_kgDOTQKmZg`, Announcements ID `DIC_kwDOTQKmZs4DHLTi`, and specific mapping term
`Venue Radar community` for this repository. Preserve that mapping during
routine edits; changing it can create a new comment thread. GitHub sign-in is
required. The direct Discussions link and request form work independently.
Existing setup verification is a historical baseline, not something rechecked
by a build. Recheck the official configuration when changing these services;
private session notes are not required for that workflow.

### Repository Rename

Current repository: https://github.com/gon-uri/venue-radar
Current Pages site: https://gon-uri.github.io/venue-radar/

A future rename requires updating `SITE_URL` in `scripts/build_ics.py` (subscribe
links, feed descriptions and the X share link use it), public links, Giscus's repository name,
regression expectations and Git origin, then checking Pages configuration/live
comments/downloads. Preserve Giscus IDs/mapping and the historical
`scientific-conference-calendar` UID namespace. Download paths remain relative;
subscribers must update obsolete absolute feed URLs. A repository redirect
is not a Pages/feed redirect. Use the release checklist, not a blind global
replacement of every historical namespace or dated evidence record.
