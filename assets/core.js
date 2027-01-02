// Venue Radar page wiring: filters, tables, countdowns and menus. Uses the
// pure helpers in logic.js and the map/menu helpers in site.js. Top-level
// names stay global because the browser regression suites call them.

const search = document.querySelector("#search");
const filters = [...document.querySelectorAll("[data-filter-group]")];
const rows = [...document.querySelectorAll("[data-filter-row]")];
// Rows without a submission option stay hidden until "Show N closed" (ADR-073).
let openOnly = true;
const resultCount = document.querySelector("#result-count");
const showHidden = document.querySelector("#show-hidden");
const filterCount = document.querySelector("#filter-count");
const clearFilters = document.querySelector("#clear-filters");
const tabButtons = [...document.querySelectorAll("[data-tab-target]")];
const tabPanels = [...document.querySelectorAll("[data-tab-panel]")];
const deadlinesBody = document.querySelector("#deadlines-body");
const deadlineGroups = [...document.querySelectorAll("[data-deadline-group]")];
const conferenceRows = [...document.querySelectorAll("[data-conference-row]")];
const upcomingConferenceBody = document.querySelector("#upcoming-conferences-body");
const pastConferenceBody = document.querySelector("#past-conferences-body");
const pastSection = document.querySelector("#past-conferences-section");
const deadlinesEmpty = document.querySelector("#deadlines-empty");
const conferencesEmpty = document.querySelector("#conferences-empty");
const venueConfig = JSON.parse(document.querySelector("#venue-config").textContent);
const submissionTypes = new Set(venueConfig.submissionTypes);
const planBTypes = new Set(venueConfig.planBTypes || []);
const decisionTypes = new Set(venueConfig.decisionTypes || []);
const metadataGroups = ["size", "icore", "ccf", "acceptance", "archival"];
const eligibleKinds = ["open", "scheduled", "opportunity", "estimated"];
// Listed, but never counted as open nor offered as a Plan B (ADR-080).
const listedKinds = [...eligibleKinds, "registered"];
const deadlineData = new Map(rows.map((row) => [
  row,
  JSON.parse(row.dataset.deadlines || "[]").map((deadline) => ({
    ...deadline,
    time: Date.parse(deadline.at),
  })),
]));
const stateByRow = new Map();
const starredOnly = document.querySelector("#starred-only");
const starKey = "venue-radar:starred";

function loadStarred() {
  try {
    return new Set(JSON.parse(localStorage.getItem(starKey) || "[]"));
  } catch (error) {
    return new Set();
  }
}
let starred = loadStarred();

function saveStarred() {
  try { localStorage.setItem(starKey, JSON.stringify([...starred].sort())); } catch (error) { /* storage blocked */ }
}

function renderStars() {
  document.querySelectorAll("[data-star]").forEach((button) => {
    const on = starred.has(button.dataset.star);
    button.hidden = false;
    button.setAttribute("aria-pressed", String(on));
  });
  const toggle = starredOnly.closest("label");
  toggle.hidden = !starred.size && !starredOnly.checked;
  toggle.querySelector("[data-starred-count]").textContent = `(${starred.size})`;
  const share = document.querySelector("#share-starred");
  if (share) share.hidden = !starred.size;
  const feeds = document.querySelector("[data-starred-feeds]");
  const list = feeds?.querySelector("[data-starred-list]");
  if (list) {
    const names = new Map([...document.querySelectorAll("[data-star]")].map((b) => [b.dataset.star, b.dataset.starName]));
    list.replaceChildren(...[...starred].filter((slug) => names.has(slug)).sort().map((slug) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "feed-link";
      button.textContent = names.get(slug);
      button.addEventListener("click", () => {
        const select = document.querySelector("#feed-series");
        select.value = `series/${slug}.ics`;
        select.dispatchEvent(new Event("change"));
        select.focus();
      });
      return button;
    }));
    feeds.hidden = !list.children.length;
  }
}
const baseMatchByRow = new Map();

const splitSet = (value) => new Set((value || "").split(" ").filter(Boolean));
// Conferences-tab rows carry no search text of their own: it is the leading
// data-search-base characters of the same edition's Upcoming Deadlines row.
const deadlineRowByEdition = new Map(deadlineGroups.map((row) => [row.dataset.edition, row]));
function searchTextOf(row) {
  if (row.dataset.search !== undefined) return row.dataset.search;
  const twin = deadlineRowByEdition.get(row.dataset.edition);
  return twin ? twin.dataset.search.slice(0, Number(twin.dataset.searchBase)) : "";
}
const rowCache = new Map(rows.map((row) => [row, {
  haystack: searchable(searchTextOf(row)),
  topics: splitSet(row.dataset.topics),
  families: splitSet(row.dataset.families),
  groups: Object.fromEntries(metadataGroups.map((group) => [group, splitSet(row.dataset[group])])),
}]));

function selectedValues(group) {
  return filters
    .filter((input) => input.dataset.filterGroup === group && input.checked)
    .map((input) => input.value);
}

// Computed once per pass instead of once per row.
// Time-range buttons (ADR-051). 0 means Any; only deadline rows are limited.
const withinButtons = [...document.querySelectorAll("[data-within]")];
let withinDays = 0;
function setWithin(days) {
  withinDays = WITHIN_DAYS.includes(days) ? days : 0;
  withinButtons.forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.within) === withinDays)));
}

function filterContext() {
  return {
    within: withinDays,
    now: Date.now(),
    terms: parseSearch(search.value),
    groups: metadataGroups.map((group) => [group, new Set(selectedValues(group))])
      .filter(([, values]) => values.size),
    topics: topicFilterContext(),
    starredOnly: starredOnly.checked,
  };
}

function rowMatchesFilters(row, context = filterContext()) {
  const cache = rowCache.get(row);
  return matchesSearch(cache.haystack, context.terms)
    && context.groups.every(([group, values]) => [...cache.groups[group]].some((value) => values.has(value)))
    && venueTopicMatch(row, context.topics, cache)
    && (!context.starredOnly || starred.has(row.dataset.seriesSlug))
    && focusMatches(row)
    && passesWithin(row, context);
}

// A range keeps deadline rows whose next submission action falls inside it;
// closed or unannounced rows have none, so a range hides them too.
function passesWithin(row, context) {
  if (!context.within || !row.hasAttribute("data-deadline-group")) return true;
  const state = stateByRow.get(row);
  return listedKinds.includes(state?.kind) && withinWindow(latestTime(state.milestone), context.now, context.within);
}

function passesOpenOnly(row) {
  return !row.hasAttribute("data-deadline-group") || !openOnly
    || listedKinds.includes(stateByRow.get(row)?.kind);
}

// Shows the viewer's own time under each confirmed exact cutoff, unless the
// viewer is already in the deadline's own UTC offset.
function renderLocalTimes() {
  document.querySelectorAll("[data-local-time]").forEach((node) => {
    const row = node.closest("[data-deadline-row]");
    const at = Date.parse(row.querySelector("time").dateTime);
    const clock = row.querySelector(".deadline-clock");
    const sameZone = Number(clock.dataset.offset) === -new Date(at).getTimezoneOffset();
    node.textContent = sameZone ? "" : `Your time: ${ownTime(at)}`;
    node.hidden = sameZone;
  });
}

// With a Plan B active, a row shows the first step still open after that
// decision; "Open now" and the time left keep counting from today. Once the
// decision is out, what counts is what is open today.
function submissionState(row, now, plan = focus?.kind === "after" ? focus : null) {
  const details = deadlineData.get(row) || [];
  return computeSubmissionState(plan && now < plan.from ? routesAfter(details, plan.from, planBTypes) : details, row.dataset.conferenceStart,
    row.dataset.conferenceEnd, row.dataset.confidence, now, plan ? planBTypes : submissionTypes);
}

function setText(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// A short explanation in the page's own bubble, reachable with the keyboard.
function setTip(node, text) {
  if (!text) {
    delete node.dataset.tip;
    node.removeAttribute("tabindex");
  } else if (node.dataset.tip !== text) {
    node.dataset.tip = text;
    node.tabIndex = 0;
  }
}

function updateStatus(row, state, now) {
  const tag = row.querySelector("[data-submission-status]");
  if (!tag) return;
  const text = submissionTag(state, now);
  setText(tag, text);
  if (tag.dataset.kind !== state.kind) tag.dataset.kind = state.kind;
  tag.hidden = !text;
  setTip(tag, text && state.description);
  // The archival tag describes the submission, so a closed row keeps it for the opened facts.
  const archival = row.querySelector(".next-line .archival-tag");
  if (archival) archival.hidden = !state.action;
  const facts = row.querySelector("[data-submission-facts]");
  const items = submissionFacts(state, now);
  const key = items.flat().join("|");
  facts.hidden = !items.length;
  if (facts.dataset.key === key) return;
  facts.dataset.key = key;
  facts.replaceChildren(...items.map(([name, value]) => {
    const item = document.createElement("span");
    const label = document.createElement("b");
    label.textContent = `${name}:`;
    item.append(label, ` ${value}`);
    return item;
  }));
}

// ADR-080: an opened row keeps its height; the panel names every topic, also those that
// only the filters and the search know (ADR-081).
function nameTopics(row) {
  const line = row.querySelector("[data-topics-fact]");
  if (line.childElementCount) return;
  const item = document.createElement("span");
  const label = document.createElement("b");
  label.textContent = "Topics:";
  const own = ownTopics(row);
  const further = [...rowCache.get(row).topics].filter((topic) => !own.some((tag) => tag.dataset.topic === topic)).map((topic) => topicNames.get(topic));
  item.append(label, ` ${own.map((tag) => topicNames.get(tag.dataset.topic)).join(", ")}${further.length ? `; also ${further.join(", ")}` : ""}`);
  line.append(item);
}

// Moves only rows that are out of place, so a focused control is never
// detached by a re-render (filters, toggles or the minute refresh).
function placeRows(body, orderedRows) {
  const active = document.activeElement;
  let cursor = body.firstElementChild;
  orderedRows.forEach((row) => {
    if (row === cursor) {
      cursor = cursor.nextElementSibling;
      return;
    }
    body.insertBefore(row, cursor);
  });
  if (active && active !== document.activeElement && active.isConnected) {
    active.focus({ preventScroll: true });
  }
}

function part(className, text, title) {
  const node = document.createElement("span");
  node.className = className;
  node.textContent = text;
  if (title) node.title = title;
  return node;
}

const WINDOW_TIP = "Not confirmed by the organizers yet; usually our estimate from earlier editions. About 8 of 10 official dates fell in such a window. Check the organizers' call.";

// ADR-080: the time left is a number with its unit; the mark before it is
// filled for a published date and a ring for our own estimate.
function renderTimeLeft(row, state, now) {
  const step = state.action;
  const node = row.querySelector("[data-time-left]");
  const [amount, unit] = step ? countdownParts(step, now) : [state.kind === "closed" ? "Closed" : "\u2013", ""];
  const key = `${amount}|${unit}`;
  if (node.dataset.key !== key) {
    node.dataset.key = key;
    const number = document.createElement("b");
    number.textContent = amount;
    node.replaceChildren(number);
    // "22 h 29 min" may break after the hours, where the column is narrow.
    unit.split(/ (?=\d)/).filter(Boolean).forEach((text, index) => {
      const small = document.createElement("small");
      small.textContent = ` ${text}`;
      node.append(...(index ? [document.createElement("wbr")] : []), small);
    });
  }
  // Near is large, far is small: a big 3 never stands above a big 98.
  const days = step ? (step.time - now) / DAY_MS : 0;
  node.dataset.range = !step ? "none" : days < 30 ? "near" : days < 90 ? "mid" : "far";
  node.dataset.urgency = step ? urgencyLevel(step.time, now, step.estimated) : "calm";
  if (!step) delete node.dataset.mark;
  else node.dataset.mark = step.estimated ? "estimate" : state.kind === "registered" ? "registered" : "sure";
  setText(row.querySelector("[data-time-left-sr]"), step ? describeRemaining(step, now)
    : state.kind === "closed" ? "Closed to new submissions" : "No submission deadline announced");
}

// Under the number, the same moment on the reader's own clock, in the last
// month before a published hour. Phones show it under the official date.
const OWN_CLOCK_DAYS = 31;
function renderOwnClock(row, step, detail, now) {
  const near = step && !step.estimated && !step.approximate_time && step.time - now < OWN_CLOCK_DAYS * DAY_MS;
  // renderLocalTimes leaves it hidden for readers in the deadline's own time zone.
  const local = near ? detail.querySelector("[data-local-time]:not([hidden])") : null;
  const own = row.querySelector("[data-own-clock]");
  const line = row.querySelector("[data-next-local]");
  own.hidden = line.hidden = !local;
  if (!local) return;
  setText(own, `${ownHourFormatter.format(step.time).replace(" ", "\u00a0")} your\u00a0time`);  // breaks in the middle only
  setText(line, local.textContent);
}

// ADR-068, ADR-080: a closed row names one milestone: the official day and
// hour, or the day we expect and the weeks it may fall in; then the step.
function renderSummary(row, state, detail, now) {
  const step = state.milestone;
  const when = row.querySelector("[data-next-when]");
  const label = detail.querySelector(".deadline-milestone");
  const clock = detail.querySelector(".deadline-clock")?.textContent || "";
  const mark = detail.querySelector(".cutoff-note-mark");
  const moved = detail.querySelector("[data-moved]")?.dataset.moved;
  const words = whenText(step, now);
  const weeks = state.action?.estimated && !step.overdue ? estimateWindow(step, now) : "";
  const unhoured = Boolean(state.action?.approximate_time) && !step.estimated;
  const key = [step.type, words, weeks, clock, unhoured, moved].join("|");
  if (when.dataset.key === key) return;
  when.dataset.key = key;
  const day = part("day", words);
  setTip(day, step.overdue ? state.description : "");
  when.replaceChildren(day);
  if (weeks) when.append(" ", part("window", weeks, WINDOW_TIP));  // the guide says it too, so no Tab stop per row
  if (clock) when.append(" ", part("deadline-clock", clock));
  if (unhoured) when.append(" ", part("no-hour", "no hour given", detail.querySelector("time").title));
  if (mark) when.append(mark.cloneNode(true));
  const what = row.querySelector("[data-next-what]");
  what.textContent = label.dataset.short || label.textContent;
  what.title = label.dataset.short ? label.textContent : "";
  const was = row.querySelector("[data-next-moved]");  // ADR-072
  was.hidden = !moved;
  if (moved) {
    was.textContent = `was ${shortDay.format(Date.parse(moved))}`;
    was.title = detail.querySelector("[data-moved]").textContent;
  }
}

// Which papers the step is for, where it is not open to every new one. Ranks
// and rates are about main papers, so the row says when only other tracks are left.
function renderPapersNote(row, state, now) {
  const note = row.querySelector("[data-papers-note]");
  const registered = state.kind === "registered";
  setText(note, registered ? "Registered papers only" : "Main papers closed");
  const plan = focus?.kind === "after" ? focus : null;
  const details = deadlineData.get(row);
  const closed = eligibleKinds.includes(state.kind)
    ? mainPapersClosedBy(details, (step) => stepIsOver(step, now) || Boolean(plan && now < plan.from && step.time <= plan.from)) : null;
  note.hidden = !registered && (!closed || isAnyDay(state.action, now));
  // One tag per row: what is left matters more than whether the site is open (the opened row says both).
  if (!note.hidden) row.querySelector("[data-submission-status]").hidden = true;
  if (registered) setTip(note, state.description);
  if (!closed) return;
  const due = plan ? null : registeredRoutes(details, now, RANKED_TYPES)[0];
  const ahead = !stepIsOver(closed, now);
  setTip(note, `Main papers close${ahead ? "" : "d"} ${dayWords(officialDay(closed), now)}${closed.estimated ? " (estimated)" : ""}${ahead ? ", before that decision" : ""}.${
    due ? ` Papers registered in time are due ${dayWords(officialDay(due), now)}.` : ""} The rank and the acceptance rate describe main papers.`);
}

// An edition without an open route points to the next tracked edition's call.
const callMonth = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });
function renderSuccessor(group, state) {
  const link = group.querySelector("[data-successor-link]");
  if (!link) return;
  const next = stateByRow.get(document.getElementById(`deadline-${link.dataset.successor}`))?.action;
  link.hidden = !next || !["closed", "unknown", "registered"].includes(state.kind);
  if (link.hidden) return;
  link.dataset.baseText = link.dataset.baseText || link.textContent;
  setText(link, `${link.dataset.baseText} · ${next.estimated ? "around " : ""}${callMonth.format(officialDay(next))}`);
}

function renderDeadlineGroups(now) {
  const blocks = [];
  deadlineGroups.forEach((group) => {
    const groupId = group.dataset.deadlineGroup;
    const state = stateByRow.get(group);
    const details = [...group.querySelectorAll("[data-deadline-row]")];
    const groupMatches = group.dataset.filterMatch === "true";
    const summaryDetail = details.find((detail) =>
      detail.dataset.deadlineType === state.milestone?.type &&
      Date.parse(detail.querySelector("time").dateTime) === state.milestone.time
    ) || details[0];
    const expanded = group.dataset.expanded === "true";
    const steps = deadlineData.get(group) || [];
    group.hidden = !groupMatches || !state.milestone || state.kind === "past";
    group.classList.toggle("is-expanded", expanded);
    details.forEach((detail) => {
      const passed = isPassed({ time: Date.parse(detail.querySelector("time").dateTime), grace: Number(detail.dataset.grace),
        type: detail.dataset.deadlineType }, steps, now);
      detail.classList.toggle("is-past", passed);
      // Amber here too: every step of yours due within seven days (ADR-080).
      const own = passed ? null : steps.find((step) => step.type === detail.dataset.deadlineType && (submissionTypes.has(step.type) || step.gate_for));
      detail.toggleAttribute("data-urgency", Boolean(own) && urgencyLevel(own.time, now, own.estimated) !== "calm");
      // ADR-068: the timeline marks the milestone the row is counting toward.
      detail.classList.toggle("is-next", detail === summaryDetail && !passed && Boolean(state.milestone));
      detail.toggleAttribute("data-summary", detail === summaryDetail);
      const marker = detail.querySelector("[data-deadline-passed]");
      if (marker.textContent !== (passed ? "Passed" : "")) marker.textContent = passed ? "Passed" : "";
    });
    renderTimeLeft(group, state, now);
    if (state.milestone) {
      renderSummary(group, state, summaryDetail, now);
      renderOwnClock(group, state.action, summaryDetail, now);
      renderPapersNote(group, state, now);
      renderSuccessor(group, state);
    }
    if (!group.hidden) {
      blocks.push({
        sortTime: latestTime(state.milestone),
        id: groupId,
        row: group,
      });
    }
  });

  placeRows(deadlinesBody, blocks
    .sort((left, right) => {
      const timeSort = left.sortTime - right.sortTime;
      return timeSort || left.id.localeCompare(right.id);
    })
    .map((block) => block.row));
  deadlinesBody.dataset.live = "";
  window.renderAgenda?.(now);  // ADR-059: agenda headings follow the sorted rows
}

function actionButton(text, handler) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "link-button";
  button.textContent = text;
  button.addEventListener("click", handler);
  return button;
}

function setOpenOnly(value) {
  openOnly = value;
  applyFilters();
  showHidden.focus();
}

// Words of the series names, preferred when correcting a misspelt search.
function seriesWords() {
  return [...new Set([...document.querySelectorAll("[data-star]")]
    .flatMap((button) => normalizeSearch(button.dataset.starName).split(" ")))];
}

// Explains an empty view instead of showing a bare table header.
function renderEmptyState(container, show, hiddenCount) {
  container.hidden = !show;
  // The table that follows would only show its header row.
  container.nextElementSibling.hidden = show;
  if (!show) {
    delete container.dataset.key;
    return;
  }
  const query = search.value.trim();
  const near = container === deadlinesEmpty ? nearestMatch() : null;
  const further = furtherVenues();
  const its = fieldInputs.filter((input) => input.checked).length > 1 ? "their" : "its";
  const key = `${hiddenCount}|${query}|${further}|${its}|${near?.text}`;
  if (container.dataset.key === key) return;
  container.dataset.key = key;
  const message = document.createElement("p");
  // A search nothing matches names the query and offers the closest known word (ADR-069).
  const tableRows = container === deadlinesEmpty ? deadlineGroups : conferenceRows;
  const haystacks = query && !hiddenCount ? tableRows.map((row) => rowCache.get(row).haystack) : [];
  const terms = parseSearch(query);
  const unknown = haystacks.length > 0 && !haystacks.some((text) => matchesSearch(text, terms));
  const suggestion = unknown ? suggestSearch(query, haystacks, seriesWords()) : null;
  message.textContent = hiddenCount
    ? `No open or upcoming submission options match these filters. ${hiddenCount} matching conference${hiddenCount === 1 ? " is" : "s are"} closed or ${hiddenCount === 1 ? "has" : "have"} no announced deadline.`
    : unknown ? `No conferences match "${query}".` : "No conferences match these filters.";
  const actions = document.createElement("p");
  actions.className = "empty-state-actions";
  if (suggestion) {
    actions.append(actionButton(`Search for "${suggestion}"`, () => {
      search.value = suggestion;
      applyFilters();
      search.focus();
    }));
  }
  if (near) {
    message.append(` ${near.text}`);
    actions.append(actionButton(`Show ${near.name}`, () => {
      setWithin(0);
      applyFilters();
      near.row.querySelector("td a").focus();
    }));
  }
  if (further) actions.append(actionButton(`Show ${further} with one of ${its} topics`, () => setWideField(true)));
  if (hiddenCount) actions.append(actionButton(hiddenCount === 1 ? "Show it" : "Show them", () => setOpenOnly(false)));
  actions.append(actionButton("Clear filters", clearAndSearch));
  const request = document.createElement("a");
  request.href = "https://github.com/gon-uri/venue-radar/issues/new?template=conference-request.yml";
  request.textContent = "Request a conference";
  actions.append(request);
  container.replaceChildren(message, actions);
}

// With the archival filter on (ADR-047), count rows it hides only because their
// series has no researched value yet; those are "not checked", never "No".
function uncheckedArchivalCount(onDeadlines) {
  if (!selectedValues("archival").length) return 0;
  const context = filterContext();
  context.groups = context.groups.filter(([group]) => group !== "archival");
  return (onDeadlines ? deadlineGroups : conferenceRows).filter((row) => {
    if (row.dataset.archival || !rowMatchesFilters(row, context)) return false;
    if (!onDeadlines) return true;
    const state = stateByRow.get(row);
    return state?.milestone && state.kind !== "past" && passesOpenOnly(row);
  }).length;
}

function updateResultCount() {
  const active = document.querySelector('[role="tab"][aria-selected="true"]').dataset.tabTarget;
  const onDeadlines = active === "deadlines";
  const visible = (onDeadlines ? deadlineGroups : conferenceRows)
    .filter((row) => !row.hidden).length;
  const total = onDeadlines
    ? deadlineGroups.filter((row) => stateByRow.get(row)?.milestone).length
    : conferenceRows.length;
  const unchecked = uncheckedArchivalCount(onDeadlines);
  // Venues that only take papers registered in time are listed, not open
  // (ADR-080). The line has no room for a second number, so its tooltip and the
  // screen-reader text hold it.
  const registered = onDeadlines && openOnly
    ? deadlineGroups.filter((row) => !row.hidden && stateByRow.get(row).kind === "registered").length : 0;
  const text = (onDeadlines && openOnly ? `${visible - registered} open` : `${visible} of ${total}${onDeadlines ? "" : " conferences"}`)
    + (unchecked ? ` · ${unchecked} conference${unchecked === 1 ? "" : "s"} not checked yet ${unchecked === 1 ? "is" : "are"} hidden` : "");
  const more = registered ? `, and ${registered} for registered papers only` : "";
  if (resultCount.textContent !== text + more) {
    resultCount.replaceChildren(text, ...(more ? [part("visually-hidden", more)] : []));
    resultCount.title = more ? text + more : "";
  }
  resultCount.dataset.listed = visible;  // for the button of the phone filter sheet
  document.querySelector("#map-count").hidden = onDeadlines;
  const hiddenByOpenOnly = onDeadlines && openOnly ? deadlineGroups.filter((row) => {
    const state = stateByRow.get(row);
    return baseMatchByRow.get(row) && state?.milestone && state.kind !== "past" && !passesOpenOnly(row);
  }).length : 0;
  showHidden.hidden = !onDeadlines || (openOnly ? hiddenByOpenOnly === 0 : withinDays > 0);
  const hiddenText = openOnly ? `Show ${hiddenByOpenOnly} closed` : "Hide closed";
  if (showHidden.textContent !== hiddenText) showHidden.textContent = hiddenText;
  renderEmptyState(deadlinesEmpty, onDeadlines && visible === 0, hiddenByOpenOnly);
  renderEmptyState(conferencesEmpty, !onDeadlines && visible === 0, 0);
}

// Badge on the collapsed "More filters" panel: restrictions hidden inside it.
// Search, whole families and the archival option are visible in the bar (ADR-049).
function updateFilterCount() {
  let count = filters.filter((input) => input.checked && !["topics", "archival"].includes(input.dataset.filterGroup)).length;
  topicFields.forEach(([parent, children]) => {
    if (!parent.checked) count += children.filter((child) => child.checked).length;
  });
  // "All selected families" only restricts anything once two or more are chosen.
  const selectedFamilies = topicFields.filter(([parent]) => parent.checked || parent.indeterminate).length;
  if (document.querySelector("#topic-match").value === "all" && selectedFamilies >= 2) count += 1;
  filterCount.hidden = count === 0;
  const text = `${count} active`;
  if (filterCount.textContent !== text) filterCount.textContent = text;
}

// Chips mirror the family toggles and the archival box; a family with only
// some subtopics selected shows as partly pressed.
const familyChips = [...document.querySelectorAll("[data-chip-family]")];
const archivalChip = document.querySelector("[data-chip-archival]");
const archivalInput = document.querySelector('[data-filter-group="archival"]');
function syncChips() {
  familyChips.forEach((chip) => {
    const toggle = document.querySelector(`[data-family-toggle="${chip.dataset.chipFamily}"]`);
    const state = toggle.checked ? "true" : toggle.indeterminate ? "mixed" : "false";
    if (chip.getAttribute("aria-pressed") !== state) chip.setAttribute("aria-pressed", state);
  });
  const archival = String(archivalInput.checked);
  if (archivalChip.getAttribute("aria-pressed") !== archival) archivalChip.setAttribute("aria-pressed", archival);
}
function pressChip(input) {
  input.checked = !input.checked;
  input.indeterminate = false;
  input.dispatchEvent(new Event("change", {bubbles: true}));
}
familyChips.forEach((chip) => chip.addEventListener("click", () =>
  pressChip(document.querySelector(`[data-family-toggle="${chip.dataset.chipFamily}"]`))));
archivalChip.addEventListener("click", () => pressChip(archivalInput));

function applyFilters() {
  syncTopicParents();
  keepWideField();
  const now = Date.now();
  const context = filterContext();
  rows.forEach((row) => {
    const state = submissionState(row, now);
    stateByRow.set(row, state);
    updateStatus(row, state, now);
    const base = rowMatchesFilters(row, context);
    baseMatchByRow.set(row, base);
    row.dataset.filterMatch = String(base && passesOpenOnly(row));
  });
  renderDeadlineGroups(now);
  conferenceRows.forEach((row) => {
    const past = ["past", "ongoing"].includes(stateByRow.get(row).kind);
    const target = past ? pastConferenceBody : upcomingConferenceBody;
    if (row.parentElement !== target) target.appendChild(row);
    row.hidden = row.dataset.filterMatch !== "true";
  });
  placeRows(pastConferenceBody, [...pastConferenceBody.children]
    .sort((a, b) => b.dataset.conferenceStart.localeCompare(a.dataset.conferenceStart)));
  pastSection.hidden = ![...pastConferenceBody.children].some((row) => !row.hidden);
  explainRows(context);
  updateResultCount();
  renderAnswers(context);
  updateFilterCount();
  window.updateRailCount?.();
  updateClearButtons();
  syncChips();
  updateConferenceMap();
  renderFocus();
  renderPlanBButtons(now);
  renderTimeline(now);
  writeUrlState();
}

function activateTab(tabId) {
  tabButtons.forEach((button) => {
    const selected = button.dataset.tabTarget === tabId;
    button.setAttribute("aria-selected", String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  tabPanels.forEach((panel) => {
    panel.hidden = panel.dataset.tabPanel !== tabId;
  });
  updateResultCount();
  const context = filterContext();
  explainRows(context);
  renderAnswers(context);
  document.querySelector(".view-switch").hidden = tabId !== "deadlines";
  document.querySelector(".horizon").hidden = tabId !== "deadlines";
  updateConferenceMap();
  if (typeof writeUrlState === "function") writeUrlState();
}

tabButtons.forEach((button, index) => {
  button.addEventListener("click", () => activateTab(button.dataset.tabTarget));
  button.addEventListener("keydown", (event) => {
    const targets = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabButtons.length - 1 };
    if (!(event.key in targets)) {
      return;
    }
    event.preventDefault();
    const nextIndex = (targets[event.key] + tabButtons.length) % tabButtons.length;
    tabButtons[nextIndex].focus();
    activateTab(tabButtons[nextIndex].dataset.tabTarget);
  });
});

deadlineGroups.forEach((group) => {
  const button = group.querySelector(".deadline-toggle");
  if (!button) {
    return;
  }
  button.addEventListener("click", () => {
    if (button.disabled || button.hidden) {
      return;
    }
    const expanded = group.dataset.expanded === "true";
    group.dataset.expanded = String(!expanded);
    button.setAttribute("aria-expanded", String(!expanded));
    button.setAttribute(
      "aria-label",
      `${!expanded ? "Hide" : "Show"} schedule and sources for ${group.querySelector("a").textContent.trim()}`,
    );
    if (!expanded) nameTopics(group);
    renderDeadlineGroups(Date.now());
    if (!expanded) {
      revealNextStop(group);
      markOpened(group);
    }
  });
});

// ADR-068: a long timeline scrolls sideways; it opens on the next milestone
// and fades at an edge that has more stops behind it.
function markTimelineEdges(grid) {
  const more = grid.scrollWidth - grid.clientWidth;
  grid.dataset.fadeEnd = String(more > 2 && grid.scrollLeft < more - 2);
  grid.dataset.fadeStart = String(more > 2 && grid.scrollLeft > 2);
}

function revealNextStop(group) {
  const grid = group.querySelector(".row-detail .deadline-grid");
  if (!grid) return;
  const next = grid.querySelector(".is-next");
  if (next && grid.scrollWidth > grid.clientWidth) {
    // Keep the stop before it in view as context.
    const anchor = next.previousElementSibling || next;
    grid.scrollLeft = Math.max(0, anchor.offsetLeft - grid.firstElementChild.offsetLeft);
  }
  markTimelineEdges(grid);
}

document.querySelectorAll(".row-detail .deadline-grid").forEach((grid) => {
  grid.addEventListener("scroll", () => markTimelineEdges(grid), { passive: true });
});
addEventListener("resize", () => {
  document.querySelectorAll(".deadline-group-row.is-expanded .row-detail .deadline-grid").forEach(markTimelineEdges);
});

// ADR-068: a click anywhere on a row's summary opens or closes it (the
// chevron stays the keyboard control). Links, buttons, tips, the opened
// panel and text selections keep their own behaviour.
document.querySelectorAll("[data-filter-row]").forEach((row) => {
  row.addEventListener("click", (event) => {
    const own = event.target.closest("a, button, input, select, textarea, label, summary, [data-tip], [tabindex], .row-detail");
    if (own && row.contains(own)) return;
    if (String(window.getSelection?.() || "").trim()) return;
    const card = row.querySelector(".mobile-info-toggle");
    if (card && card.offsetParent !== null) card.click();
    else row.querySelector(".deadline-toggle")?.click();
  });
});

document.querySelectorAll("[data-successor-link]").forEach((link) => {
  link.addEventListener("click", (event) => {
    const target = document.getElementById(`deadline-${link.dataset.successor}`);
    if (!target) return;
    event.preventDefault();
    if (target.hidden) {
      search.value = target.querySelector('td[data-label="Conference"] a').textContent.trim();
      applyFilters();
      if (target.hidden) {
        clearAndSearch();
      }
    }
    showEdition(target);
  });
});

// ---- Focus views: a shared shortlist (?list=, ADR-065) or a Plan B after a
// rejection (?after=, ADR-064). At most one is active; a banner names it.
const focusBanner = document.querySelector("#focus-banner");
const shareStarred = document.querySelector("#share-starred");
const seriesNames = new Map([...document.querySelectorAll("[data-star]")].map((b) => [b.dataset.star, b.dataset.starName]));
let focus = null;

function shortlistFocus(slugs) {
  const series = new Set(slugs.filter((slug) => seriesNames.has(slug)));
  return series.size ? { kind: "list", series } : null;
}

// Plan B: other series sharing a central family whose paper route (PLAN_B_TYPES)
// is still open after the decision, counting only what closes later than it.
// Decisions are often day-only; a route must stay open a full day after it.
const PLAN_B_MARGIN_MS = 24 * 60 * 60 * 1000;
function planBFocus(edition, now = Date.now()) {
  const source = deadlineRowByEdition.get(edition);
  const decision = source && nextDecision(deadlineData.get(source) || [], now, decisionTypes);
  if (!decision || !Number.isFinite(decision.time)) return null;
  const families = rowCache.get(source).families;
  const plan = { kind: "after", edition, decision, from: decision.time + PLAN_B_MARGIN_MS,
    title: source.querySelector("td a")?.textContent || edition };
  plan.editions = new Set(deadlineGroups.filter((row) =>
    row.dataset.seriesSlug !== source.dataset.seriesSlug
    && [...rowCache.get(row).families].some((family) => families.has(family))
    && eligibleKinds.includes(submissionState(row, now, plan).kind)).map((row) => row.dataset.edition));
  return plan;
}

function focusMatches(row) {
  if (!focus) return true;
  if (focus.kind === "list") return focus.series.has(row.dataset.seriesSlug);
  return focus.editions.has(row.dataset.edition);
}

function renderFocus() {
  focusBanner.hidden = !focus;
  if (!focus) return;
  const text = focusBanner.querySelector("[data-focus-text]");
  const star = focusBanner.querySelector("[data-focus-star]");
  if (focus.kind === "list") {
    const names = [...focus.series].map((slug) => seriesNames.get(slug)).sort((a, b) => a.localeCompare(b));
    text.textContent = `Shared shortlist: ${names.length} series (${names.join(", ")}).`;
    star.hidden = [...focus.series].every((slug) => starred.has(slug));
  } else {
    const when = fullDay.format(officialDay(focus.decision));
    text.textContent = `Plan B for ${focus.title}: venues in the same field still taking papers at least a day after its decision on ${when}${focus.decision.estimated ? " (estimated)" : ""}. Each row shows the first step still open then.`;
    star.hidden = true;
  }
}

// The Plan B link shows under the next decision ahead.
function renderPlanBButtons(now = Date.now()) {
  document.querySelectorAll("[data-plan-b]").forEach((button) => {
    const decision = nextDecision(deadlineData.get(deadlineRowByEdition.get(button.dataset.planB)) || [], now, decisionTypes);
    button.closest(".plan-b-line").hidden = !(decision && decision.time > now
      && decision.type === button.closest("[data-deadline-row]").dataset.deadlineType);
  });
}

function shortlistUrl() {
  return `${siteUrl.split(/[?#]/)[0]}?list=${[...starred].filter((slug) => seriesNames.has(slug)).sort().join(",")}`;
}

// ---- Shareable state (ADR-040): filters in the query string, rows in the hash.
const urlGroups = { size: "size", icore: "icore", ccf: "ccf", acc: "acceptance", archival: "archival" };
const ownedParams = new Set(["q", "families", "topics", "wide", ...Object.keys(urlGroups), "match", "all", "starred", "tab", "within", "list", "after"]);
const siteUrl = document.querySelector("#calendar-menu")?.dataset.siteUrl || location.href.split(/[?#]/)[0];

function readUrlState(force = false) {
  const params = new URLSearchParams(location.search);
  // Without parameters the page keeps its defaults (and any restored form state)
  // unless history navigation asks for an exact restore.
  if (!force && ![...ownedParams].some((key) => params.has(key))) return;
  search.value = params.get("q") || "";
  Object.entries(urlGroups).forEach(([key, group]) => {
    const values = new Set((params.get(key) || "").split(",").filter(Boolean));
    filters.filter((input) => input.dataset.filterGroup === group)
      .forEach((input) => { input.checked = values.has(input.value); });
  });
  const families = new Set((params.get("families") || "").split(",").filter(Boolean));
  const topics = new Set((params.get("topics") || "").split(",").filter(Boolean));
  document.querySelectorAll("[data-topic-family]").forEach((input) => {
    input.checked = families.has(input.dataset.topicFamily) || topics.has(input.value);
  });
  document.querySelector("#topic-match").value = params.get("match") === "all" ? "all" : "any";
  wideField = params.get("wide") === "1";
  openOnly = params.get("all") !== "1";
  // Stars live in this browser; a shared ?starred=1 would otherwise show nothing.
  starredOnly.checked = params.get("starred") === "1" && starred.size > 0;
  // Only the exact link values count; anything else (090, +90, 0x1e) means Any.
  const within = params.get("within");
  setWithin(WITHIN_DAYS.map(String).includes(within) ? Number(within) : 0);
  focus = params.has("after") ? planBFocus(params.get("after"))
    : params.has("list") ? shortlistFocus((params.get("list") || "").split(","))
    : null;
  if (params.get("tab") === "conferences") activateTab("conferences");
  else if (force) activateTab("deadlines");
  // A shared link that uses a filter hidden in More filters opens the panel; going back
  // leaves it as it is.
  if (!force && ["size", "icore", "ccf", "acc", "topics", "match"].some((key) => params.has(key))) {
    document.querySelector("#filter-details").open = true;
  }
}

function writeUrlState() {
  const params = new URLSearchParams(location.search);
  ownedParams.forEach((key) => params.delete(key));
  const query = search.value.trim();
  if (query) params.set("q", query);
  const families = [...document.querySelectorAll("[data-family-toggle]")].filter((input) => input.checked)
    .map((input) => input.dataset.familyToggle);
  if (families.length) params.set("families", families.join(","));
  if (wideField) params.set("wide", "1");
  const topics = [...document.querySelectorAll("[data-topic-family]:checked")]
    .filter((input) => !families.includes(input.dataset.topicFamily)).map((input) => input.value);
  if (topics.length) params.set("topics", topics.join(","));
  Object.entries(urlGroups).forEach(([key, group]) => {
    const values = selectedValues(group);
    if (values.length) params.set(key, values.join(","));
  });
  if (document.querySelector("#topic-match").value === "all") params.set("match", "all");
  if (!openOnly) params.set("all", "1");
  if (document.querySelector("#starred-only")?.checked) params.set("starred", "1");
  if (withinDays) params.set("within", String(withinDays));
  if (focus?.kind === "list") params.set("list", [...focus.series].sort().join(","));
  if (focus?.kind === "after") params.set("after", focus.edition);
  const activeTab = document.querySelector('[role="tab"][aria-selected="true"]')?.dataset.tabTarget;
  if (activeTab === "conferences") params.set("tab", "conferences");
  const text = params.toString().replace(/%2C/g, ",");
  const nextSearch = text ? `?${text}` : "";
  // Keep a deep link only until the visitor changes the view; otherwise a
  // reload would follow it again and reset the newer filters.
  const hash = keepHash || nextSearch === location.search ? location.hash : "";
  setAddress(`${location.pathname}${nextSearch}${hash}`);
}

// What the reader chooses gets its own entry, so Back returns to the view before it
// (ADR-081). A search is one entry however long it is typed, and what the page
// changes by itself (loading, going back, the minute refresh) adds none.
let deed = "";
let typedEntry = false;
["keydown", "input", "change", "click"].forEach((type) => addEventListener(type, (event) => {
  deed = type === "input" && event.target === search ? "typing" : "choice";
  setTimeout(() => { deed = ""; });
}, true));
function setAddress(next) {
  if (next === `${location.pathname}${location.search}${location.hash}`) return;
  const own = deed === "choice" || (deed === "typing" && !typedEntry);
  if (deed) typedEntry = deed === "typing";
  try { history[own ? "pushState" : "replaceState"](history.state, "", next); } catch (error) { /* file:// or sandboxed */ }
}

// True while the page itself is loading or following a deep link.
let keepHash = true;

// "#neurips-2026" opens that edition; "#neurips" opens the series' next edition.
// A link counts from today, also while a Plan B is active.
function linkedRow(hash) {
  let key;
  try {
    key = decodeURIComponent(hash.replace(/^#/, ""));
  } catch (error) {
    return null;
  }
  if (!key || !/^[a-z0-9-]+$/.test(key)) return null;
  const direct = document.getElementById(key);
  if (direct?.matches("[data-filter-row]")) return direct;
  const now = Date.now();
  const stateOf = (row) => submissionState(row, now, null);
  const deadlineRow = document.getElementById(`deadline-${key}`);
  if (deadlineRow) {
    const state = stateOf(deadlineRow);
    return state.milestone && state.kind !== "past" ? deadlineRow : document.getElementById(`conference-${key}`);
  }
  const editions = deadlineGroups.filter((row) => row.dataset.seriesSlug === key);
  if (!editions.length) return null;
  const withAction = editions.map((row) => [row, stateOf(row).action]).filter(([, action]) => action)
    .sort(([, a], [, b]) => a.time - b.time);
  if (withAction.length) return withAction[0][0];
  const upcoming = editions.filter((row) => Date.parse(`${row.dataset.conferenceEnd}T23:59:59Z`) >= now)
    .sort((a, b) => a.dataset.conferenceStart.localeCompare(b.dataset.conferenceStart));
  const chosen = upcoming[0] || editions.sort((a, b) => b.dataset.conferenceStart.localeCompare(a.dataset.conferenceStart))[0];
  const state = stateOf(chosen);
  return state.milestone && state.kind !== "past" ? chosen : document.getElementById(`conference-${chosen.dataset.edition}`);
}

// Element-id hashes become the edition hash, so the browser's own fragment
// scroll cannot undo the centring and focus below, and past editions resolve
// to their archive row.
function canonicalHash() {
  const prefixed = location.hash.match(/^#(?:deadline|conference)-([a-z0-9-]+)$/);
  if (!prefixed || !document.getElementById(`deadline-${prefixed[1]}`) && !document.getElementById(`conference-${prefixed[1]}`)) return;
  try {
    history.replaceState(history.state, "", `${location.pathname}${location.search}#${prefixed[1]}`);
  } catch (error) { /* file:// or sandboxed */ }
}

// Finished editions moved to their series page (ADR-070); old links follow.
function movedEditionUrl(hash) {
  const id = hash.replace(/^#(?:deadline-|conference-)?/, "");
  const moved = venueConfig.movedEditions || {};
  return Object.hasOwn(moved, id) ? `series/${moved[id]}/#${id}` : null;
}

function followHash() {
  deed = "";  // the browser has made the entry of this link
  typedEntry = false;
  const moved = movedEditionUrl(location.hash);
  if (moved) {
    location.replace(moved);
    return;
  }
  canonicalHash();
  const target = linkedRow(location.hash);
  if (!target) {
    keepHash = false;
    return;
  }
  keepHash = true;
  const onDeadlines = target.hasAttribute("data-deadline-group");
  activateTab(onDeadlines ? "deadlines" : "conferences");
  if (target.hidden) {
    // A shared link must show its conference even if filters would hide it.
    search.value = "";
    filters.forEach((input) => { input.checked = false; });
    starredOnly.checked = false;
    focus = null;
    setWithin(0);
    if (onDeadlines && !listedKinds.includes(submissionState(target, Date.now()).kind)) openOnly = false;
    renderStars();
    applyFilters();
  }
  // Past and ongoing editions live in the collapsed archive.
  const pastSection = document.querySelector("#past-conferences-section");
  if (pastSection?.contains(target)) pastSection.open = true;
  keepHash = false;
  showEdition(target);
}

// Opens the row of a linked edition, brings its name into view and marks it.
function showEdition(target) {
  // On phones the card opens, and its schedule with it (ADR-066).
  const card = target.querySelector(".mobile-info-toggle");
  if (card && card.offsetParent !== null) {
    if (target.dataset.mobileExpanded !== "true") card.click();
  } else if (target.dataset.expanded !== "true") target.querySelector(".deadline-toggle")?.click();
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // Centred, an open card taller than the screen would hide its own name.
  const tall = target.getBoundingClientRect().height > innerHeight * .8;
  const place = (behavior) => target.scrollIntoView({ block: tall ? "start" : "center", behavior });
  place(reduceMotion ? "auto" : "smooth");
  // On a slow device the page's fonts arrive later and change the height of all rows above.
  if (document.fonts?.status === "loading") document.fonts.ready.then(() => place("instant"));
  target.classList.add("is-linked");
  setTimeout(() => target.classList.remove("is-linked"), 2400);
  target.querySelector("td a")?.focus({ preventScroll: true });
}

async function copyText(button, text) {
  const original = button.dataset.label || (button.dataset.label = button.textContent);
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch (error) {
    window.prompt("Copy this link:", text);
  }
  setTimeout(() => { button.textContent = original; }, 2000);
}

document.querySelectorAll("[data-copy-link]").forEach((button) => {
  button.hidden = false;
  button.addEventListener("click", () => copyText(button, `${siteUrl}#${button.dataset.copyLink}`));
});
window.addEventListener("hashchange", followHash);
// Back and Forward go from choice to choice: restore the controls from the address.
window.addEventListener("popstate", () => {
  keepHash = true;
  typedEntry = false;
  readUrlState(true);
  window.restoreView?.();
  renderStars();
  applyFilters();
  followHash();
});

document.querySelectorAll("[data-star]").forEach((button) => {
  button.addEventListener("click", () => {
    const slug = button.dataset.star;
    const top = button.getBoundingClientRect().top;
    if (starred.has(slug)) starred.delete(slug); else starred.add(slug);
    saveStarred();
    renderStars();
    applyFilters();
    // The toolbar controls and the timeline above come and go with the stars;
    // the row just clicked stays under the pointer (ADR-074).
    if (button.offsetParent) scrollBy({ top: button.getBoundingClientRect().top - top, behavior: "instant" });
  });
});
starredOnly.addEventListener("change", applyFilters);
document.querySelectorAll("[data-plan-b]").forEach((button) => button.addEventListener("click", () => {
  focus = planBFocus(button.dataset.planB);
  if (!focus) return;
  // Start from the whole catalogue: a search or a range would hide later deadlines.
  keepHash = false;
  search.value = "";
  starredOnly.checked = false;
  setWithin(0);
  activateTab("deadlines");
  applyFilters();
  focusBanner.scrollIntoView({ block: "nearest" });
  focusBanner.focus({ preventScroll: true });
}));
focusBanner.querySelector("[data-focus-clear]").addEventListener("click", () => {
  focus = null;
  applyFilters();
  // The button is gone with its banner; the focus goes to the tab above the list.
  document.querySelector('[data-tab-target][aria-selected="true"]').focus({ preventScroll: true });
});
focusBanner.querySelector("[data-focus-star]").addEventListener("click", () => {
  if (focus?.kind !== "list") return;
  focus.series.forEach((slug) => starred.add(slug));
  saveStarred();
  renderStars();
  applyFilters();
});
shareStarred.addEventListener("click", () => copyText(shareStarred, shortlistUrl()));

search.addEventListener("input", applyFilters);
filters.forEach((input) => input.addEventListener("change", applyFilters));
document.querySelectorAll("[data-family-toggle]").forEach((input) => input.addEventListener("change", () => {
  document.querySelectorAll(`[data-topic-family="${input.dataset.familyToggle}"]`).forEach((child) => { child.checked = input.checked; });
  applyFilters();
}));
document.querySelector("#topic-match").addEventListener("change", applyFilters);
showHidden.addEventListener("click", () => setOpenOnly(!openOnly));
withinButtons.forEach((button) => button.addEventListener("click", () => {
  setWithin(Number(button.dataset.within));
  applyFilters();
}));
// True while "Clear filters" would change something (ADR-076).
function anyFilterActive() {
  return withinDays > 0 || search.value.trim() !== "" || filters.some((input) => input.checked)
    || !openOnly || starredOnly.checked || focus !== null || document.querySelector("#topic-match").value !== "any";
}

function updateClearButtons() {
  const idle = !anyFilterActive();
  [clearFilters, document.querySelector("[data-sheet-clear]")].forEach((button) => { button.disabled = idle; });
}

function resetFilters() {
  setWithin(0);
  search.value = "";
  filters.forEach((input) => { input.checked = false; });
  openOnly = true;
  starredOnly.checked = false;
  focus = null;
  wideField = false;
  document.querySelector("#topic-match").value = "any";
  if (location.hash) {
    try { history.replaceState(history.state, "", location.pathname + location.search); } catch (error) { /* ignore */ }
  }
  applyFilters();
}

function clearAndSearch() {
  resetFilters();
  search.focus();
}
clearFilters.addEventListener("click", clearAndSearch);
initializeMobileCards();
initializeCalendarMenu();
initializeTips();
initializeMapLoading();
initializeFacets();
renderLocalTimes();
readUrlState();
renderStars();
applyFilters();
// Opening the timeline, returning to its tab or resizing gives it a new width.
new ResizeObserver(() => renderTimeline()).observe(timelineBody);
followHash();
// A row above the reader may close meanwhile: the rows in view stay where they are,
// judged by the middle one, as a single row can also take a new place in the order.
function refreshInPlace() {
  const seen = rows.map((row) => [row, row.getBoundingClientRect()])
    .filter(([, box]) => box.height && box.top >= 0 && box.top < innerHeight);
  if (focus?.kind === "after") focus = planBFocus(focus.edition);  // venues join and leave a Plan B as time passes
  applyFilters();
  const moves = seen.filter(([row]) => row.offsetParent)
    .map(([row, box]) => row.getBoundingClientRect().top - box.top).sort((a, b) => a - b);
  if (moves.length) scrollBy({ top: moves[moves.length >> 1], behavior: "instant" });
}
// Re-render on each wall-clock minute, so "43 min" never lags, and as soon as
// a tab is shown again (background tabs throttle or suspend timers).
(function tickEachMinute() {
  setTimeout(() => { try { refreshInPlace(); } finally { tickEachMinute(); } }, MINUTE_MS - (Date.now() % MINUTE_MS) + 50);
})();
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshInPlace(); });
window.addEventListener("pageshow", (event) => { if (event.persisted) refreshInPlace(); });
const commentObserver = new IntersectionObserver((entries) => {
  if (entries.some((entry) => entry.isIntersecting)) { loadCommunityComments(); commentObserver.disconnect(); }
}, {rootMargin: "150px"});
commentObserver.observe(document.querySelector("#community"));
