// The starred venues on one timeline (ADR-074): which deadlines fall before
// another venue's decision. Shown above the deadline list from two starred
// series on; it follows the stars, not the filters. Uses the date rules in
// logic.js and the rows, stars and tips of core.js and site.js.
const timelineBox = document.querySelector("#starred-timeline");
const timelineBody = timelineBox.querySelector("[data-timeline-body]");
const timelineKey = "venue-radar:timeline";
const TIMELINE_ROWS = 6;
const TIMELINE_PAD = 9;  // half a mark, so marks at either end stay inside
let timelineAll = false;

function timelineNode(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// The date as the list shows it, in the deadline's own offset.
function timelineDay(row, item) {
  const detail = [...row.querySelectorAll("[data-deadline-row]")].find((node) =>
    node.dataset.deadlineType === item.type && Date.parse(node.querySelector("time").dateTime) === item.time);
  const [month, day, year] = (detail ? detail.querySelector("time").textContent : decisionFormatter.format(item.time))
    .replace(",", "").split(" ");
  return { short: `${month.slice(0, 3)} ${day}`, full: `${month.slice(0, 3)} ${day}, ${year}` };
}

function timelineEntry(row, dates, now) {
  const marks = [
    ["first", dates.first, "First required step"],
    ["submission", dates.submission, "Submission due"],
    ["decision", dates.decision, "Decision"],
    ["conference", dates.conference, "Conference starts"],
  ].filter(([, item]) => item).map(([kind, item, name]) => {
    const day = timelineDay(row, item);
    // Our own paper date has passed: without its required first step nobody can submit any more.
    const passed = stepIsOver(item, now)
      || (kind === "submission" && item.time <= now && Boolean(dates.first) && stepIsOver(dates.first, now));
    const overdue = !passed && item.time <= now;  // our estimate has passed, not a published date
    const words = passed ? (kind === "submission" ? "Submission closed" : "First required step closed") : name;
    return { kind, time: item.time, passed, estimated: Boolean(item.estimated),
      label: overdue ? "any day" : `${item.estimated ? "~" : ""}${day.short}`,
      text: overdue ? `${words} any day now, estimated for ${day.full}` : `${words} ${day.full}${item.estimated ? " (estimated)" : ""}` };
  });
  return { id: row.dataset.edition, name: row.querySelector('td[data-label="Conference"] a').textContent.trim(), marks,
    sort: (dates.submission || dates.conference).time, undated: !dates.submission };
}

function timelineEntries(now) {
  const missing = [];
  const entries = [...starred].filter((slug) => seriesNames.has(slug)).flatMap((slug) => {
    const editions = deadlineGroups.filter((row) => row.dataset.seriesSlug === slug).map((row) => ({ row,
      dates: timelineDates(deadlineData.get(row), row.dataset.conferenceStart, row.dataset.confidence, now, submissionTypes, planBTypes) }));
    const chosen = timelineEditions(editions, now);
    if (!chosen.length) missing.push(seriesNames.get(slug));
    return chosen.map(({ row, dates }) => timelineEntry(row, dates, now));
  });
  entries.sort((a, b) => a.undated - b.undated || a.sort - b.sort || a.name.localeCompare(b.name));
  return { entries, missing: missing.sort((a, b) => a.localeCompare(b)) };
}

function timelineRow(entry, x, ticks) {
  const row = timelineNode("li", "tl-row");
  const link = timelineNode("a", "tl-name", entry.name);
  link.href = `#${entry.id}`;
  link.addEventListener("click", (event) => {
    // The same address twice fires no hashchange.
    if (location.hash !== link.hash) return;
    event.preventDefault();
    followHash();
  });
  const track = timelineNode("div", "tl-track");
  track.setAttribute("aria-hidden", "true");
  ticks.forEach((time) => {
    const line = timelineNode("i", "tl-line");
    line.style.left = `${x(time)}px`;
    track.append(line);
  });
  const shown = entry.marks.filter((mark) => !mark.passed);
  const from = entry.marks.find((mark) => mark.kind !== "conference");
  const to = entry.marks.find((mark) => mark.kind === "decision") || entry.marks.find((mark) => mark.kind === "submission");
  if (from && to && from !== to) {
    const bar = timelineNode("span", "tl-bar");
    const left = from.passed ? 0 : x(from.time);
    bar.style.left = `${left}px`;
    bar.style.width = `${x(to.time) - left}px`;
    track.append(bar);
  }
  shown.forEach((mark) => {
    const node = timelineNode("span", "tl-mark");
    node.dataset.kind = mark.kind;
    // Without the first step in time, only authors who took it can still submit.
    const closed = mark.kind === "submission" && entry.marks.find((other) => other.kind === "first" && other.passed);
    node.dataset.tip = closed ? `${closed.text}. ${mark.text}` : mark.text;
    node.dataset.tipSide = "above";
    if (mark.estimated) node.dataset.estimated = "";
    node.style.left = `${x(mark.time)}px`;
    track.append(node);
    if (mark.kind !== "first") {
      const label = timelineNode("span", "tl-label", mark.label);
      label.dataset.center = x(mark.time);
      track.append(label);
    }
  });
  row.append(link, track, timelineNode("span", "visually-hidden", `${entry.marks.map((mark) => mark.text).join(". ")}.`));
  return row;
}

function timelineLegend(entries) {
  const marks = entries.flatMap((entry) => entry.marks.filter((mark) => !mark.passed));
  const legend = timelineNode("p", "tl-legend");
  legend.setAttribute("aria-hidden", "true");
  [["submission", "Submission due"], ["first", "First required step"], ["decision", "Decision"], ["conference", "Conference starts"]]
    .filter(([kind]) => marks.some((mark) => mark.kind === kind)).forEach(([kind, name]) => {
      const sample = timelineNode("i", "tl-mark");
      sample.dataset.kind = kind;
      const item = timelineNode("span", "", "");
      item.append(sample, name);
      legend.append(item);
    });
  if (marks.some((mark) => mark.estimated)) {
    const sample = timelineNode("i", "tl-mark");
    sample.dataset.kind = "submission";
    sample.dataset.estimated = "";
    const item = timelineNode("span", "", "");
    item.append(sample, "~ Estimated");
    legend.append(item);
  }
  return legend;
}

function drawTimeline({ entries, missing }, start) {
  const visible = timelineAll ? entries : entries.slice(0, TIMELINE_ROWS);
  const list = timelineNode("ul", "tl-list");
  list.setAttribute("role", "list");
  const axis = timelineNode("div", "tl-axis");
  axis.setAttribute("aria-hidden", "true");
  const scale = timelineNode("div", "tl-track");
  axis.append(scale);
  const chart = timelineNode("div", "tl-chart");
  const guide = timelineNode("i", "tl-guide");
  guide.hidden = true;
  chart.append(axis, list, guide);
  timelineBody.replaceChildren(chart);
  const width = scale.clientWidth;
  const end = Math.max(start + 90 * DAY_MS, ...visible.flatMap((entry) => entry.marks.map((mark) => mark.time)));
  const x = (time) => Math.round((TIMELINE_PAD + Math.max(0, time - start) / (end - start) * (width - 2 * TIMELINE_PAD)) * 10) / 10;
  const ticks = monthTicks(start, end, width);
  scale.append(timelineNode("span", "tl-today", "Today"));
  let year = "";
  ticks.forEach((time) => {
    const left = x(time);
    if (left < 40) return;  // room for "Today"
    const [month, , nextYear] = decisionFormatter.format(time).replace(",", "").split(" ");
    const tick = timelineNode("span", "tl-tick");
    tick.style.left = `${left}px`;
    if (left < width - (nextYear === year ? 26 : 54)) {
      tick.textContent = nextYear === year ? month : `${month} ${nextYear}`;
      year = nextYear;
    }
    scale.append(tick);
  });
  list.append(...visible.map((entry) => timelineRow(entry, x, ticks)));
  // Measure every label first, then place them: one layout pass.
  const placed = [...list.querySelectorAll(".tl-track")].map((track) => {
    const labels = [...track.querySelectorAll(".tl-label")];
    return [labels, spreadLabels(labels.map((label) => Number(label.dataset.center)), labels.map((label) => label.offsetWidth), width)];
  });
  placed.forEach(([labels, lefts]) => labels.forEach((label, i) => { label.style.left = `${lefts[i]}px`; }));
  const foot = timelineNode("div", "tl-foot");
  foot.append(timelineLegend(visible));
  if (entries.length > TIMELINE_ROWS) {
    const more = actionButton(timelineAll ? "Show fewer" : `Show all ${entries.length}`, () => {
      timelineAll = !timelineAll;
      renderTimeline();
      timelineBody.querySelector(".tl-foot button").focus({ preventScroll: true });
    });
    foot.append(more);
  }
  if (missing.length) foot.append(timelineNode("p", "tl-missing", `No upcoming dates: ${missing.join(", ")}.`));
  timelineBody.append(foot);
}

function renderTimeline(now = Date.now()) {
  const data = starred.size > 1 ? timelineEntries(now) : { entries: [], missing: [] };
  timelineBox.hidden = !data.entries.length || data.entries.length + data.missing.length < 2;
  const width = timelineBox.hidden || !timelineBox.open ? 0 : timelineBody.clientWidth;
  if (!width) return;  // hidden, collapsed or on the other tab; the observer draws it later
  const start = Math.floor(now / DAY_MS) * DAY_MS;
  const key = JSON.stringify([start, width, timelineAll, data]);
  if (timelineBody.dataset.key === key) return;
  timelineBody.dataset.key = key;
  drawTimeline(data, start);
}

// Folded at first on phones, where it would push the list off the screen; the
// reader's own choice is remembered.
timelineBox.open = !phoneMap();
try {
  const saved = localStorage.getItem(timelineKey);
  if (saved) timelineBox.open = saved === "open";
} catch (error) { /* the default */ }
timelineBox.querySelector("summary").addEventListener("click", () => {
  // The click is handled before the panel changes state.
  try { localStorage.setItem(timelineKey, timelineBox.open ? "closed" : "open"); } catch (error) { /* not remembered */ }
});
// Pointing at a mark draws its date through every row, to compare venues.
timelineBody.addEventListener("pointerover", (event) => {
  const guide = timelineBody.querySelector(".tl-guide");
  const mark = event.target.closest(".tl-row .tl-mark");
  if (!guide) return;
  guide.hidden = !mark;
  if (!mark) return;
  const box = mark.getBoundingClientRect();
  guide.style.left = `${box.left + box.width / 2 - guide.parentElement.getBoundingClientRect().left}px`;
  guide.dataset.kind = mark.dataset.kind;
});
timelineBody.addEventListener("pointerleave", (event) => {
  if (event.pointerType === "touch") return;  // a tap keeps its line and tip
  const guide = timelineBody.querySelector(".tl-guide");
  if (guide) guide.hidden = true;
});
