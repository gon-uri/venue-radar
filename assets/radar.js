// The radar above the list (ADR-083): when every call closes. Its rows are the eight
// fields, the topics of the one chosen field, or the starred venues with their whole
// path. The rows are filters with the numbers of the filters; the marks lead to the
// venues. Everything it shows stands in the list too, so the drawing is hidden from
// screen readers. plot.js says where things stand; core.js calls renderRadar once per pass.
const radar = document.querySelector("#radar");
const radarRows = radar.querySelector("[data-radar-rows]");
const radarDay = radar.querySelector("[data-radar-day]");
const radarCanvas = radar.querySelector("svg");
const radarLayers = Object.fromEntries([...radar.querySelectorAll("[data-layer]")].map((node) => [node.dataset.layer, node]));
const radarFields = [...radarRows.children];
const MOST_PATHS = 14;  // more starred venues than this stay in the list
const JUST_CLOSED_DAYS = 14;  // venues that close so shortly before the chosen day are named
let scene = null;  // what the radar shows: { mode, rows, calls, view }
let room = null;   // how large it is: measured when that changes, so a press on a filter costs no layout
let plot = null;   // where its marks stand, and which of them answer the pointer

// ---- Drawing. One node per key, touched only where it changes.
function drawLayer(name, tag, items) {
  const layer = radarLayers[name];
  const before = layer.nodes || new Map();
  layer.nodes = new Map(items.map(({ key, text, ...attributes }) => {
    const node = before.get(key) || layer.appendChild(document.createElementNS("http://www.w3.org/2000/svg", tag));
    before.delete(key);
    Object.entries(attributes).forEach(([attribute, value]) => {
      const own = typeof value === "number" ? String(tenth(value)) : value;
      if (node.getAttribute(attribute) !== own) node.setAttribute(attribute, own);
    });
    if (text !== undefined && node.textContent !== text) node.textContent = text;
    return [key, node];
  }));
  before.forEach((node) => node.remove());
}
const shapes = {
  circle: (x, y, r) => `M${tenth(x - r)},${tenth(y)}a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0Z`,
  diamond: (x, y, r) => `M${tenth(x - r)},${tenth(y)}l${r},${-r}l${r},${r}l${-r},${r}Z`,
  square: (x, y, r) => `M${tenth(x - r)},${tenth(y - r)}h${2 * r}v${2 * r}h${-2 * r}Z`,
};
const classes = (...names) => names.filter(Boolean).join(" ");

// The styles set every size in the reader's letters, so names grow with their text.
// unit: how much larger than usual the letters are.
const radarKeys = Object.fromEntries([...radar.querySelectorAll("[data-key-for]")].map((list) => [list.dataset.keyFor, list]));
const radarPen = document.createElement("canvas").getContext("2d");
const textWidths = new Map();
function textWidth(kind, text) {
  const id = `${kind}|${text}`;
  if (!textWidths.has(id)) {
    radarPen.font = room.fonts[kind];
    textWidths.set(id, radarPen.measureText(text).width);
  }
  return textWidths.get(id);
}
function measureRadar() {
  textWidths.clear();
  room = null;
  if (!radar.clientWidth) return;  // the other tab, or a phone without starred venues
  const font = (node) => { const { fontWeight, fontSize, fontFamily } = getComputedStyle(node); return `${fontWeight} ${fontSize} ${fontFamily}`; };
  const fonts = { names: font(radarLayers.names), ticks: font(radarLayers.ticks), day: font(radarDay) };
  const unit = parseFloat(getComputedStyle(radarLayers.names).fontSize) / 12;
  const key = Object.values(radarKeys).find((list) => list.offsetWidth);
  const top = radarRows.offsetTop;
  const radius = sourceRadius(radarRows.offsetWidth, radarRows.offsetHeight, unit);
  radar.style.setProperty("--radius", `${radius}px`);
  room = { width: radar.clientWidth, height: radar.clientHeight, source: radarRows.offsetWidth, radius, top, bottom: top + radarRows.offsetHeight, unit, fonts,
    margin: (key ? 92 : 14) * unit, key: key ? [key.offsetLeft - 4, 0, radar.clientWidth, key.offsetTop + key.offsetHeight] : null };
}

// ---- The rows
const venueName = (row) => row.querySelector("td a").textContent.trim();
const shortName = (row) => venueName(row).replace(/ 20\d\d( \(.*\))?$/, "");
function radarButton(key, label, title, year) {
  const button = document.createElement("button");
  button.type = "button";
  button.dataset.row = key;
  button.title = title;
  const name = part("radar-name", label);
  if (year) name.append(part("radar-year", year));
  button.append(name);
  return button;
}
function numberOf(button) {
  if (!button.place) {
    button.place = venueNumber("radar-n");
    button.append(button.place.node);
  }
  return button.place;
}

// Every chosen field keeps its row; a single one opens into its topics.
function openedField() {
  const chosen = topicFields.filter(([field]) => field.checked || field.indeterminate);
  return chosen.length === 1 ? chosen[0] : null;
}
function radarScene(context, now) {
  const paths = comparedPaths(context, now);
  if (paths) return { mode: "paths", rows: paths.slice(0, MOST_PATHS).map((path) => ({ key: path.id, label: path.name, path })), more: paths.length - MOST_PATHS };
  const opened = openedField();
  if (!opened) return { mode: "fields", rows: topicFields.map(([field]) => ({ key: field.dataset.familyToggle, input: field })) };
  const [field, topics] = opened;
  return { mode: field.dataset.familyToggle, field, rows: topics.map((topic) => ({ key: topic.value, input: topic, label: topic.dataset.short || topicNames.get(topic.value) })) };
}
function renderRows({ mode, field, rows }) {
  const key = [mode, ...rows.map((row) => row.key)].join("|");
  if (radarRows.dataset.key !== key) {
    radarRows.dataset.key = key;
    const held = radarRows.contains(document.activeElement);
    const last = document.activeElement?.dataset?.row;
    radarRows.replaceChildren(...(mode === "fields" ? radarFields : rows.map(({ key: id, label, path }) => {
      if (!path) return radarButton(id, label, topicNames.get(id));
      const alone = rows.filter((other) => other.path.row.dataset.seriesSlug === path.row.dataset.seriesSlug).length === 1;
      const [, name, year] = alone && label.match(/^(.*)( 20\d\d)$/) || [, label, ""];  // a phone has no room for the year
      return radarButton(id, name, label, year);
    })));
    radarRows.setAttribute("aria-label", field ? `Topics of ${fieldNames.get(mode)}` : mode === "paths" ? "Venues and their dates" : "Fields");
    if (field) radarRows.append(Object.assign(radarButton("", "All fields", ""), { className: "radar-back" }));
    // The focus goes into the field just opened, and back to its row when it closes.
    if (held) (radarRows.querySelector(`[data-row="${CSS.escape(last || radarRows.dataset.field || "")}"]`) || radarRows.firstElementChild).focus({ preventScroll: true });
    radarRows.dataset.field = field?.dataset.familyToggle || "";
  }
  const whole = field && rows.every(({ input }) => input.checked);
  rows.forEach(({ input, path }, index) => {
    const button = radarRows.children[index];
    if (path) {
      button.setAttribute("aria-label", `${path.name}: ${path.marks.map((mark) => mark.text).join(". ")}. Open its row`);
      return;
    }
    const { count, empty } = facetCounts.get(input);
    setVenueNumber(numberOf(button), count);
    button.classList.toggle("is-zero", empty);
    button.setAttribute("aria-pressed", whole ? "false" : input.indeterminate ? "mixed" : String(input.checked));
  });
}

// In an opened field all topics count until one is pressed; then the pressed ones do.
function pressTopic(input) {
  const own = topicInputs.filter((topic) => topic.dataset.topicFamily === input.dataset.topicFamily);
  if (own.every((topic) => topic.checked)) own.forEach((topic) => { topic.checked = topic === input; });
  else input.checked = !input.checked;
  if (!own.some((topic) => topic.checked)) own.forEach((topic) => { topic.checked = true; });
  input.dispatchEvent(new Event("change", { bubbles: true }));
}
radarRows.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.className === "radar-back") {
    Object.assign(scene.field, { checked: false, indeterminate: false });
    scene.field.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const { input, path } = scene.rows.find((row) => row.key === button.dataset.row);
  if (path) goToVenue(path.row);
  else if (scene.field) pressTopic(input);
  else pressChip(input);
});

// ---- The calls: one venue with the day of its next step, in every row it belongs to
const RANK_LEVEL = { "A*": 2, A: 1 };
const RANK_WEIGHT = { "A*": 30, A: 14, B: 5 };
const SIZE_WEIGHT = { xxl: 12, xl: 9, l: 5, m: 2 };
function radarCalls({ mode, field, rows }, context, now) {
  const pressed = rows.filter(({ input }) => input.checked || input.indeterminate);
  const all = !pressed.length || (field && pressed.length === rows.length);
  const belongs = (cache) => rows.flatMap(({ key, input }, index) => {
    const own = mode === "fields" ? cache.families.has(key)
      || (wideField && input.checked && topicFields.find(([parent]) => parent === input)[1].some((topic) => cache.topics.has(topic.value))) : cache.topics.has(key);
    return own ? [{ index, on: all || pressed.includes(rows[index]) }] : [];
  });
  return deadlineGroups.flatMap((row) => {
    const state = stateByRow.get(row);
    if (!state?.action || state.kind === "past") return [];
    const places = belongs(rowCache.get(row));
    if (!places.length) return [];
    const listed = listedKinds.includes(state.kind) && !row.hidden;
    const step = state.kind === "early" ? state.last : state.action;
    const mine = starred.has(row.dataset.seriesSlug);
    const { icore, size } = row.dataset;
    const soon = urgencyLevel(step.time, now, step.estimated) !== "calm";
    // Topics of two fields also find venues that are centred elsewhere; those keep their own rows.
    const elsewhere = !places.some(({ on }) => on);
    return [{
      row, step, listed, mine, soon,
      places: places.map(({ index, on }) => ({ index, on: listed && (on || elsewhere) })).sort((a, b) => b.on - a.on),
      registered: state.kind === "registered",
      justClosed: state.kind === "early" && ask.from - step.time < JUST_CLOSED_DAYS * DAY_MS && rowMatchesFilters(row, { ...context, within: 0 }),
      level: mine ? 3 : RANK_LEVEL[icore] || 0,
      weight: (mine ? 100 : 0) + (soon ? 60 : 0) + (RANK_WEIGHT[icore] || 0) + (SIZE_WEIGHT[size] || 0),
    }];
  });
}

// ---- The paths: starred venues, or those of a shared list, with the other filters. A
// closed venue stays while its decision is ahead.
function comparedPaths(context, now) {
  if (!context.starredOnly && focus?.kind !== "list") return null;
  const bySeries = new Map();
  deadlineGroups.forEach((row) => {
    const details = deadlineData.get(row) || [];
    if (!baseMatchByRow.get(row) || (ask && !listedKinds.includes(stateByRow.get(row).kind))) return;
    const dates = venuePath(ask?.day ? routesFor(details, ask, ask.types) : details, row.dataset.conferenceStart, row.dataset.confidence, now, ask?.types || submissionTypes, paperTypes);
    bySeries.set(row.dataset.seriesSlug, [...(bySeries.get(row.dataset.seriesSlug) || []), { row, dates }]);
  });
  const paths = [...bySeries.values()].flatMap((editions) => comparedEditions(editions, now)).map(({ row, dates }) => venueMarks(row, dates, now));
  // What comes next for each venue, in the order of time; without a known deadline, last.
  const next = ({ marks }) => marks.find(({ passed }) => !passed).time;
  return paths.length ? paths.sort((a, b) => (a.marks.length === 1) - (b.marks.length === 1) || next(a) - next(b) || a.name.localeCompare(b.name)) : null;
}
function venueMarks(row, dates, now) {
  const marks = [
    ["first", dates.first, "First required step"],
    ["submission", dates.submission, "Submission due"],
    ["decision", dates.decision, "Decision"],
    ["conference", dates.conference, "Conference starts"],
  ].filter(([, step]) => step).map(([kind, step, name]) => {
    const day = officialDay(step);
    const passed = isPassed(step, deadlineData.get(row) || [], now);
    const overdue = !passed && step.time <= now;  // our estimate has passed, not a published date
    const words = passed ? (kind === "submission" ? "Submission closed" : "First required step closed") : name;
    return { kind, time: step.time, passed, estimated: Boolean(step.estimated),
      soon: ["first", "submission"].includes(kind) && !passed && urgencyLevel(step.time, now, step.estimated) !== "calm",
      label: overdue ? "any day" : `${step.estimated ? "~" : ""}${shortDay.format(day)}`,
      text: overdue ? `${words} any day now, estimated for ${fullDay.format(day)}` : `${words} ${fullDay.format(day)}${step.estimated ? " (estimated)" : ""}` };
  });
  return { id: row.dataset.edition, row, name: venueName(row), marks };
}

function renderRadar(context, now = Date.now()) {
  const next = radarScene(context, now);
  const lead = ask?.from ? (ask.from - now) / DAY_MS : 0;
  const longest = next.mode === "paths" ? Math.max(...next.rows.map(({ path }) => path.marks.at(-1).time - now)) / DAY_MS + 7 : 0;
  scene = { ...next, now, view: radarView(next.mode === "paths" ? 0 : withinDays, lead, longest),
    calls: next.mode === "paths" ? [] : radarCalls(next, context, now) };
  const registered = scene.calls.some((call) => call.listed && call.registered);
  const shape = [scene.mode === "paths", Boolean(scene.field), scene.rows.length, registered].join("|");
  if (radar.dataset.shape !== shape) {
    radar.dataset.shape = shape;
    radar.classList.toggle("is-paths", scene.mode === "paths");
    radar.classList.toggle("is-topics", Boolean(scene.field));
    radar.style.setProperty("--count", String(scene.rows.length));
    radarKeys.calls.querySelector("[data-key-registered]").hidden = !registered;
    renderRows(scene);
    measureRadar();
  } else {
    renderRows(scene);
  }
  drawRadar();
}
// ---- The picture
function drawRadar() {
  if (!scene || !room) return;
  const held = hot;
  pointAt(null);
  const { now, view, rows, mode } = scene;
  const frame = radarFrame(room, view, now);
  plot = { frame, unit: room.unit, width: room.width, height: room.height, targets: [] };
  drawLayer("lines", "line", rows.map((row, index) => {
    const y = frame.row(index, rows.length);
    return { key: index, x1: frame.bend(frame.source, y), x2: room.width, y1: y, y2: y };
  }));
  drawDay();
  if (mode === "paths") drawPaths(); else drawCalls();
  drawAxis();
  if (held) pointAgain(held);
}

// The chosen day, or the decision of a Plan B: what lies before it steps back.
function drawDay() {
  const plan = planB();
  const day = ask?.from ? (plan ? plan.decision.time : ask.from) : null;
  const at = day && plot.frame.apex(day);
  drawLayer("veil", "path", day ? [{ key: "veil", d: plot.frame.sector(plot.frame.source, at) }] : []);
  drawLayer("day", "path", day ? [{ key: "day", d: plot.frame.arc(at) }] : []);
  radarDay.hidden = !day;
  if (!day) return;
  const text = plan ? `${plan.title.replace(/ \d{4}.*$/, "")} decides ${plan.decision.estimated ? "~" : ""}${dayWords(officialDay(plan.decision), scene.now)}` : `Ready ${dayWords(ask.day, scene.now)}`;
  setText(radarDay, text);
  const half = textWidth("day", text) / 2 + 9 * plot.unit;
  const edge = plot.frame.bend(plot.frame.source, plot.frame.bottom) + 4;
  plot.day = { x: Math.min(plot.width - half - 4, Math.max(edge + half, plot.frame.bend(at, plot.frame.bottom))), width: 2 * half, first: true };
  radarDay.style.left = `${tenth(plot.day.x)}px`;
}

function drawAxis() {
  const { frame, unit, width, height, day } = plot;
  const ticks = radarTicks(scene.now, scene.view).map((tick) => ({ ...tick, at: frame.apex(tick.time) }));
  drawLayer("rings", "path", ticks.map(({ time, year, at }) => ({ key: time, class: classes(year && "is-year"), d: frame.arc(at) })));
  const beyond = scene.calls.filter(({ step, listed }) => listed && step.time > scene.now + scene.view.range * DAY_MS).length;
  const more = scene.more > 0 ? `+${scene.more} more` : beyond ? `+${beyond} later` : "";
  const label = (text, x, extra) => ({ text, x, width: textWidth("ticks", text), ...extra });
  const today = label("Today", 0, { first: true });
  today.x = frame.bend(frame.source, frame.bottom) + 10 * unit + today.width / 2;
  const later = more && label(more, 0, { first: true });
  if (later) later.x = width - 10 * unit - later.width / 2;
  const labels = [day, later, today, ...ticks.map((tick) => label(tick.label, frame.bend(tick.at, frame.bottom), { first: tick.year, key: tick.time }))].filter(Boolean);
  const fitting = fitLabels(labels, frame.bend(frame.source, frame.bottom), width - 4, 8 * unit);
  drawLayer("ticks", "text", labels.filter((item) => item.text && fitting.has(item)).map((item) => ({
    key: item.key || item.text, class: classes(item.first && item !== later && "is-strong"), x: item.x, y: height - 6 * unit, "text-anchor": "middle", text: item.text })));
}

function drawCalls() {
  const { frame, unit } = plot;
  const { calls, rows, now, view } = scene;
  const dots = calls.filter(({ step }) => step.time <= now + view.range * DAY_MS).flatMap((call) =>
    call.places.map(({ index, on }) => ({ call, index, on, at: Math.max(frame.source + 6 * unit, frame.apex(call.step.time)), level: call.level, shift: 0 })));
  rows.forEach((row, index) => {
    const own = dots.filter((dot) => dot.on && dot.index === index).sort((a, b) => a.at - b.at);
    leanApart(own.map(({ at }) => at), 8 * unit, 3.4 * unit).forEach((shift, place) => { own[place].shift = shift; });
  });
  dots.forEach((dot) => {
    dot.y = frame.row(dot.index, rows.length) + dot.shift;
    dot.x = frame.bend(dot.at, dot.y);
    dot.key = `${dot.call.row.dataset.edition}|${rows[dot.index].key}`;
  });
  const seen = dots.filter((dot) => dot.on || dot.call.justClosed);
  const own = new Map();
  seen.forEach((dot) => own.set(dot.call, [...(own.get(dot.call) || []), dot]));
  const named = [...own].sort(([a], [b]) => b.weight - a.weight);
  const names = [...named.filter(([call]) => call.listed), ...named.filter(([call]) => call.justClosed)]
    .map(([call, marks]) => ({ marks, text: `${call.mine ? "★ " : ""}${shortName(call.row)}`, leftOnly: call.justClosed }))
    .map((name) => ({ ...name, width: textWidth("names", name.text) }));
  const { places, behind } = placeNames(names, seen, { frame, unit, key: room.key });
  const weeks = dots.filter(({ on, call }) => on && call.step.estimated);
  drawLayer("weeks", "line", weeks.map((dot) => {
    const at = (time) => frame.bend(Math.max(frame.source + 4 * unit, frame.apex(time)), dot.y);
    return { key: dot.key, x1: at(dot.call.step.time - WINDOW_BEFORE_DAYS * DAY_MS), x2: at(dot.call.step.time + graceMs(dot.call.step)), y1: dot.y, y2: dot.y };
  }));
  drawLayer("dots", "circle", dots.map((dot) => ({ key: dot.key, cx: dot.x, cy: dot.y, r: (dot.on ? dot.call.mine ? 4.8 : 4 : 1.9) * unit,
    class: dot.on ? classes(dot.call.step.estimated && "is-estimate", dot.call.soon && "is-soon", dot.call.registered && "is-registered", behind.has(dot) && "is-behind")
      : classes("is-off", dot.call.justClosed && "is-near") })));
  drawLayer("names", "text", names.map(({ marks, text }) => ({ text, mark: marks.find((mark) => places.has(mark)) })).filter(({ mark }) => mark).map(({ mark, text }) => {
    const { x, y, anchor } = places.get(mark);
    return { key: mark.call.row.dataset.edition, x, y, "text-anchor": anchor, class: classes(mark.call.justClosed && "is-off"), text };
  }));
  drawLayer("marks", "path", []);
  drawLayer("bars", "line", []);
  plot.targets = dots.filter((dot) => dot.on).map((dot) => ({ ...dot, row: dot.call.row, node: radarLayers.dots.nodes.get(dot.key) }));
}

// A path: the steps of the author, the decision and the meeting in one line. Returns its
// marks with their places; passed steps lie before today.
function pathPlaces(marks, y) {
  const { frame } = plot;
  return marks.map((mark) => ({ ...mark, y, x: mark.passed ? frame.bend(frame.source, y) : Math.min(plot.width - 8, frame.bend(Math.max(frame.source + 6 * plot.unit, frame.apex(mark.time)), y)) }));
}
function pathBars(id, places) {
  const own = places.find(({ kind }) => kind !== "conference");
  const due = places.findLast(({ kind }) => kind === "submission");
  const decision = places.find(({ kind }) => kind === "decision");
  const meeting = places.at(-1);
  const line = (name, from, to) => (from && to ? [{ key: `${id}|${name}`, class: `is-${name}`, x1: from.x, x2: to.x, y1: from.y, y2: to.y }] : []);
  return [...(decision ? line("review", own, decision) : own !== due ? line("review", own, due) : []), ...line("rest", decision || due, meeting)];
}
const pathShape = { first: "circle", submission: "circle", decision: "diamond", conference: "square" };
function pathMark(id, mark, places) {
  // The next step is the largest mark; a paper after its first step is a smaller one.
  const later = mark.kind === "submission" && places.some(({ kind, passed }) => kind === "first" && !passed);
  const size = { circle: later ? 3 : 4.8, diamond: 5.4, square: 4 }[pathShape[mark.kind]] * plot.unit;
  return { key: `${id}|${mark.kind}`, class: classes(`is-${mark.kind}`, mark.estimated && "is-estimate", mark.soon && "is-soon"), d: shapes[pathShape[mark.kind]](mark.x, mark.y, tenth(size)) };
}

// Where the texts of a row end: before the key, if it is as low as their upper edge.
const rowEnd = (y, above) => (room.key && y - above * plot.unit < room.key[3] ? room.key[0] : plot.width - 4);

function drawPaths() {
  const { frame, unit } = plot;
  const all = scene.rows.map(({ path }, index) => ({ path, places: pathPlaces(path.marks, frame.row(index, scene.rows.length)) }));
  ["weeks", "dots"].forEach((layer) => drawLayer(layer, "line", []));
  drawLayer("bars", "line", all.flatMap(({ path, places }) => pathBars(path.id, places)));
  drawLayer("marks", "path", all.flatMap(({ path, places }) => places.filter(({ passed }) => !passed).map((mark) => pathMark(path.id, mark, places))));
  drawLayer("names", "text", all.flatMap(({ path, places }) => {
    const { y } = places[0];
    const labels = places.filter(({ passed }) => !passed).map(({ kind, x, label }) => ({ kind, x, texts: [label] }));
    // Two steps close together share one label, in the order of their marks: "Jan 14, 22",
    // or only the first of them, which comes next.
    const [first, second] = labels;
    if (second?.kind === "submission" && second.x - first.x <= textWidth("names", first.texts[0]) + 18 * unit) {
      const [one, two] = [first.texts[0], second.texts[0]];
      const [month, day] = two.split(" ");
      const texts = one === two ? [one] : [`${one}, ${one.startsWith(month) ? day : two}`, one];
      labels.splice(0, 2, { ...second, from: first.x, texts });
    }
    const spots = placeDates(labels.map(({ texts, ...label }) => ({ ...label, widths: texts.map((text) => textWidth("names", text)) })), frame.bend(frame.source, y), rowEnd(y, 9), unit);
    return labels.map(({ kind, texts }, index) => ({ key: `${path.id}|${kind}`, texts, spot: spots[index] })).filter(({ spot }) => spot)
      .map(({ key, texts, spot }) => ({ key, x: spot.x, y: y + 4.2 * unit, "text-anchor": spot.anchor, text: texts[spot.which] }));
  }));
  plot.targets = all.flatMap(({ path, places }) => places.filter(({ passed }) => !passed).map((mark) =>
    ({ ...mark, row: path.row, path, node: radarLayers.marks.nodes.get(`${path.id}|${mark.kind}`) })));
}

// ---- Pointing. A mark names its venue and shows the way ahead; a row of the list does
// the same. Among starred venues, the date is drawn through every row.
let hot = null;
function pointAt(target) {
  if (hot === target) return;
  hot?.nodes?.forEach((node) => node.classList.remove("is-hot"));
  hot = target;
  radar.classList.toggle("has-path", Boolean(target?.call));
  drawLayer("guide", "path", target && !target.call ? [{ key: "guide", d: plot.frame.arc(plot.frame.apex(target.time)) }] : []);
  if (!target?.call) {
    ["wayBars", "wayMarks", "wayNames"].forEach((layer) => drawLayer(layer, "path", []));
    return;
  }
  const { row, call, x, y } = target;
  const { unit, frame } = plot;
  const own = plot.targets.filter((other) => other.call === call);
  const standing = radarLayers.names.nodes.get(row.dataset.edition);
  target.nodes = [...own.map(({ node }) => node), ...(standing ? [standing] : [])];
  target.nodes.forEach((node) => node.classList.add("is-hot"));
  const details = deadlineData.get(row);
  const submission = details.find((item) => item.type === call.step.gate_for) || call.step;
  const { marks } = venueMarks(row, pathOf(details, submission, row.dataset.conferenceStart, row.dataset.confidence), scene.now);
  const places = pathPlaces(marks.filter(({ passed }) => !passed), y);
  places[0].x = x;
  // The venue's name, where it has none yet, and the dates of what follows.
  const text = standing?.textContent || shortName(row);
  const size = textWidth("names", text);
  const edge = frame.bend(frame.source, y) + 4;
  const beside = x - 8 * unit - size >= edge;
  const name = standing ? { x: Number(standing.getAttribute("x")), y: Number(standing.getAttribute("y")), anchor: standing.getAttribute("text-anchor") }
    : beside ? { x: x - 8 * unit, y: y + 4.2 * unit, anchor: "end" } : { x: x - 3 * unit, y: y < 24 * unit ? y + 16.5 * unit : y - 8.5 * unit, anchor: "start" };
  const left = name.anchor === "end" ? name.x - size : name.x;
  const city = (row.querySelector(".where")?.textContent || "").split(",")[0];
  const word = { submission: "Paper", decision: "Decision", conference: /^No place|^$/.test(city) ? "Meeting" : city };
  const say = (mark) => `${word[mark.kind]} ${mark.label}`;
  const beyond = (mark) => mark.time > scene.now + scene.view.range * DAY_MS;
  const near = places.slice(1).filter((mark) => !beyond(mark));
  const far = places.slice(1).filter(beyond);
  const dates = [...(far.length ? [{ key: "far", far: true, text: far.map(say).join(" · ") }] : []), ...near.map((mark) => ({ key: mark.kind, x: mark.x, text: say(mark) }))]
    .map((date) => ({ ...date, width: textWidth("names", date.text) }));
  const spots = placeWay(dates, [
    [left - 4 * unit, name.y - 10 * unit, left + size + 4 * unit, name.y + 3 * unit],
    ...[places[0], ...near].map((mark) => [mark.x - 7 * unit, y - 6 * unit, mark.x + 7 * unit, y + 6 * unit]),
    [x - 130 * unit, ...(isHigh(target) ? [-plot.height, x + 130 * unit, y - 9 * unit] : [y + 9 * unit, x + 130 * unit, plot.height])],  // the tip
  ], { y, from: edge, to: rowEnd(y, 20) - 4 * unit, bottom: frame.bottom }, unit);
  target.untold = dates.filter((_, index) => !spots[index]).map(({ text: words }) => words);  // the tip says them
  // Without a mark of its own, what comes later begins where its text stands.
  const later = far.length && spots[0];
  far.forEach((mark) => { mark.x = later && later.y === y + 4.2 * unit ? later.left - 6 * unit : rowEnd(y, 20) - 4 * unit; });
  const twins = own.length > 1 ? [{ key: "twins", class: "is-twins", d: frame.arc(target.at, Math.min(...own.map((dot) => dot.y)), Math.max(...own.map((dot) => dot.y))) }] : [];
  drawLayer("wayBars", "path", [...twins, ...pathBars("way", places).map(({ key, class: name, x1, x2, y1 }) => ({ key, class: name, d: `M${tenth(x1)},${tenth(y1)}H${tenth(x2)}` }))]);
  drawLayer("wayMarks", "path", near.map((mark) => pathMark("way", mark, places)));
  drawLayer("wayNames", "text", [...(standing ? [] : [{ key: "name", text, spot: name }]), ...dates.map((date, index) => ({ ...date, spot: spots[index] }))].filter(({ spot }) => spot)
    .map(({ key, text: words, spot }) => ({ key, text: words, x: spot.x, y: spot.y, "text-anchor": spot.anchor })));
}
// In the highest row the tip stands above its mark, where no row is. Among paths it stands at
// the end of the line, over the whole radar, as the other rows are what one compares.
const isHigh = ({ y }) => y < 24 * plot.unit;
function showTip(target) {
  target.node.dataset.tipSide = target.path ? "over" : isHigh(target) ? "above" : "";
  tips.show(target.node, markTip(target));
}
// After a redraw a pointer or a focus that rests goes on pointing, with today's words.
function pointAgain(held) {
  const told = held.node.hasAttribute("aria-describedby");
  const target = plot.targets.find(({ node }) => node === held.node) || null;
  if (told) tips.hide();
  pointAt(target);
  if (told && target) showTip(target);
}

function nearestMark(event, reach) {
  if (!plot) return null;
  const box = radar.getBoundingClientRect();
  const x = event.clientX - box.left;
  const y = event.clientY - box.top;
  return plot.targets.map((target) => [Math.hypot(target.x - x, target.y - y), target]).filter(([distance]) => distance < reach * plot.unit)
    .sort(([a], [b]) => a - b)[0]?.[1] || null;
}
function markTip({ row, call, path, kind, text, untold = [] }) {
  // Without the first step in time, only authors who took it can still submit.
  const closed = kind === "submission" && path?.marks.find((mark) => mark.kind === "first" && mark.passed);
  if (path) return [path.name, closed?.text, text].filter(Boolean).join("\n");
  const { step } = call;
  const day = `${whenText(step, scene.now)}${step.estimated && !step.overdue ? ` (${estimateWindow(step, scene.now)})` : ""}`;
  return [venueName(row), `${row.querySelector("[data-next-what]").textContent} · ${day}`, describeRemaining(step, scene.now), untold.join(" · ")].filter(Boolean).join("\n");
}
function goToVenue(row) {
  if (row.hidden) {
    openOnly = false;  // a starred venue that has closed waits for its decision
    applyFilters();
  }
  showEdition(row);
}

radarCanvas.addEventListener("pointermove", (event) => {
  if (event.pointerType === "touch") return;
  const target = nearestMark(event, 13);
  radarCanvas.classList.toggle("is-pointing", Boolean(target));
  if (target === hot) return;
  pointAt(target);
  if (target) showTip(target); else tips.hide();
});
radarCanvas.addEventListener("pointerleave", () => { pointAt(null); tips.hide(); });
radarCanvas.addEventListener("click", (event) => {
  const target = nearestMark(event, event.pointerType === "touch" ? 22 : 13);
  if (!target) return;
  tips.hide();
  goToVenue(target.row);
});
// Rows passed on the way to another one draw nothing.
let rowIntent = 0;
function pointFromRow(event) {
  const row = event.target.closest("[data-deadline-group]");
  clearTimeout(rowIntent);
  rowIntent = setTimeout(() => {
    if (!plot || scene.mode === "paths" || radar.getBoundingClientRect().bottom < 40) return;
    pointAt(plot.targets.find((target) => target.row === row) || null);
  }, 120);
}
function initializeRadar() {
  ["pointerover", "focusin"].forEach((type) => deadlinesBody.addEventListener(type, pointFromRow));
  ["pointerleave", "focusout"].forEach((type) => deadlinesBody.addEventListener(type, () => { clearTimeout(rowIntent); pointAt(null); }));
  // Another width or larger letters move everything; the page's own font may arrive late.
  const again = () => { measureRadar(); drawRadar(); };
  new ResizeObserver(() => { if (room?.width !== radar.clientWidth || room?.height !== radar.clientHeight) again(); }).observe(radar);
  document.fonts?.ready.then(again);
  // Paper is not measured: the drawing takes one size that fits every sheet.
  ["beforeprint", "afterprint"].forEach((type) => addEventListener(type, () => {
    radar.classList.toggle("is-paper", type === "beforeprint");
    again();
  }));
}
