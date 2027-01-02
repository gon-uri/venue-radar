# Public Introduction And Attribution

Reviewed: 2026-10-29. This records current copy, not rejected alternatives.

## Introduction

Find where to submit next: conference deadlines for machine learning and AI,
neuroscience, healthcare, complex systems, and control.

Selected by the owner on 2026-10-29 (ADR-041). It names the task and what the
site lists, keeping machine learning and AI first. This is the website
subtitle, since ADR-082 in two parts beside the name: "Find where to submit next"
and "Conference deadlines for machine learning and AI, ...". README repeats it
under its heading;
[the Share on X draft](sharing.md) remains independent. These describe the
project's focus rather than exhaustive coverage; the eight families retain
the detailed topic structure.

## Tab Name

Conferences & Map identifies the map/table combination. Its visible label
does not change tab/panel IDs, keyboard navigation, shared filters or map rules.

## Public Attribution

The website footer says Created and maintained by Gonzalo Uribarri, without
the university affiliation sentence. University profile, Scholar, GitHub and
license links remain. README retains the Assistant Professor affiliation as
plain text, without the redundant department hyperlink.

The final README licensing paragraph ends with:

Venue Radar is a personal project by Gonzalo Uribarri, not an official
Stockholm University service.

This clarification describes project identity, not a claim about legal
obligations or university policy. Do not claim institutional endorsement or
involvement without the author's confirmation. Public copy changes require
their own approved scope and affected regression checks.

## README

Approved with ADR-041. README opens with the banner (its transparent dark
variant in GitHub's dark themes; not itself a link) and the "Open Venue Radar"
heading, which links to the site, then, centred: the subtitle above; Calendar feeds (linking to
the Subscribe once section), Request a conference and Build status badges; the
line "170+ conference series · Free · No account · Works on your phone"; and
the linked hero screenshot. Sections follow in this order: Deadlines at a
glance, Coverage (the eight family labels and the map), Subscribe once (the
three aggregate feed URLs), Checked by hand (with three collapsed answers on
estimates, acceptance rates and additions), Help keep it accurate, then the
attribution and licensing paragraphs described above.

Family labels, status wording, feed names and menu steps match the site; change
README with them. State catalog size only as "N+ conference series" (a test
keeps N at or below the series count). Do not quote dated examples, such as a
"Checked" date, or snapshot details in image alt text. README stays
nontechnical; maintainers get one link to the documentation index.

## Calendar Menu And Empty States

Approved with ADR-039 (implementation proposal; adjust wording here first):

- Button: Subscribe to calendar ("Subscribe" on small tablets).
- Intro: Subscribed feeds update automatically when Venue Radar changes. Link:
  Recent deadline changes.
- Rows: Submission deadlines (New-paper and abstract deadlines, including
  required registration steps); All events (Meeting dates and milestones of
  current and upcoming editions; reworded 2026-11-17 for ADR-053); Conference dates (Meeting dates only); One topic (All events for
  a subtopic); One conference series (Every edition, including future ones).
- Actions: Google, Apple, Copy link, Download. Note: Outlook: Add calendar ->
  Subscribe from web, then paste a copied link. Google can take up to a day to
  refresh. Single-edition files are in the Conferences & Map table.
- Cutoffs: "October 30, 2026 · 20:00 UTC", then "Your time: ...".
- Closed rows: "Next: <successor short title> · around <Mon YYYY>", without "around"
  when that date is published (ADR-080; was "~<Mon YYYY> (est.)").
- Empty deadlines view: "No open or upcoming submission options match these
  filters. N matching conferences are closed or have no announced deadline."
  with Show them, Clear filters and Request a conference; otherwise "No
  conferences match these filters." Toolbar link: "Show N closed" / "Hide closed" (ADR-073).
- Filter badge: "N active". No-JS note: "Live submission status, countdowns and
  filters need JavaScript. Every conference, date and milestone is still listed below."

## Page Title, Status Guide And Evidence Line

Approved with ADR-040:

- Title: "Venue Radar: ML, AI & Neuroscience Conference Deadlines". Description:
  "Conference deadlines for machine learning, AI, neuroscience, healthcare,
  complex systems and control, with live countdowns, rankings, acceptance rates
  and auto-updating calendars." The same text feeds the Open Graph and X tags.
- Status guide, below the table: see [Calmer Rows](#calmer-rows-adr-080-2027-01-02).
- Evidence line: "Call for papers" or "Previous call", "Dates source" or
  "Previous dates" (a link to an older year's page says Previous), "Checked
  <Mon D, YYYY>", Hybrid/Online, "Dates estimated", "Copy link", "Report
  outdated info".
- Starring: "Starred only (N)" filter; calendar menu row "Your starred series"
  ("Pick one to subscribe to all its editions").

## Archival Option (ADR-047, approved and shipped 2026-11-05)

- Filter checkbox: "Archival option". Description, always visible in the
  filter panel: "Conferences where at least one track for new papers can be
  published in archival proceedings or a journal (for example ACM DL, IEEE
  Xplore, PMLR, LNCS). Not every track is archival: check that the deadline
  shown belongs to an archival track. (est.) means it is based on the previous
  edition; the new call is not out yet."
- Row and card tags: "Archival option", "Archival option (est.)",
  "Non-archival", "Non-archival (est.)"; no tag when not checked yet. Shown
  under the dates (Conferences & Map); Upcoming Deadlines shows only the
  Non-archival tags, beside the next milestone (ADR-073); the Conference cell holds only the name and star (owner,
  2026-11-05). Estimated tags append the filter text's "(est.) means it is
  based on the previous edition; the new call is not out yet." to the tip.
- Tag tooltip: "At least one track for new papers offers archival
  publication; you may need to choose it when submitting. Check which track
  the deadline shown belongs to."
- With the filter on, the result line adds "N conferences not checked yet are
  hidden".

## Filter Bar (ADR-049, approved 2026-11-14)

- Search placeholder: "Search conferences, topics, cities" (visually hidden
  label "Search").
- Family chips (from `chip` in `data/topic_families.yml`): "ML & Data",
  "NLP & Agents", "Vision", "RL & Control", "Complex Systems", "Healthcare",
  "Neuroscience", "Responsible AI". Each chip's tooltip keeps the full family
  name ("Central conference focus: ...").
- Archival chip: "Archival option"; its tooltip is the approved ADR-047 filter
  description.
- Disclosure: "More filters", with the hint "Size · ICORE · CCF · acceptance
  rate · subtopics" (hidden on phones) and the "N active" badge.

## About This Venue (ADR-050, approved 2026-11-14)

- Archival line in expanded rows: "Archival track: <track> · <venue>" or
  "Non-archival: <track>", plus "(est., from the <year> call)" for estimates.
- Submission rules (ADR-075, approved 2026-12-31), also on series pages:
  "Submission rules (<submission>)", then "Length:", "Review:" (Double-blind,
  Single-blind, Anonymity optional, Open), "Preprints:" and "Under review
  elsewhere:" (Allowed; Allowed, with limits: <limits>; Not allowed). Links:
  "Rules source", then "Source 2".
- Disclosure label: "About this venue" with a right-side chevron that turns
  when open (ADR-057; it was +/−). It holds the sourced scope summary, plus
  "(from the <year> call)" when the profile comes from an earlier edition.
  On phones it shows as soon as the card's More info is open (ADR-059).

## Estimate Provenance (ADR-055, approved 2026-11-18)

- Under an estimated milestone in the expanded schedule: "Last edition:
  <Month D, YYYY>", the date linked to that edition's source page. Estimated
  meeting starts cite the last confirmed meeting. Never on confirmed rows.
- Estimated rows drop a stored label's leading "Estimated" (the row already
  shows "(est.)"), as calendar titles do since ADR-044.

## Time-Range Buttons (ADR-051, approved 2026-11-14)

- Group label: "Due within" (accessible name "Next submission step due within").
- Buttons: "30 days", "90 days", "6 months", "Any" (default).

## Phase 3 Controls (ADR-059, approved 2026-11-21)

- Theme button (icon only, ADR-067): accessible name "Colour theme: light.
  Switch to dark" (or "dark ... light"); tooltip "Colour theme: light"/"dark".
- Rail toggle: "Hide filters" / "Show filters", plus "(N active)" in its name.
- Phone sheet: title "More filters", close button "Close filters", action
  "Show N conferences" ("Show results" until a count is known).
- View switch: group "Deadline layout", label "View", buttons "Table" and
  "Agenda". Agenda headings: "This week", "Next 30 days", "Later".
- Search hint: "/" (keyboard shortcut, also in `aria-keyshortcuts`).

## City Index (ADR-061, approved 2026-11-21)

- Filter box: placeholder "Filter N cities" (label "Filter host cities").
- Region headings: "Europe", "North America", "Asia", "South America",
  "Oceania", "Africa", each followed by its city count.
- Rows: "<City> <Country> <count>"; accessible name "<City, Country>, N
  upcoming conferences".
- Phones: "Show N host cities" / "Hide host cities". Empty filter: "No host
  city matches."

## Focus Views And Field Feeds (ADR-062/064/065, approved 2026-11-25)

Approved by the owner on 2026-11-25.

- Subscribe menu picker: "Deadlines in one field", "Submission deadlines for
  one topic family"; options are the eight family labels. Feed names:
  "Venue Radar: <family label> Submission Deadlines".
- Plan B link (expanded rows, under a future decision): "If rejected: fitting
  venues still open after this decision".
- Plan B banner: see [One Question](#one-question-above-the-list-adr-082-2027-01-02).
- Shortlist button: "Share starred" (tooltip "Copy a link that shows your
  starred series to anyone"; "Copied" for 2 seconds).
- Shortlist banner: "Shared shortlist: N series (<names>)."
- Banner actions: "Star these series", "Show all venues".

## Design Review Fixes (ADR-066, approved 2026-11-25)

- Community buttons keep their text: "Request a conference" (filled),
  "GitHub discussions", "Find Venue Radar useful? Star the repository",
  "Follow @gonzauri on X".
- Small tablets show two topics followed by "+N".
- An open phone card labels the full schedule "Schedule".

## Opening A Row (ADR-068, approved 2026-12-02)

- Chevron accessible name: "Show schedule and sources for <name>" /
  "Hide schedule and sources for <name>"; its column heading is "Details"
  (screen readers only).
- The collapsed Next milestone cell shows the step's short name (ADR-080).
- The opened timeline marks passed stops "Passed"; a phone card's schedule is
  headed "Schedule".

## Search And Deadline Rows (ADR-069, approved 2026-12-22)

- Under each name on Upcoming Deadlines: dates, then place, "Jul 13–17 · Xiamen,
  China" since ADR-080, plus "(est.)" (tooltip "Conference dates estimated") when
  estimated, and "No place yet" when the place is unknown.
- Search with no match: "No conferences match "<search>"." with the button
  "Search for "<closest word>"" when one is close.

## Series Pages (ADR-070, approved 2026-12-23)

- Title: "<ICML 2027> deadlines, dates and location | Venue Radar", or
  "<ASRU> dates and past editions | Venue Radar" with nothing upcoming.
- Description: "<ICML 2027> takes place in <place>, <dates>. Submission
  deadline: <date>. All <ICML> dates, past editions, ranks and calendar feed."
  Estimated editions say "is expected around <dates> in <place> (estimated)";
  past ones "took place in <place>, <dates>" or "was expected around ...".
  Since ADR-078 (2027-01-02):
  - With a required first step: "Abstract deadline: <date>. Full paper: <date>."
    ("Paper registration deadline", "Submission form deadline" or "Extended
    abstract deadline" where that is what authors send). Once that step has
    passed it reads "Abstract deadline: <date> (closed)."
  - Where the abstract is the submission: "Abstract deadline: <date>.",
    "Extended abstract deadline: <date>." or "Paper or abstract deadline: <date>."
  - When only another track is left: "Poster deadline: <date>.", "Late-breaking
    abstract deadline", "Workshop paper deadline", "Industry track paper
    deadline" and so on.
  - "(estimated)" follows each estimated date; for two weeks after it has passed
    the text is "Submission deadline: expected by <our date plus two weeks>.",
    or at the latest the day before the meeting.
  - When this edition's call has closed: "<AAAI 2028> abstract deadline: <date>
    (estimated). Full paper: <date> (estimated)." Nothing left: no deadline
    sentence.
- Estimate note: "Dates marked (est.) are based on earlier editions. The
  organizers have not published them yet."
- Nothing upcoming: "No upcoming <ASRU> edition is listed. It continues as
  <ASLI 2027>."
- Feed: "Follow <ICML>"; "This calendar feed has every <ICML> edition.
  Subscribe once and new dates appear automatically."
- Main page link to a series page: "All dates and past editions" in an opened
  deadline row; "All dates" in the Calendar column of Conferences & Map, with
  the full text and series name for screen readers.
- Also: "Older editions are on each conference's own page."
  (above the past conferences table) and the footer link "Download the data
  (JSON)".

## Passed Estimates (ADR-078, 2027-01-02)

- Time left: "any day"; screen readers: "Any day now, estimated".
- Next deadline: "Expected by <Mon D>" (our estimate plus two weeks, at the
  latest the day before the meeting). Its tip: "Our
  estimated date has passed, but the organizers had not published one when we
  last checked."
- Venue page: "<Step>: any day now". Starred paths: "any day" and "<Submission
  due> any day now, estimated for <Mon D, YYYY>".
- Estimated calendar events: "Estimated day only. Check the organizer's call for
  the real date and time." (was "Estimated day only; no cutoff hour stored. ...").

## The Radar (ADR-083, 2027-01-02)

Listed for the owner in the pull request:

- Rows: the names and numbers of the field chips; in a chosen field its topics, 26 of
  them shortened (`short:` in `data/topic_families.yml`, for example "Probabilistic
  ML", "KR & reasoning", "Comp. neuro"; the tip gives the full name), and "All fields".
- Axis: "Today", "1 week", months or days, "+12 later" (beyond the range), "+3 more"
  (more than 14 starred venues).
- Key: "confirmed", "estimated", "this week", and when there are any "registered only";
  with starred venues "submission", "decision", "meeting", "estimated".
- The chosen day: "Ready Mar 15"; "ICML decides May 3", "AIES decides ~Jul 15" when the
  decision is our estimate. A year stands only where it is not this one.
- Beside the marks of one venue: "Paper Jan 22", "Decision May 3", "Rio de Janeiro Jul
  31" or "Meeting Jul 31". Its tip: "ICML 2027", "Abstract · Thu, Jan 14", "12 days
  left", and the dates that find no room in the drawing.
- Beside the marks of a starred venue: "Jan 14, 22", "May 3", "Jul 31", "~May 4, 6", "any
  day". Its tip: "ICML 2027", "Decision May 3, 2027"; once it is so, "First required step
  closed Jan 14, 2027".
- Starred venues, for screen readers: "ICML 2027: First required step Jan 14, 2027.
  Submission due Jan 22, 2027. Decision May 3, 2027. Conference starts Jul 31, 2027.
  Open its row" (words of ADR-074).
- Screen readers hear the section as "Radar: open calls by field and time. The list
  below holds the same calls." and its rows as "Fields", "Topics of <field>" or "Venues
  and their dates".
- Above the list with "Starred" on: "No upcoming dates: <names>." (words of ADR-074).
- Guide: "Radar" "Today is the edge of the dark field; the further right a mark stands,
  the later the call closes. Press a field to filter the list, or a mark to open its
  row. Small grey marks are venues that your filters or your day leave out."; the marks
  are explained as "In an opened row and on the radar: ...".

## One Question Above The List (ADR-082, 2027-01-02)

Listed for the owner in the pull request:

- Sentence: "I have a [submission | full paper | abstract or poster] ready [now | on
  Mar 1 | on another day…]", "I have an abstract or poster ...", and for a Plan B
  "ready after ICML decides, May 3" ("~Jul 15" when the decision is our estimate). The ranges go on with "due within". Screen
  readers: group "What you want to submit, and when it is ready", menus "Kind of work"
  and "Ready when", field "Day it is ready".
- Under the time left: "10 days to spare", "~25 days to spare", "due that day", "until
  12:59 that day", "may close first", "register first"; for a Plan B "12 days after it"
  and "~25 days after it"; "until Tue 12:59" where a step closes on the reader's clock a
  day after it is printed. Tip of "register first": "The required first step is due Jan
  14, before your paper is ready. Take it in time: the paper itself is due Jan 22."
  Beside the step: "Paper Jan 22".
- Venues that do not answer, once shown: "closes before" (tip "The last deadline for
  full papers is Jan 22, before Mar 15." or "The required first step for full papers
  is ...") and "no full paper" (tip "This venue still takes other submissions, but no
  full papers."); likewise "no submission", "no abstract or poster".
  During the two weeks an estimate stays open after its day, the tips say "was expected
  around Mar 10" instead of "is" or "is due".
- Count: "76 open then"; "32 close before", "Show 72 others", "Show 1 other" or "Show 42
  closed"; tip "Show them: 32 close before that day, 12 take no full papers, 29 are closed
  already" (in a Plan B "close before then"; for one venue "Show it: ...").
- Empty list: "None of the 3 matching conferences takes full papers that are ready on
  Mar 15." or "The one matching conference takes no full papers now."
- Plan B banner: "Plan B for ICML 2027: 18 venues in the same field take full papers
  the day after its decision on May 3. Each row shows the step that is open then.";
  "in any field", "that match your filters", "(estimated)"; after the decision "...
  take full papers now. Its decision was due on May 3." On
  Conferences & Map, and when no venue fits, the sentence about rows is left out.
  Buttons: "Every field" / "Same field only", "Clear Plan B". A shared shortlist keeps
  "Show all venues".
- Guide: "register first" "You chose the day your paper is ready. A required first step
  is due before that day, the paper itself after it."; "may close first" "You chose the
  day your paper is ready. The weeks we expect for this deadline begin before it."
- Starred switch: "Starred 3". Repository link: GitHub's mark, same hidden label.

## Filters That Answer (ADR-081, 2027-01-02)

Listed for the owner in the pull request:

- Beside every option: the number alone; screen readers add "venues".
- Above the list, with a whole field chosen: "7 venues centred on Responsible &
  Trustworthy AI. 63 more take papers in one of its topics. Show them too", then "All
  70 venues that take papers in a topic of Responsible & Trustworthy AI. Only the 7
  centred on it". Several fields: "the chosen fields", "their topics", "on them". One
  or none: "1 more takes papers in one of its topics. Show it too"; "No venue centred
  on Healthcare & Biometrics. 3 take papers in one of its topics. Show them"; "1 venue
  that takes papers in a topic of ... Hide it again" (several: "Hide them again").
- Added to a row's topics: a further topic's name (tip "<Topic>: one of this venue's
  further topics"), "in Europe", the venue's field (tip "<Field>: the field this venue
  is centred on"), or its own words: "mentions “robotics”" (tip "“robotics”: in this
  venue's full name, format, scope or schedule").
- In the opened row: "Topics: Machine learning, Learning theory; also Reinforcement
  learning".
- Empty list: "No conferences match these filters. The nearest is Interspeech 2027, due
  Tue, Feb 9." or ", around May 13." with the button "Show Interspeech 2027"; and "Show 5
  with one of its topics" when the wider field would find some.

## Calmer Rows (ADR-080, 2027-01-02)

Listed for the owner in the pull request:

- Time left: "9 days", "3 d 20 h", "5 h 12 min", "~7 h" (the last day before a
  cutoff whose hour is not published), "~3 weeks", "any day", "Closed". Below it "Tue 12:59 your time"
  on the reader's own clock. Screen readers hear whole sentences, such as "6 days
  left, exact hour unannounced".
- Next milestone: "Mon, Jan 4" with "23:59 AoE" or "no hour given"; "Around May 4 ·
  Apr 13 – May 18"; "was Dec 30". The year appears only when it is not this one. Tip
  of the window: "Not confirmed by the organizers yet; usually our estimate from
  earlier editions. About 8 of 10 official dates fell in such a window. Check the
  organizers' call."
- Step names: short ("Full paper", "Abstract", "Mandatory abstract"), from
  `short_label` or from the label; the full label is the tooltip.
- Notes beside the step: "Main papers closed", tip "Main papers closed Oct 23,
  2026. The rank and the acceptance rate describe main papers.", with "(estimated)"
  after a day that is our estimate, "Papers registered in time are due Jan 11."
  while that is ahead, and "Main papers close <day>, before that decision." in a
  Plan B while that day is ahead; "Registered papers only", tip "The
  required first step closed on Jan 4. Only papers registered by then can still be
  submitted.", and "Open to: papers registered in time" in the opened row.
- Count: "136 open"; its tooltip and the screen-reader text add ", and 1 for
  registered papers only".
- Opened row: "8 days" or "~3 months" between two steps; "Add to calendar" (tip
  "All dates of <name>, as a calendar file"); "Topics: …"; "Size: …" on narrow
  tables. Otherwise the words of ADR-050, ADR-073 and ADR-075.
- Guide, "What do the marks and tags mean?": filled mark "The organizers published
  this date."; ring "Not confirmed by the organizers yet; usually our estimate from
  earlier editions. The row names the day we expect and the weeks it may fall in;
  about 8 of 10 official dates fell in such a window."; amber "Due within seven
  days. In the last two days the time stands in an amber box."; "any day"
  "Our estimated date is less than a week away, or passed in the last two weeks.";
  "Open now" "The submission site is confirmed open."; "Opens Jan 5" "The organizers
  announced when submissions open."; "Main papers closed" "Only other tracks still
  take new work. The rank and the acceptance rate describe main papers.";
  "Registered papers only" "A required first step has closed. Papers registered by
  then can still be submitted."; "Deadline unannounced" "The meeting is known but no
  call is published yet."; "Non-archival" "Accepted work is not published in
  proceedings."; "was Dec 30" "The organizers changed a date they had published.";
  "no hour given" "Official day; the cutoff hour is not announced, so the time left
  counts whole days, and about how many hours on the last day."; "*" "Official sources disagree on the cutoff; the earliest
  stated time is shown, with the note in the opened row."; circle, diamond, square
  "In an opened row: a step of yours, the decision, the meeting. An outline is our
  estimate."
- Small texts: "No place yet", "Europe, no city yet", "Mexico or Central America, no
  city yet"; a single "–" with the tip "No ICORE 2026 main-track rank and no direct
  CCF 2026 rank" (screen readers: "Unranked"). Venue pages: "<Step> (registered
  papers only): 5 d 23 h left" once its required first step has closed.
- README question: "What do "~", "Around" and "no hour given" mean?"

## Deadline Changes (ADR-072)

Approved by the owner on 2026-12-24:

- Link and page title: "Recent deadline changes".
- Introduction: "Submission deadlines that organizers moved or published, newest
  first. Each date is the day we saw the change."
- Feed link: "Follow these changes in a feed reader (RSS)".
- Lines: "January 27, 2027. Moved from January 20, 2027"; "Published, our estimate
  was February 8, 2027"; "Published, same as our estimate"; "Newly published".
- On a deadline: "Moved from January 20, 2027".

## Deadline List Layout (ADR-073)

Approved by the owner on 2026-12-24:

- Row tags: "Open now", "Opens Jan 26", "Deadline unannounced" and
  "Non-archival". "Estimated" went with ADR-080: the date itself says it.
- Opened row: "Deadline: confirmed" or "estimated"; "Submission site: open",
  "opens Jan 26" or "opening not verified".
- Toolbar: "137 open"; "Show 42 closed" / "Hide closed", with the tooltip
  "Conferences whose submission routes have closed, or whose deadline is not
  announced yet".
- Unknown acceptance rate: "–" (read as "Unknown" by screen readers). Phone
  cards shorten the label to "Accept.".
- Phones hide the introduction.
- Guide below the table: see [Calmer Rows](#calmer-rows-adr-080-2027-01-02).

## Starred Venues' Dates (ADR-074)

Approved by the owner on 2026-12-31 for the timeline that became part of the radar
(ADR-083); its title, key and folding are gone:

- Tips and screen-reader text: "Submission due Jan 22, 2027", "Submission
  closed Nov 11, 2026", "First required step Jan 14, 2027", "First required
  step closed Jan 14, 2027", "Decision May 3, 2027", "Conference starts Jul 31,
  2027", plus "(estimated)".
- "No upcoming dates: <names>."

## Small Finishes (ADR-076)

Approved by the owner on 2026-12-31:

- Calendar events: "Deadline: January 14, 2027 23:59 AoE, when this event ends";
  for notifications "Expected by: ...".
- Subscribe pickers: "Choose a field…", "Choose a topic…", "Choose a series…".
- Conferences & Map, while the map code arrives (ADR-079): "Loading the map…".
- Conferences & Map: "125 confirmed on the map" (was "125 confirmed editions in
  94 cities").
- Phone filter sheet: "Clear filters" (existing words, second place).
