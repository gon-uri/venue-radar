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

// Words match from their start, so "usa" does not find "causal". Longer words
// also match inside a word: "imaging" finds "neuroimaging".
function matchesTerm(haystack, term) {
  if (WHOLE_WORDS.has(term)) return haystack.includes(` ${term} `);
  const words = term.split(" ");
  const stemmed = [...words.slice(0, -1), searchStem(words[words.length - 1])].join(" ");
  return haystack.includes(` ${stemmed}`) || (words.length === 1 && stemmed.length >= 5 && haystack.includes(stemmed));
}

// A query as groups of alternatives: every group must match, by any of its terms.
function parseSearch(value) {
  let rest = ` ${normalizeSearch(value)} `;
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

// Estimated dates are proxies, so they get one coarse unit instead of a
// spuriously exact "616d 14h" (ADR-044).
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
// A passed paper estimate ends with its required first step: nobody new can submit it
// any more. steps: all deadlines of the venue.
function isPassed(step, steps, now) {
  return stepIsOver(step, now)
    || (step.time <= now && steps.some((gate) => gate.gate_for && gate.gate_for === step.type && stepIsOver(gate, now)));
}

// When a step is due at the latest as far as we know: the end of those days
// once the estimated day has passed. The list is sorted by this date.
function latestTime(step) {
  return step ? step.time + (step.overdue ? graceMs(step) : 0) : Infinity;
}

function coarseRemaining(diff) {
  const days = Math.floor(diff / DAY_MS);
  if (days < 1) return plural(Math.max(1, Math.round(diff / HOUR_MS)), "hour");
  if (days < 14) return plural(days, "day");
  if (days < 56) return plural(Math.round(days / 7), "week");
  if (days < 730) return plural(Math.round(days / 30.44), "month");
  return plural(Math.round(days / 365.25), "year");
}

// Exact countdowns: "2d 5h", then "5h 20m" on the last day, "43 min" in the
// last hour. Estimated deadlines use coarseRemaining.
function formatRemaining(deadline, now, estimated = false) {
  const diff = Math.max(0, deadline - now);
  if (estimated) return coarseRemaining(diff);
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return minutes > 0 ? `${minutes} min` : "<1 min";
}

// The visible countdown; "~" marks an estimate or an unannounced cutoff hour.
function countdownText(deadline, now, estimated = false, approximateTime = false) {
  return `${estimated || approximateTime ? "~" : ""}${formatRemaining(deadline, now, estimated)}`;
}

// Presentation-only urgency for the countdown colour (ADR-057): "final" under
// 48 hours, "soon" under 7 days, otherwise "calm". Estimated deadlines stay calm.
function urgencyLevel(deadline, now, estimated = false) {
  const diff = deadline - now;
  if (estimated || !Number.isFinite(diff) || diff <= 0) return "calm";
  if (diff < 2 * DAY_MS) return "final";
  return diff < 7 * DAY_MS ? "soon" : "calm";
}

// Presentation-only horizon bar (ADR-059): the share of a 90-day window that
// is still left before the deadline, clamped to 0..1.
const HORIZON_DAYS = 90;
function horizonFraction(deadline, now) {
  const diff = deadline - now;
  if (!Number.isFinite(diff) || diff <= 0) return 0;
  return Math.min(1, diff / (HORIZON_DAYS * DAY_MS));
}

// Screen-reader text for a countdown, e.g. "4 days 14 hours left" or
// "about 3 weeks left, estimated".
function describeRemaining(deadline, now, estimated = false, approximateTime = false) {
  const diff = Math.max(0, deadline - now);
  const days = Math.floor(diff / DAY_MS);
  const hours = Math.floor((diff % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((diff % HOUR_MS) / MINUTE_MS);
  const amount = estimated ? coarseRemaining(diff)
    : days > 0 ? `${plural(days, "day")} ${plural(hours, "hour")}`
    : hours > 0 ? `${plural(hours, "hour")} ${plural(minutes, "minute")}`
    : minutes > 0 ? plural(minutes, "minute") : "less than a minute";
  return `${estimated ? "about " : ""}${amount} left${approximateTime ? ", exact hour unannounced" : ""}${estimated ? ", estimated" : ""}`;
}

const utcFormatter = new Intl.DateTimeFormat("en", {
  month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
  hourCycle: "h23", timeZone: "UTC",
});
const localFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  timeZoneName: "short",
});

function describeInstant(time) {
  return `${utcFormatter.format(time)} UTC (your time: ${localFormatter.format(time)})`;
}

// ADR-073: a row's tag names only what differs from "confirmed date, opening
// not verified". The opened row states both facts for every open route.
function openingDay(time) {
  return new Intl.DateTimeFormat("en", { month: "short", day: "numeric" }).format(time);
}
function submissionTag(state) {
  if (state.kind === "estimated") return "Estimated";
  if (state.kind === "open") return "Open now";
  if (state.kind === "scheduled") return `Opens ${openingDay(Date.parse(state.action.opens_at))}`;
  return state.kind === "unknown" ? "Deadline unannounced" : "";
}
function submissionFacts(state) {
  if (!state.action) return [];
  const site = state.kind === "open" ? "open"
    : state.kind === "scheduled" ? `opens ${openingDay(Date.parse(state.action.opens_at))}` : "opening not verified";
  return [["Deadline", state.kind === "estimated" ? "estimated" : "confirmed"], ["Submission site", site]];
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
  const submissions = details.filter((deadline) =>
    types.has(deadline.type) && !deadline.gate_for
  );
  const opportunities = submissions.flatMap((deadline) => {
    const gates = details.filter((item) => item.gate_for === deadline.type);
    if ([deadline, ...gates].some((step) => stepIsOver(step, now))) return [];
    const step = gates.sort((a, b) => a.time - b.time)[0] || deadline;
    return [{ ...step, estimated: deadline.estimated || gates.some((gate) => gate.estimated), overdue: step.time <= now }];
  }).sort((a, b) => latestTime(a) - latestTime(b));  // a passed estimate never hides a track that is due sooner
  const action = opportunities[0];
  if (action) {
    const { estimated, overdue } = action;
    const opensAt = Date.parse(action.opens_at);
    const scheduled = opensAt > now;
    const open = !scheduled && (opensAt <= now ||
      (action.open_observed_on && Date.parse(`${action.open_observed_on}T00:00:00Z`) <= now));
    return {
      kind: estimated ? "estimated" : open ? "open" : scheduled ? "scheduled" : "opportunity",
      description: overdue ? "Our estimated date has passed, but the organizers had not published one when we last checked."
        : estimated ? "Submission timing or eligibility is estimated; check the organizer's call."
        : open ? "Opening evidence is recorded for this submission step."
        : scheduled ? `This submission step opens ${describeInstant(opensAt)}; the countdown targets its deadline.`
        : "A submission deadline is confirmed, but opening information has not been verified.",
      action,
      milestone: action,
    };
  }
  if (submissions.length === 0) {
    return { kind: "unknown", milestone: scheduleMilestone };
  }
  return {
    kind: "closed",
    milestone: scheduleMilestone,
  };
}

// What is left of a schedule for a paper that is free from a given time on: a
// route goes with its required first step, whichever closes first (ADR-064).
function routesAfter(details, time, types) {
  const gone = new Set(details.filter((route) => types.has(route.type) && !route.gate_for
    && details.some((step) => (step === route || step.gate_for === route.type) && step.time <= time))
    .map((route) => route.type));
  return details.filter((step) => !gone.has(step.type) && !gone.has(step.gate_for));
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
  const closed = new Set();  // papers whose required first step is over
  table.querySelectorAll("tr[data-instant]").forEach((row) => {
    const { type, gateFor, instant, until } = row.dataset;
    const grace = Number(row.dataset.grace);
    if (stepIsOver({ time: Date.parse(until), grace }, now)) {
      row.classList.add("is-passed");
      row.querySelector(".state").textContent = "Passed";
      closed.add(gateFor);
    } else {
      open.push({ row, type, gateFor, grace, time: Date.parse(instant), overdue: Date.parse(until) <= now });
    }
  });
  const featured = table.closest(".is-featured");
  // As in the list: what is due first at the latest, and a paper after its required first step.
  const next = open.filter((step) => !open.some((gate) => gate.gateFor === step.type) && !(step.overdue && closed.has(step.type)))
    .sort((a, b) => latestTime(a) - latestTime(b))[0];
  if (!featured || !next) return;
  const { row, overdue, time } = next;
  const left = overdue ? "any day now" : time <= now ? "now" : countdownText(time, now, "estimated" in row.dataset, "dayOnly" in row.dataset);
  row.classList.add("is-next");
  row.querySelector(".state").textContent = "Next";
  const line = featured.querySelector(".next");
  const node = document.createElement("span");
  node.textContent = left;
  line.append(`${row.querySelector("th").textContent}: `, node, time <= now ? "" : " left");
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
