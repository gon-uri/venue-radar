// Counts one visit per page view with GoatCounter, without cookies or storage
// (ADR-071). Our own few lines instead of GoatCounter's count.js, which sends the
// whole query string: here that can hold a shared shortlist, a search or a Giscus
// sign-in code. Only campaign labels and a bare referring address leave the page.
(() => {
  const COUNTER = "https://venue-radar.goatcounter.com/count";
  const CAMPAIGN = /^(utm_campaign|utm_source|campaign|ref|src|source)$/;
  // Local copies, forks and embedded frames are not visits.
  if (location.hostname !== "gon-uri.github.io" || window.top !== window) return;

  const send = () => {
    const canonical = document.querySelector('link[rel="canonical"]');
    const visit = new URLSearchParams({
      p: canonical ? new URL(canonical.href).pathname : location.pathname,
      t: document.title,
      s: screen.width,
    });
    const labels = new URLSearchParams([...new URLSearchParams(location.search)].filter(([name]) => CAMPAIGN.test(name))).toString();
    if (labels) visit.set("q", `?${labels}`);
    const referrer = document.referrer.split(/[?#]/)[0];
    if (referrer && !referrer.startsWith(`${location.origin}/`)) visit.set("r", referrer);
    if (navigator.webdriver) visit.set("b", "153");
    fetch(`${COUNTER}?${visit}`, {mode: "no-cors", credentials: "omit", keepalive: true}).catch(() => { /* blocked: nothing to do */ });
  };

  // After load, so an old link that redirects to a series page counts once.
  window.addEventListener("load", () => {
    if (document.visibilityState === "visible") send();
    else document.addEventListener("visibilitychange", send, {once: true});
  });
})();

// Pure Venue Radar logic: no DOM access, so it can be unit-tested in Node
// (tests/js/logic.test.mjs). Loaded before core.js; functions are global.

// Accent- and punctuation-insensitive text, e.g. "Montréal" -> "montreal".
function normalizeSearch(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, " ").trim();
}
// With a space at both ends, so a word can be told from the middle of another.
const searchable = (value) => ` ${normalizeSearch(value)} `;

// Search (ADR-069). Terms people use for the same thing; any of them finds
// rows that mention another. Normalized text; country codes match whole words.
const SEARCH_ALIASES = [
  ["nips", "neurips"],
  ["xai", "explainability", "explainable"],
  ["llm", "large language model"],
  ["nlp", "natural language processing"],
  ["rl", "reinforcement learning"],
  ["gnn", "graph neural network", "graph learning"],
  ["bci", "brain computer interface", "brain machine interface"],
  ["hci", "human computer interaction"],
  ["rag", "retrieval augmented generation"],
  ["usa", "us", "united states"],
  ["uk", "united kingdom", "great britain"],
];
const WHOLE_WORDS = new Set(["usa", "us", "uk", "rag"]);

// "explainable" and "explainability" -> "explain", "networks" -> "network".
// Only long words are cut, and only when at least five letters remain.
function searchStem(word) {
  const stem = word.replace(/(?:abilities|ibilities|ability|ibility|able|ible)$/, "");
  if (stem !== word && stem.length >= 5) return stem;
  return word.length >= 6 && /[^siu]s$/.test(word) ? word.slice(0, -1) : word;
}

// A term of several words may lose the ending of its last word only.
function termStem(term) {
  const words = term.split(" ");
  return [...words.slice(0, -1), searchStem(words[words.length - 1])].join(" ");
}
const matchesInside = (stem) => !stem.includes(" ") && stem.length >= 5;

// Words match from their start, so "usa" does not find "causal". Longer words
// also match inside a word: "imaging" finds "neuroimaging".
function matchesTerm(haystack, term) {
  if (WHOLE_WORDS.has(term)) return haystack.includes(` ${term} `);
  const stem = termStem(term);
  return haystack.includes(` ${stem}`) || (matchesInside(stem) && haystack.includes(stem));
}

// Where a term stands in a searchable text, by the same rules: [start, end], or null.
function termPlace(text, term) {
  const whole = WHOLE_WORDS.has(term);
  const stem = whole ? term : termStem(term);
  let at = text.indexOf(whole ? ` ${stem} ` : ` ${stem}`) + 1;
  if (!at && !whole && matchesInside(stem)) at = text.indexOf(stem);
  if (at < 1) return null;
  let end = at + stem.length;
  // Matched by its stem, the whole word counts: "explainable" finds "Explainability".
  while (stem !== term && end < text.length && text[end] !== " ") end += 1;
  return [at, end];
}

// The same in a text as the page shows it. Every letter keeps its place, so "montreal"
// finds "Montréal" (ADR-081).
function findTerm(text, term) {
  // The usual case: plain letters and one word.
  if (!term.includes(" ") && /^[ -~]*$/.test(text)) {
    const place = termPlace(` ${text.toLowerCase().replace(/[^a-z0-9]/g, " ")} `, term);
    return place && [place[0] - 1, place[1] - 1];
  }
  let folded = " ";
  const places = [0];
  for (let index = 0; index < text.length; index += 1) {
    const letters = text.charCodeAt(index) < 128 ? text[index].toLowerCase()
      : text[index].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (!letters) continue;  // an accent stored on its own
    for (const letter of /^[a-z0-9]+$/.test(letters) ? letters : " ") {
      if (letter === " " && folded.endsWith(" ")) continue;
      folded += letter;
      places.push(index);
    }
  }
  const place = termPlace(`${folded} `, term);
  return place && [places[place[0]], places[place[1] - 1] + 1];
}

// A query as groups of alternatives: every group must match, by any of its terms.
function parseSearch(value) {
  let rest = searchable(value);
  const groups = [];
  SEARCH_ALIASES.forEach((terms) => {
    const found = terms.filter((term) => rest.includes(` ${term} `) || rest.includes(` ${term}s `));
    if (!found.length) return;
    found.forEach((term) => { rest = rest.replace(` ${term}s `, " ").replace(` ${term} `, " "); });
    groups.push(terms);
  });
  return [...rest.split(" ").filter(Boolean).map((word) => [word]), ...groups];
}

function matchesSearch(haystack, groups) {
  return groups.every((terms) => terms.some((term) => matchesTerm(haystack, term)));
}

// ADR-081: why a row is listed. Every choice of topics and every searched word needs
// something in sight. The venue's own topics that answer most stand first. What they
// leave open is answered by at most two added tags, each in the place of one of them: a
// further topic of the venue, its world region, its field, or the venue's own words.
//   chosen: sets of topics, each of which the row must show one of
//   own, places: the venue's own topics, and how many of them are in sight
//   names, fields, region: searchable texts of all topics, of the venue's fields, of its region
//   seen, haystack: what else is in sight, and all the search looks at
function matchReasons({ chosen = [], terms = [], own, places = Infinity, topics, names, fields = [], region = "", seen, haystack }) {
  const says = (text, group) => group.some((term) => matchesTerm(text, term));
  const nameOf = (topic) => names.get(topic) || ` ${topic} `;
  const answers = new Map([...new Set([...own, ...topics])].map((topic) =>
    [topic, chosen.filter((choice) => choice.has(topic)).length + terms.filter((group) => says(nameOf(topic), group)).length]));
  const byAnswers = (list) => [...list].sort((a, b) => answers.get(b) - answers.get(a));
  const order = byAnswers(own);
  const reasons = [];
  const next = () => {
    const shown = [...order.slice(0, places - reasons.length), ...reasons.map((reason) => reason.topic).filter(Boolean)];
    const choice = chosen.find((one) => !shown.some((topic) => one.has(topic)) && topics.some((topic) => one.has(topic)));
    if (choice) return { topic: byAnswers(topics.filter((topic) => choice.has(topic)))[0] };
    const inSight = [seen, ...shown.map(nameOf), ...reasons.map((reason) => reason.text || "")].join("");
    const open = terms.filter((group) => !says(inSight, group));
    if (!open.length) return null;
    // One tag for all the words if there is one, else the one that answers most of them.
    const options = [...topics.map((topic) => [{ topic }, nameOf(topic)]), [{ region: true, text: region }, region], ...fields.map((text, field) => [{ field, text }, text])]
      .map(([reason, text]) => [reason, open.filter((group) => says(text, group)).length]).sort(([, a], [, b]) => b - a);
    const [best, answered] = options[0];
    const words = open.map((group) => wholeWords(haystack, group.find((term) => matchesTerm(haystack, term)))).filter(Boolean);
    const phrase = words.join(" ");
    if (answered === open.length || (answered && !reasons.length && !haystack.includes(` ${phrase} `))) return best;
    return words.length ? { words: haystack.includes(` ${phrase} `) ? [phrase] : words, text: ` ${phrase} ` } : null;
  };
  for (let reason = next(); reason; reason = reasons.length < 2 && next()) reasons.push(reason);
  return { order, reasons };
}

// The whole words of a searchable text in which a term stands: "robots" finds "robotics".
function wholeWords(text, term) {
  const place = term && termPlace(text, term);
  return place && text.slice(text.lastIndexOf(" ", place[0]) + 1, text.indexOf(" ", place[1]));
}

// Typing slips between two words; swapped neighbours count once. Stops at max.
function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let before = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return max + 1;
    before = last;
    last = row;
  }
  return last[b.length];
}

// "nuerips" -> "neurips": replaces each word no row contains with the closest
// known one. preferred (series names) wins ties. Null when nothing is close.
function suggestSearch(value, haystacks, preferred = []) {
  const favourites = new Set(preferred);
  const known = new Set([...preferred, ...haystacks.flatMap((text) => text.split(" "))].filter((word) => word.length >= 3));
  let changed = false;
  const words = normalizeSearch(value).split(" ").filter(Boolean).map((word) => {
    if (word.length < 4 || haystacks.some((text) => matchesTerm(text, word))) return word;
    const max = word.length >= 6 ? 2 : 1;
    let best = null;
    known.forEach((candidate) => {
      const score = editDistance(word, candidate, max) - (favourites.has(candidate) ? 0.5 : 0);
      if (score <= max && (!best || score < best.score)) best = { candidate, score };
    });
    if (!best) return word;
    changed = true;
    return best.candidate;
  });
  if (!changed) return null;
  const suggestion = words.join(" ");
  const groups = parseSearch(suggestion);
  return haystacks.some((text) => matchesSearch(text, groups)) ? suggestion : null;
}

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const plural = (count, unit) => `${count} ${unit}${count === 1 ? "" : "s"}`;

// Time-range buttons (ADR-051): the allowed "within" values in days, and
// whether a next-action instant falls inside the chosen window. 0 means Any.
const WITHIN_DAYS = [30, 90, 180];
function withinWindow(time, now, days) {
  if (!days) return true;
  return Number.isFinite(time) && time <= now + days * DAY_MS;
}

// A published deadline is over when it passes. Our own estimate of a submission
// step stays open for up to two weeks more (ADR-078): step.grace is the number
// of days, set by grace_days in validate.py.
const graceMs = (step) => (step.grace || 0) * DAY_MS;
function stepIsOver(step, now) {
  return step.time + graceMs(step) <= now;
}
// A passed paper estimate ends with the estimate of its required first step. After a
// published first step it stays due, for papers registered in time. steps: all
// deadlines of the venue.
function isPassed(step, steps, now) {
  return stepIsOver(step, now)
    || (step.time <= now && steps.some((gate) => gate.estimated && gate.gate_for && gate.gate_for === step.type && stepIsOver(gate, now)));
}

// When a step is due at the latest as far as we know: the end of those days
// once the estimated day has passed. The list is sorted by this date.
function latestTime(step) {
  return step ? step.time + (step.overdue ? graceMs(step) : 0) : Infinity;
}

// ---- Time left (ADR-080): whole days until the last week, then days and
// hours, because only then does an hour matter. An estimate gets one coarse
// unit, and "any day" once it is less than a week away or has passed.
const WEEK_DAYS = 7;
function coarseRemaining(diff) {
  const days = Math.max(1, Math.floor(diff / DAY_MS));
  if (days < 14) return plural(days, "day");
  if (days < 56) return plural(Math.round(days / 7), "week");
  if (days < 730) return plural(Math.round(days / 30.44), "month");
  return plural(Math.round(days / 365.25), "year");
}

// An estimated decision or meeting (step.theirs) has no extra days and counts down (ADR-078).
const isAnyDay = (step, now) => Boolean(step.estimated) && (step.overdue || (!step.theirs && step.time - now < WEEK_DAYS * DAY_MS));

// [number, unit]: ["9", "days"], ["3", "d 20 h"], ["~4", "months"], ["any", "day"].
// "~" marks an estimate. Hours count in the last week, if the organizers gave one.
function countdownParts(step, now) {
  const diff = Math.max(0, step.time - now);
  if (isAnyDay(step, now)) return ["any", "day"];
  if (step.estimated) return `~${coarseRemaining(diff)}`.split(" ");
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  if (days >= WEEK_DAYS || (days > 0 && step.approximate_time)) return plural(days, "day").split(" ");
  if (step.approximate_time) return [hours > 0 ? `~${hours}` : "<1", "h"];
  if (days > 0) return [String(days), `d ${hours} h`];
  if (hours > 0) return [String(hours), `h ${minutes} min`];
  return [minutes > 0 ? String(minutes) : "<1", "min"];
}
const countdownText = (step, now) => countdownParts(step, now).join(" ");

// Presentation-only urgency for the countdown colour (ADR-057): "final" under
// 48 hours, "soon" under 7 days, otherwise "calm". Estimated deadlines stay calm.
function urgencyLevel(deadline, now, estimated = false) {
  const diff = deadline - now;
  if (estimated || !Number.isFinite(diff) || diff <= 0) return "calm";
  if (diff < 2 * DAY_MS) return "final";
  return diff < WEEK_DAYS * DAY_MS ? "soon" : "calm";
}

// Screen-reader text for a countdown, e.g. "4 days 14 hours left" or
// "about 3 weeks left, estimated".
function describeRemaining(step, now) {
  if (isAnyDay(step, now)) return "Any day now, estimated";
  const diff = Math.max(0, step.time - now);
  if (step.estimated) return `about ${coarseRemaining(diff)} left, estimated`;
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  if (step.approximate_time) return `${days > 0 ? plural(days, "day") : hours > 0 ? `about ${plural(hours, "hour")}` : "less than an hour"} left, exact hour unannounced`;
  const amount = days >= WEEK_DAYS ? plural(days, "day")
    : days > 0 ? `${plural(days, "day")} ${plural(hours, "hour")}`
    : hours > 0 ? `${plural(hours, "hour")} ${plural(minutes, "minute")}`
    : minutes > 0 ? plural(minutes, "minute") : "less than a minute";
  return `${amount} left`;
}

// ---- Dates as a row writes them (ADR-080). A step's day is the one the
// organizers published, in their own time zone, whatever the reader's clock.
const dayFormatters = new Map();
function dayWords(day, now, weekday = false) {
  const other = new Date(day).getUTCFullYear() !== new Date(now).getFullYear();
  const key = `${weekday}|${other}`;
  if (!dayFormatters.has(key)) {
    dayFormatters.set(key, new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC",
      ...(weekday && { weekday: "short" }), ...(other && { year: "numeric" }) }));
  }
  return dayFormatters.get(key).format(day);
}
const officialDay = (step) => Date.parse(`${step.day || new Date(step.time).toISOString().slice(0, 10)}T12:00:00Z`);

// The day a row stands for in the list: the official one, or the last day we
// expect a step whose estimate has passed.
const listedDay = (step) => officialDay(step) + (step.overdue ? graceMs(step) : 0);

// "Mon, Jan 4", "Around May 4", "Expected by Apr 28"; the year only when it is not this one.
function whenText(step, now) {
  if (step.overdue) return `Expected by ${dayWords(listedDay(step), now)}`;
  return step.estimated ? `Around ${dayWords(officialDay(step), now)}` : dayWords(officialDay(step), now, true);
}

// The weeks in which the official date usually falls. Of 81 estimates that
// became official, 66 fell between 21 days before our date and 14 after it.
// The window ends on the last day the step counts as open, and starts today at
// the earliest, on the reader's calendar.
const WINDOW_BEFORE_DAYS = 21;
function estimateWindow(step, now) {
  const today = new Date(now);
  const noon = officialDay(step);
  const from = new Date(Math.max(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate(), 12), noon - WINDOW_BEFORE_DAYS * DAY_MS));
  const to = new Date(noon + graceMs(step));
  const day = (date) => dayWords(date.getTime(), Date.UTC(date.getUTCFullYear(), 6, 1));  // never with a year
  return `${day(from)} – ${from.getUTCMonth() === to.getUTCMonth() ? to.getUTCDate() : day(to)}`;
}

const utcFormatter = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
  hourCycle: "h23", timeZone: "UTC",
});
// The reader's own clock, in English like the page. English names some time
// zones by region, so both forms are tried: "CET", not "GMT+1".
const ownFormatter = new Intl.DateTimeFormat("en", {
  weekday: "short", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
const ownHourFormatter = new Intl.DateTimeFormat("en", { weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const hourFormatter = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const zoneFormatters = ["en-US", "en-GB"].map((tag) => new Intl.DateTimeFormat(tag, { hour: "numeric", timeZoneName: "short" }));
function ownTime(time) {
  const names = zoneFormatters.map((format) => format.formatToParts(time).find((part) => part.type === "timeZoneName")?.value || "");
  return `${ownFormatter.format(time)} ${names.find((name) => !/^GMT[+-]/.test(name)) || names[0]}`.trim();
}

function describeInstant(time) {
  return `${utcFormatter.format(time)} UTC (your time: ${ownTime(time)})`;
}

// ADR-073: a row's tag names only what differs from "confirmed date, opening
// not verified"; "Around" in the date already says that it is our estimate.
// The opened row states both facts for every open route.
function openingDay(step, now) {
  return dayWords(officialDay({ day: step.opens_day, time: Date.parse(step.opens_at) }), now);
}
function submissionTag(state, now) {
  if (state.kind === "open") return "Open now";
  if (state.kind === "scheduled") return `Opens ${openingDay(state.action, now)}`;
  return state.kind === "unknown" ? "Deadline unannounced" : "";
}
function submissionFacts(state, now) {
  if (!state.action) return [];
  const kind = state.site || state.kind;  // a venue that does not answer the question keeps its own facts
  if (kind === "registered") return [["Deadline", state.action.estimated ? "estimated" : "confirmed"], ["Open to", "papers registered in time"]];
  const site = kind === "open" ? "open"
    : kind === "scheduled" ? `opens ${openingDay(state.action, now)}` : "opening not verified";
  return [["Deadline", state.action.estimated ? "estimated" : "confirmed"], ["Submission site", site]];
}

// Papers that took a required first step in time can still go on after it has
// closed (ADR-080). A much longer gap means a review in between: that stage is
// for invited authors, so the venue counts as closed.
const REGISTERED_GAP_DAYS = 31;
const closeTogether = (gate, paper) => Math.floor((paper.time - gate.time) / DAY_MS) <= REGISTERED_GAP_DAYS;
function registeredRoutes(details, now, types) {
  return details.filter((paper) => types.has(paper.type) && !paper.gate_for && !stepIsOver(paper, now)).flatMap((paper) => {
    const gate = details.filter((step) => step.gate_for === paper.type && !step.estimated && step.time <= now)
      .sort((a, b) => b.time - a.time)[0];
    return gate && closeTogether(gate, paper) ? [{ ...paper, overdue: paper.time <= now, gate }] : [];
  }).sort((a, b) => latestTime(a) - latestTime(b));
}

// Ranks and acceptance rates describe main papers. When a venue still takes
// new work but no main papers, this is the step that closed the last of them.
// "isOver(step, paper)" decides what counts as over: today, or on the day of the question.
const RANKED_TYPES = new Set(["full_paper", "regular_paper", "journal_paper"]);
function mainPapersClosedBy(details, isOver) {
  const closing = details.filter((item) => RANKED_TYPES.has(item.type) && !item.gate_for).map((paper) => details
    .filter((step) => (step === paper || step.gate_for === paper.type) && isOver(step, paper)).sort((a, b) => a.time - b.time)[0]);
  return closing.length && closing.every(Boolean) ? closing.sort((a, b) => b.time - a.time)[0] : null;
}

// The next step of every route that still takes new work, the one due first in front.
function openSteps(details, now, types) {
  return details.filter((deadline) => types.has(deadline.type) && !deadline.gate_for).flatMap((deadline) => {
    const gates = details.filter((item) => item.gate_for === deadline.type);
    if ([deadline, ...gates].some((step) => stepIsOver(step, now))) return [];
    const step = gates.sort((a, b) => a.time - b.time)[0] || deadline;
    return [{ ...step, uncertain: [deadline, ...gates].some((item) => item.estimated), overdue: step.time <= now }];
  }).sort((a, b) => latestTime(a) - latestTime(b));  // a passed estimate never hides a track that is due sooner
}

function stepState(action, now) {
  const { uncertain: estimated, overdue } = action;
  const opensAt = Date.parse(action.opens_at);
  const scheduled = opensAt > now;
  const open = !scheduled && (opensAt <= now ||
    (action.open_observed_on && Date.parse(`${action.open_observed_on}T00:00:00Z`) <= now));
  return {
    kind: estimated ? "estimated" : open ? "open" : scheduled ? "scheduled" : "opportunity",
    description: overdue ? "Our estimated date has passed, but the organizers had not published one when we last checked."
      : estimated ? ""  // the row itself says so, and explains it beside the weeks
      : open ? "Opening evidence is recorded for this submission step."
      : scheduled ? `This submission step opens ${describeInstant(opensAt)}; the countdown targets its deadline.`
      : "",
    action,
    milestone: action,
  };
}

function computeSubmissionState(details, conferenceStart, conferenceEnd, confidence, now, types) {
  const end = Date.parse(`${conferenceEnd}T23:59:59Z`);
  const start = Date.parse(`${conferenceStart}T00:00:00Z`);
  if (end < now) return { kind: "past" };
  if (start <= now) return { kind: "ongoing" };
  const milestones = details.flatMap((item) => [
    item,
    ...(item.opens_at ? [{
      type: `${item.type}_opens`,
      time: Date.parse(item.opens_at),
      day: item.opens_day,
      estimated: item.estimated,
      approximate_time: item.approximate_time,
    }] : []),
  ]);
  milestones.push({
    type: "conference_start", time: start,
    estimated: ["estimated", "not_yet_announced", "stale"].includes(confidence),
  });
  // Closed and unannounced routes retain a chronological schedule fallback.
  const scheduleMilestone = milestones.filter((item) => item.time > now)
    .sort((a, b) => a.time - b.time)[0] || null;
  const action = openSteps(details, now, types)[0];
  if (action) return stepState(action, now);
  if (!details.some((deadline) => types.has(deadline.type) && !deadline.gate_for)) {
    return { kind: "unknown", milestone: scheduleMilestone };
  }
  const registered = registeredRoutes(details, now, types)[0];
  if (registered) {
    return {
      kind: "registered",
      description: `The required first step closed on ${dayWords(officialDay(registered.gate), now)}. Only papers registered by then can still be submitted.`,
      action: registered,
      milestone: registered,
    };
  }
  return {
    kind: "closed",
    milestone: scheduleMilestone,
  };
}

// ---- "I have a full paper ready on March 15" (ADR-082). An ask holds the types that
// kind of submission goes to and, unless it is ready now, the day on the reader's
// calendar: "day" is noon UTC of it, like officialDay, and "from" the moment it begins.
function readyOn(iso, now) {
  const [, year, month, date] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(iso || "")?.map(Number) || [];
  if (!year) return null;
  const from = new Date(year, month - 1, date);
  if (from.getMonth() !== month - 1 || from.getDate() !== date || from <= now) return null;
  if (from - now > 5 * 366 * DAY_MS) return null;  // a slip of the keyboard, such as 3027
  return { day: Date.UTC(year, month - 1, date, 12), from: from.getTime() };
}

// A step counts while it is still open as that day begins. Without a published hour
// the organizers' own day decides.
const reaches = (step, ask) => (step.estimated || step.approximate_time ? officialDay(step) >= ask.day : step.time > ask.from);

// A paper needs its own step on that day or later. A required first step may close
// before: an abstract is registered while the paper is being written. It may not in a
// Plan B (ask.strict), since the paper is under review elsewhere until the decision,
// nor when a review lies between the two steps.
function missesDay(step, paper, ask) {
  return !reaches(step, ask) && (step === paper || Boolean(ask.strict) || !closeTogether(step, paper));
}
function routesFor(details, ask, types) {
  const gone = new Set(details.filter((paper) => types.has(paper.type) && !paper.gate_for
    && details.some((step) => (step === paper || step.gate_for === paper.type) && missesDay(step, paper, ask)))
    .map((paper) => paper.type));
  return details.filter((step) => !gone.has(step.type) && !gone.has(step.gate_for));
}

// The state of a venue for an ask. state.paper is set when its required first step
// closes before the day. A venue that drops out says why: "early" when its last route
// closes before the day (state.last is that deadline, or the first step that closes too
// soon), "other" when it only takes other kinds of submission.
function answerState(details, { start, end, confidence }, now, ask, allTypes) {
  const state = (list, types) => computeSubmissionState(list, start, end, confidence, now, types);
  // Papers registered in time are no answer after a rejection: the rejected one was not among them.
  const taken = (found) => (found.kind === "registered" && ask.strict ? { kind: "closed", milestone: found.milestone } : found);
  const answer = taken(state(ask.day ? routesFor(details, ask, ask.types) : details, ask.types));
  if (answer.action) {
    const first = ask.day && !reaches(answer.action, ask);
    return first ? { ...answer, paper: details.find((item) => item.type === answer.action.gate_for) } : answer;
  }
  if (!["closed", "unknown"].includes(answer.kind)) return answer;
  const sooner = ask.day ? openSteps(details, now, ask.types).pop() : null;
  const away = (found, kind) => ({ ...found, kind, site: found.kind });
  if (sooner) {
    const paper = details.find((item) => item.type === sooner.gate_for);
    return { ...away(stepState(sooner, now), "early"), last: paper && !reaches(paper, ask) ? paper : sooner };
  }
  const today = state(details, allTypes);
  if (today.kind === "registered") return { kind: "closed", milestone: today.milestone };
  return today.action ? away(today, "other") : today;
}

// The line under the time left: the days between the chosen day, or the decision of a
// Plan B, and the step, counted on the calendar as both are printed; "~" where one of
// them is our estimate. A step that closes on the reader's own clock a day later than it
// is printed, or earlier, says when: an AoE deadline ends at noon of the next day in Europe.
function spareText(state, ask) {
  const step = state.action;
  if (state.paper) return "register first";
  if (step.estimated && officialDay(step) - WINDOW_BEFORE_DAYS * DAY_MS < ask.day) return "may close first";
  const days = Math.round((officialDay(step) - (ask.decided || ask.day)) / DAY_MS);
  const span = `${step.estimated || ask.around ? "~" : ""}${plural(days, "day")}`;
  if (ask.decided && days > 0) return `${span} after it`;
  const own = new Date(step.time);
  const thatDay = !step.estimated && !step.approximate_time && Date.UTC(own.getFullYear(), own.getMonth(), own.getDate(), 12) === ask.day;
  if (thatDay && !ask.decided) return `until ${hourFormatter.format(own)} that day`;
  if (ask.decided || days < 0) return `until ${ownHourFormatter.format(own)}`;
  return days ? `${span} to spare` : "due that day";
}

// The decision a reader is waiting for: the next one ahead, since some venues
// decide twice (a second cycle, a final round); otherwise the last one.
function nextDecision(details, now, types) {
  const decisions = details.filter((item) => types.has(item.type)).sort((a, b) => a.time - b.time);
  return decisions.find((item) => item.time > now) || decisions[decisions.length - 1] || null;
}

// ---- Starred venues on one timeline (ADR-074).
// The dates one edition contributes: what is due, the decision that follows it
// and the meeting. A paper route ahead comes first, main papers before other
// tracks; then a paper already sent whose decision is ahead; then any other
// submission. Null once the meeting has started.
const MAIN_PAPER_TYPES = ["full_paper", "regular_paper"];
function timelineDates(details, conferenceStart, confidence, now, submissionTypes, paperTypes) {
  const start = Date.parse(`${conferenceStart}T00:00:00Z`);
  if (!(start > now)) return null;
  const byTime = (a, b) => a.time - b.time;
  const routes = details.filter((item) => submissionTypes.has(item.type) && !item.gate_for).sort(byTime);
  const papers = routes.filter((item) => paperTypes.has(item.type));
  const decisionAfter = (route) => details
    .filter((item) => /(^|_)notification$/.test(item.type) && item.time > route.time).sort(byTime)[0] || null;
  const ahead = (list) => list.filter((item) => !stepIsOver(item, now));
  const awaiting = (list) => list.filter((item) => item.time <= now && decisionAfter(item)?.time > now).at(-1);
  const submission = ahead(papers).find((item) => MAIN_PAPER_TYPES.includes(item.type)) || ahead(papers)[0]
    || awaiting(papers) || ahead(routes)[0] || awaiting(routes) || null;
  const gate = submission && details.filter((item) => item.gate_for === submission.type).sort(byTime)[0];
  return {
    submission,
    first: gate && gate.time < submission.time ? gate : null,
    decision: submission && decisionAfter(submission),
    conference: {
      type: "conference_start", time: start,
      estimated: ["estimated", "not_yet_announced", "stale"].includes(confidence),
    },
  };
}

// The editions of one series worth a line: the next one to submit to and any
// whose decision is still ahead; otherwise the next meeting.
function timelineEditions(editions, now) {
  const listed = editions.filter((item) => item.dates).sort((a, b) => a.dates.conference.time - b.dates.conference.time);
  const ahead = (item) => item.dates.submission && !stepIsOver(item.dates.submission, now);
  const next = listed.filter(ahead).sort((a, b) => a.dates.submission.time - b.dates.submission.time)[0];
  const chosen = listed.filter((item) => item === next || (item.dates.submission && !ahead(item)));
  return chosen.length ? chosen : listed.slice(0, 1);
}

// Month marks between two instants, thinned until their labels fit.
function monthTicks(start, end, width, minGap = 64) {
  const perMonth = width / ((end - start) / (30.44 * DAY_MS));
  const step = [1, 2, 3, 6, 12].find((months) => months * perMonth >= minGap) || 12;
  const first = new Date(start);
  const ticks = [];
  for (let month = first.getUTCMonth() + 1; ; month += 1) {
    const time = Date.UTC(first.getUTCFullYear(), month, 1);
    if (time > end) return ticks;
    if (new Date(time).getUTCMonth() % step === 0) ticks.push(time);
  }
}

// Left edges for labels centred on their marks, pushed apart where they would
// touch and kept inside the track.
function spreadLabels(centers, widths, total, gap = 6) {
  const lefts = [];
  centers.forEach((center, i) => {
    lefts[i] = Math.max(0, center - widths[i] / 2, i ? lefts[i - 1] + widths[i - 1] + gap : 0);
  });
  for (let i = lefts.length - 1, limit = total; i >= 0; i -= 1) {
    lefts[i] = Math.max(0, Math.min(lefts[i], limit - widths[i]));
    limit = lefts[i] - gap;
  }
  return lefts;
}

// Series pages (ADR-070): marks passed steps, highlights the next one and adds
// its countdown. The page is complete without this. Loaded after logic.js.
document.querySelectorAll(".schedule").forEach((table) => {
  const now = Date.now();
  const open = [];
  // Papers whose required first step is over. A published one leaves the paper to those who took
  // it; our estimate of one closes the venue (ADR-080).
  const registered = new Set();
  const closed = new Set();
  table.querySelectorAll("tr[data-instant]").forEach((row) => {
    const { type, gateFor, instant, until } = row.dataset;
    const grace = Number(row.dataset.grace);
    if (stepIsOver({ time: Date.parse(until), grace }, now)) {
      row.classList.add("is-passed");
      row.querySelector(".state").textContent = "Passed";
      ("estimated" in row.dataset ? closed : registered).add(gateFor);
    } else {
      open.push({ row, type, gateFor, grace, time: Date.parse(instant), overdue: Date.parse(until) <= now,
        estimated: "estimated" in row.dataset, approximate_time: "dayOnly" in row.dataset });
    }
  });
  const featured = table.closest(".is-featured");
  // As in the list: what is due first at the latest, and a paper after its required first step.
  const next = open.filter((step) => !open.some((gate) => gate.gateFor === step.type) && !closed.has(step.type))
    .sort((a, b) => latestTime(a) - latestTime(b))[0];
  if (!featured || !next) return;
  const { row } = next;
  const left = next.time > now || next.overdue ? countdownText({ ...next, theirs: !next.grace }, now) : "now";  // a meeting under way
  row.classList.add("is-next");
  row.querySelector(".state").textContent = "Next";
  const line = featured.querySelector(".next");
  const node = document.createElement("span");
  node.textContent = left === "any day" ? "any day now" : left;
  line.append(`${row.querySelector("th").textContent}${registered.has(next.type) ? " (registered papers only)" : ""}: `, node, /^(any|now)/.test(left) ? "" : " left");
  line.hidden = false;
});

document.querySelectorAll("[data-copy-feed]").forEach((button) => {
  button.addEventListener("click", async () => {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(button.dataset.copyFeed);
      button.textContent = "Copied";
    } catch (error) {
      window.prompt("Copy this feed address:", button.dataset.copyFeed);
      return;
    }
    setTimeout(() => { button.textContent = label; }, 2000);
  });
});
