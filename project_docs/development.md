# Development And Publication

Reviewed: 2026-10-30. Run commands from the repository root. See
[the documentation index](README.md) for data ownership and task guides.
The public README remains nontechnical. This project needs no dev server,
backend, npm app build, secret, paid hosting or OpenAI API.

## Required Setup And Checks

`.python-version` pins the interpreter (3.12); both CI workflows read it, and
uv and pyenv honour it. A git-ignored `.venv` keeps dependencies isolated.
With [uv](https://docs.astral.sh/uv/) (it fetches 3.12 if needed):

```sh
uv venv .venv
uv pip install --python .venv/bin/python -r requirements.txt certifi
source .venv/bin/activate
```

Or, with a Python 3.12 already installed:

```sh
python3.12 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt certifi
```

`certifi` is optional; only `scripts/source_check.py` needs a CA bundle. The
commands below assume the activated environment. Another Python 3 with PyYAML
also works, but check it first: on some machines the default `python3` lacks
PyYAML, and the python.org build lacks CA certificates.

Do not reinstall dependencies unnecessarily if the configured environment
already has them. Standard verification is:

```sh
python3 scripts/validate.py
python3 -m unittest discover -s tests -v
node --test tests/js/*.test.mjs
python3 scripts/build_all.py
```

Run standalone validation even though the build also validates: it explicitly
checks all family/city/series registries. The Node tests need Node 18 or later
and no npm install; pass the glob, not the bare directory. CI runs all four
steps, then fails if the committed `docs/` differ from its fresh build, if an
inline script fails `node --check`, or if a published identity disappeared. It
does not commit regenerated files or independently confirm organizer facts.

### Release Check And Identity Check

```sh
PLAYWRIGHT_DIR=/path/to/tools python3 scripts/release_check.py [--skip-tests] [--skip-browser]
python3 scripts/check_identity.py --base origin/main
```

`release_check.py` runs validation, the Python tests, the build, a second build
compared byte for byte, a check that `docs/` matches the git index, size
budgets (a non-blocking WARN near the 1 MB feed limit or above 500 KB gzipped
page, ADR-057, ADR-070), the whitespace check below, an empty `git ls-files private_notes/`, and
`metadata.yml` `last_updated` not older than the newest `last_checked`. Run it
after staging the intended change; it regenerates `docs/` but never stages,
commits or pushes. It also runs the Node tests, the identity check against
`origin/main` and both browser checks (ADR-069). `PLAYWRIGHT_DIR` is a folder
whose `node_modules` has Playwright; without it, Node or Chrome the browser
checks are reported as SKIP, and CI remains the gate. `check_identity.py` compares the UIDs in `docs/calendar-all.ics`
plus every per-edition feed (combined feeds leave out past editions, ADR-053)
and the edition IDs with a base ref; run it after `build_all.py`. A removal needs a
reviewed entry in `data/retired_identities.yml` (see the
[data schema](data_schema.md#companion-files-and-stable-identity)).
`requirements.txt` pins PyYAML; bump it in its own commit.

Open `docs/index.html` directly for preview. Builders embed local assets;
no development server is required. Never manually edit generated HTML/ICS.
Source plus generated output belong in the same data/UI release.

## Browser Verification

Use browser smoke when adding conferences changes route/filter/map data or
when editing public UI. Inspect representative desktop and mobile screenshots.
Documentation-only edits can use unit/link/example checks and prove all public
artifacts unchanged without repeating an unrelated browser run.

`tests/browser_smoke.mjs` imports the submission, mobile-card, expansion,
venue-feature (cutoff clocks, focus, search, empty states, successors,
calendar menu, tablet and no-JS) and more-feature (deep links, URL state,
evidence line, starring, status guide, host-zone cutoffs, sticky header,
compact cards, link previews) and archival-option (tags, filter, `archival=1`,
not-checked count, phone layout) suites, plus the filter-rail
(`tests/filter_rail.mjs`, ADR-058), phase 3 (`tests/phase3.mjs`, ADR-059)
city-index (`tests/city_index.mjs`, ADR-061) and review-fix
(`tests/review_fixes.mjs`, ADR-066) and row-timeline (`tests/row_timeline.mjs`, ADR-068) suites. It freezes a reference date and checks desktop/mobile at
1440/1051/1050/768/390/320px, route/countdown/gate transitions, independent card
expansion, filters/scope matching, maps, branding, light and dark schemes,
accessibility and overflow.
It also covers search and the place/date lines (`tests/search.mjs`, ADR-069), the
radar with its fields, topics and starred paths (`tests/radar.mjs`, ADR-083) and every number
beside a filter against its list (`tests/filters_answer.mjs`, ADR-081).
Independent checks run side by side, each in its own browser context.

The suite tests a page built from the frozen catalogue in
`tests/fixtures/catalog/`, so its expected dates, counts and IDs do not change
with data updates. Do not refresh that copy or edit expectations for a data
release; change them only with the code that needs it.
`tests/live_page.mjs` checks the published page with current data and names no
conference, date or count. `tests/series_pages.mjs docs` checks every series
page the same way (ADR-070). They block Giscus and Google Tag Manager requests
(no statistics are sent) and never sign in, comment, post on X or star.
CI runs all three in the `browser` job (ADR-063, ADR-069). A failure fails the
Build workflow and keeps screenshots as `browser-screenshots` for 7 days.

Browser checks need optional Playwright and an existing compatible browser.
In Codex, discover the configured Node/dependency paths through the workspace-
dependencies tool; otherwise use an isolated local maintainer installation.
Set `NODE_BIN` to the executable, `NODE_DEPENDENCIES` to its module directory
containing Playwright, and `CHROME_BIN` to an existing Chrome executable when
Playwright's default browser is unavailable. Do not add app dependencies merely
for this QA step. An isolated install outside the repository works, e.g.
`PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install playwright@1.48.2` in a scratch
folder, with `CHROME_BIN` pointing at the system Chrome.

```sh
TOOLS_DIR="$(mktemp -d "${TMPDIR:-/tmp}/venue-radar-tools.XXXXXX")"
ln -s "$NODE_DEPENDENCIES" "$TOOLS_DIR/node_modules"
cp tests/*.mjs "$TOOLS_DIR/"
python3 tests/build_fixture_page.py "$TOOLS_DIR/fixture"
CHROME_BIN="$CHROME_BIN" SCREENSHOT_DIR="$TOOLS_DIR/previews" "$NODE_BIN" "$TOOLS_DIR/browser_smoke.mjs" "file://$TOOLS_DIR/fixture/index.html"
CHROME_BIN="$CHROME_BIN" "$NODE_BIN" "$TOOLS_DIR/live_page.mjs"
CHROME_BIN="$CHROME_BIN" "$NODE_BIN" "$TOOLS_DIR/series_pages.mjs" docs
```

With no URL argument, `live_page.mjs` checks `docs/index.html` in the current
checkout, including paths with spaces. To verify the published site, pass it
`https://gon-uri.github.io/venue-radar/`. Report unavailable
browser tooling rather than claiming checks ran. Keep helper imports together.

## Branding Tools

Brand changes require their own approved scope. The master mark is
`assets/venue-radar.svg`; the favicon is its hand-kept 16 px variant. Banners
and the social card are rendered from the SVG and the embedded Sora/Inter
WOFF2 files with Playwright (an optional maintainer dependency, not a runtime
requirement). There is no raster source to recolor.

With the same isolated runtime:

```sh
cp scripts/build_readme_banner.mjs scripts/build_social_card.mjs "$TOOLS_DIR/"
CHROME_BIN="$CHROME_BIN" "$NODE_BIN" "$TOOLS_DIR/build_readme_banner.mjs" "$PWD"
CHROME_BIN="$CHROME_BIN" "$NODE_BIN" "$TOOLS_DIR/build_social_card.mjs" "$PWD"
python3 scripts/build_all.py
```

`build_readme_banner.mjs` writes both README banners: white, and the
transparent dark-mode variant (ripples cut in GitHub's dark canvas colour).
Antialiasing differs slightly between Chrome
versions, so keep the committed white banner (restore it with git) unless the
brand change is intended.

README screenshots come from the committed page, so build first. The script
makes no network requests, pins the page clock to noon UTC on
`data/metadata.yml`'s `last_updated` day (Europe/Stockholm time zone, en-GB
locale) and writes WebP files to `assets/readme/`; reruns on the same data are
byte-identical. Refresh them when the page's look changes, not on every data
update; they are illustrations, so slightly older dates in them are fine.

```sh
cp scripts/build_readme_images.mjs "$TOOLS_DIR/"
CHROME_BIN="$CHROME_BIN" "$NODE_BIN" "$TOOLS_DIR/build_readme_images.mjs" "$PWD"
```

The social card (`assets/branding/social-card.png`, 1200x630) is the Open Graph
and X preview image. Pages serves only `docs/`, so the page points at the file
on the repository's `main` branch; a new card shows in previews only after it
reaches `main`, and platforms cache old previews.

Inspect logo, banner, licensing notices and desktop/mobile results. Do not
regenerate artwork during a conference-data or documentation-only update.

## Publication Checklist

1. Review the diff and preserve unrelated local work. Check official evidence,
   metadata review dates and companion-file completeness. Update dataset
   `last_updated` **before** generation for reviewed data changes; do not change
   it merely because a build or documentation edit happened.
2. Run `scripts/release_check.py` with `PLAYWRIGHT_DIR` set; it covers
   validation, Python and Node tests, the build, published identities and the
   browser checks. Look at the affected views yourself as well.
3. Review generated HTML/feed links, estimated versus confirmed labels,
   gated countdowns, archive/map placement and existing UID stability.
   Source changes without rebuilt committed output are not a published update.
4. Check non-ICS whitespace with the following command. ICS intentionally uses
   CRLF and folded content spaces; separately inspect its line folding, event
   UIDs and timing instead of trimming whitespace mechanically:

   ```sh
   git diff --check -- . ':!*.ics'
   ```

5. Update affected current guides, dated evidence and material verification in
   public status; add an ADR only for a meaningful technical decision. Keep
   detailed session logs in ignored local notes and public README simple.
   Documentation-only work should leave `data/`, `assets/`, `scripts/`, `docs/`
   and the public README byte-identical; new documentation tests are acceptable.
   Follow [documentation policy](documentation_policy.md) and check
   `git ls-files -- private_notes/` is empty; never force-add private notes.
6. When publication is requested, commit source/data/output/docs together and
   push the intended branch. Current Pages deployment is `main/docs`; changing
   that configuration is not part of a routine update.
7. Verify both GitHub Build and Pages, then compare live HTML and representative
   aggregate/topic/edition feeds with the tested files. Run affected live
   browser checks when appropriate. A successful push alone is not proof of a
   deployed page. Record workflow IDs/results and any unresolved limitations;
   material results belong in public status, the detailed diary stays local.

Giscus authentication/posting is deliberately outside smoke tests. Owner setup
and rename safeguards are in [project services](data_maintenance.md#project-services).
The monthly maintenance process is editorial, never authorization to publish
unverified scraped dates or silently mutate the repository on a schedule. The
weekly Review queue workflow only rewrites one issue.
