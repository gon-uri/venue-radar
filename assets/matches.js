// What the filters find (ADR-081): a number beside every option, the reason a row
// is listed, and the other venues of a field. core.js calls these once per pass;
// the rules are in logic.js and site.js.
const fieldInputs = [...document.querySelectorAll("[data-family-toggle]")];
const topicInputs = [...document.querySelectorAll("[data-topic-family]")];
const inputName = (input) => input.closest("label").textContent.trim();
const fieldNames = new Map(fieldInputs.map((input) => [input.dataset.familyToggle, inputName(input)]));
const topicNames = new Map(topicInputs.map((input) => [input.value, inputName(input)]));
const longNames = new Map(topicInputs.map((input) => [input.value, input.dataset.name || inputName(input)]));
// A search knows both names of a topic: "Explainability", "Explainability & Interpretability".
const searchedNames = new Map(topicInputs.map((input) => [input.value, searchable(`${inputName(input)} ${longNames.get(input.value)}`)]));
const shortNames = new Map([...topicNames].map(([topic, name]) => [topic, searchable(name)]));
const answersWord = (text, group) => group.some((term) => matchesTerm(text, term));
// The name that holds the searched word; the short one as a rule.
function nameShown(topic, terms) {
  const long = terms.some((group) => !answersWord(shortNames.get(topic), group) && answersWord(searchedNames.get(topic), group));
  return (long ? longNames : topicNames).get(topic);
}
const fieldNote = document.querySelector("#field-note");

// ---- A whole field means the venues centred on it. On request it also takes in
// those that only have one of its topics.
let wideField = false;
function keepWideField() {
  if (wideField && !fieldInputs.some((input) => input.checked)) wideField = false;
}
function setWideField(value) {
  wideField = value;
  applyFilters();
  // Without the line the focus goes to the tab above the list, as after "Show all venues".
  (fieldNote.hidden ? document.querySelector('[data-tab-target][aria-selected="true"]') : fieldNote.querySelector("button")).focus({ preventScroll: true });
}

// The rows of the open list. Venues for registered papers only are listed, not counted (ADR-080).
function openRows() {
  if (document.querySelector("#panel-deadlines").hidden) return conferenceRows;
  return deadlineGroups.filter((row) => {
    const state = stateByRow.get(row);
    return openOnly ? listedKinds.includes(state?.kind) : state?.milestone && state.kind !== "past";
  });
}
const isCounted = (row) => !row.dataset.deadlineGroup || !openOnly || stateByRow.get(row).kind !== "registered";
const withWide = (topics, wide) => ({ ...topics, entries: topics.entries.map((entry) => ({ ...entry, wide })) });

// [venues centred on the chosen fields, those and the ones with one of its topics, what the
// wider set adds to the list]. A topic chosen in another field lists venues of its own, so
// the first two leave it out.
function fieldCounts(context) {
  const { all, entries } = context.topics;
  const whole = entries.filter((entry) => entry.whole);
  if (!whole.length) return [0, 0, 0];
  const rows = openRows().filter(isCounted);
  const both = (chosen) => [false, true].map((wide) => rows.filter((row) =>
    rowMatchesFilters(row, { ...context, topics: withWide({ all, entries: chosen }, wide) })).length);
  const [centred, wider] = both(all ? entries : whole);
  const [now, then] = all || whole.length === entries.length ? [centred, wider] : both(entries);
  return [centred, wider, then - now];
}
const furtherVenues = () => (wideField ? 0 : fieldCounts(filterContext())[2]);

// ---- A number beside every option: what the list holds with this option and all the
// other filters. Options of one group add up, so a group does not count its own choices.
const facets = [];
const facetCounts = new Map();  // the radar shows the same numbers
const chipNumbers = new Map();
function venueNumber(className) {
  const node = part(className, "");
  return { node, number: node.appendChild(document.createTextNode("")), unit: node.appendChild(part("visually-hidden", "")) };
}
function setVenueNumber({ number, unit }, count) {
  if (number.data === String(count)) return;
  number.data = String(count);
  unit.textContent = count === 1 ? " venue" : " venues";
}
function initializeFacets() {
  [...fieldInputs, ...filters].forEach((input) => {
    const label = input.closest("label");
    const { node, ...numbers } = venueNumber("facet-n");
    label.append(node);
    facets.push({ input, label, ...numbers });
  });
  document.querySelectorAll(".chip").forEach((chip) => {
    const { node, ...numbers } = venueNumber("chip-n");
    chip.append(" ", node);
    chipNumbers.set(chip.dataset.chipFamily || "archival", { label: chip, ...numbers });
  });
}
function renderFacets(context) {
  const rows = openRows();
  const matching = (own) => rows.filter((row) => rowMatchesFilters(row, { ...context, ...own }));
  const groups = new Map(metadataGroups.map((group) =>
    [group, matching({ groups: context.groups.filter(([name]) => name !== group) })]));
  // "All selected families": another field narrows the list, so it counts on top of the others.
  const fields = new Map();
  const rowsBeside = (family) => {
    const entries = context.topics.all ? context.topics.entries.filter((entry) => entry.family !== family) : [];
    const key = entries.map((entry) => entry.family).join();
    // A chosen field takes the place of the same field in a Plan B (ADR-082).
    if (!fields.has(key)) fields.set(key, matching({ topics: { ...context.topics, entries }, sameField: null }));
    return fields.get(key);
  };
  facets.forEach((facet) => {
    const { input } = facet;
    const { familyToggle, topicFamily, filterGroup } = input.dataset;
    const group = familyToggle || topicFamily;
    const leaves = familyToggle && wideField ? topicInputs.filter((topic) => topic.dataset.topicFamily === familyToggle).map((topic) => topic.value) : [];
    const found = (group ? rowsBeside(group) : groups.get(filterGroup)).filter((row) => {
      const cache = rowCache.get(row);
      if (familyToggle) return cache.families.has(familyToggle) || leaves.some((topic) => cache.topics.has(topic));
      return topicFamily ? cache.topics.has(input.value) : cache.groups[filterGroup].has(input.value);
    });
    const count = found.filter(isCounted).length;
    facetCounts.set(input, { count, empty: !found.length });
    const chip = topicFamily ? null : chipNumbers.get(familyToggle || filterGroup);
    [facet, chip].forEach((place) => {
      if (!place) return;
      setVenueNumber(place, count);
      place.label.classList.toggle("is-zero", !found.length && !input.checked);
    });
  });
}

// A starred series whose next edition nobody has announced has no row in the list.
function undatedStars() {
  const coming = new Set(deadlineGroups.filter((row) => !["past", "ongoing"].includes(stateByRow.get(row)?.kind)).map((row) => row.dataset.seriesSlug));
  return [...starred].filter((slug) => seriesNames.has(slug) && !coming.has(slug)).map((slug) => seriesNames.get(slug)).sort((a, b) => a.localeCompare(b));
}

// One message above the list: an empty list and a focus view speak for themselves.
function renderFieldNote(context) {
  const names = context.topics.entries.filter((entry) => entry.whole).map((entry) => fieldNames.get(entry.family));
  const [centred, all, more] = names.length && !focus ? fieldCounts(context) : [0, 0, 0];
  const hint = more && (wideField || resultCount.dataset.listed !== "0");
  const undated = !hint && context.starredOnly && !document.querySelector("#panel-deadlines").hidden ? undatedStars() : [];
  fieldNote.hidden = !hint && !undated.length;
  if (fieldNote.hidden) return;
  const [name, it, its] = names.length === 1 ? [names[0], "it", "its"] : ["the chosen fields", "them", "their"];
  const further = all - centred;
  const wide = wideField;
  const text = undated.length ? `No upcoming dates: ${undated.join(", ")}.`
    : wide ? `${all === 1 ? "1 venue that takes" : `All ${all} venues that take`} papers in a topic of ${name}. `
      : `${centred ? `${centred} venue${centred === 1 ? "" : "s"}` : "No venue"} centred on ${name}. ${further} ${centred ? "more " : ""}take${further === 1 ? "s" : ""} papers in one of ${its} topics. `;
  const action = !hint ? "" : !wide ? `Show ${further === 1 ? "it" : "them"}${centred ? " too" : ""}` : centred ? `Only the ${centred} centred on ${it}` : `Hide ${all === 1 ? "it" : "them"} again`;
  if (fieldNote.dataset.text === text + action) return;
  fieldNote.dataset.text = text + action;
  fieldNote.replaceChildren(text, ...(hint ? [actionButton(action, () => setWideField(!wide))] : []));
}

function renderAnswers(context) {
  renderFacets(context);
  renderFieldNote(context);
}

// An empty range names the first venue after it.
function nearestMatch() {
  if (!withinDays) return null;
  const now = Date.now();
  const context = { ...filterContext(), within: 0 };
  const row = deadlineGroups.filter((item) => eligibleKinds.includes(stateByRow.get(item)?.kind) && rowMatchesFilters(item, context))
    .sort((a, b) => stateByRow.get(a).action.time - stateByRow.get(b).action.time)[0];
  if (!row) return null;
  const { action } = stateByRow.get(row);
  const name = row.querySelector("td a").textContent.trim();
  const when = action.estimated ? whenText(action, now).replace(/^[AE]/, (letter) => letter.toLowerCase()) : `due ${whenText(action, now)}`;
  return { row, name, text: `The nearest is ${name}, ${when}.` };
}

// ---- Why a row is listed (`matchReasons`): the topics that answer the filters stand first,
// what they leave open is added, and the searched word is marked wherever it shows. Venues
// centred on a chosen field need no emphasis: all are.
const topicBoxes = new Map();
function topicBox(row) {
  if (!topicBoxes.has(row)) {
    const box = row.querySelector(".topic-tags");
    const own = [...box?.children || []];
    // What a reader sees of the row beside its topics. "CA" in the list stands for
    // California, as the other tab writes it.
    const read = [row.querySelector("td a"), row.querySelector('.where, td[data-label="Location"]'), row.querySelector(".next-what"), row.querySelector('td[data-label="Size"]')].filter(Boolean);
    const place = document.querySelector(`#conference-${row.dataset.deadlineGroup} td[data-label="Location"]`)?.textContent || "";
    topicBoxes.set(row, { box, own, byTopic: new Map(own.map((tag) => [tag.dataset.topic, tag])), read, place, added: [], key: "" });
  }
  return topicBoxes.get(row);
}
const ownTopics = (row) => topicBox(row).own;
const foundWords = window.Highlight && CSS.highlights ? new Highlight() : null;
if (foundWords) CSS.highlights.set("found", foundWords);
const searchedWords = () => parseSearch(search.value).filter((group) => group.some((term) => term.length > 1));

// What an added tag says, and its tip.
function reasonText({ topic, region, field, words }, row) {
  if (topic) return [topicNames.get(topic), `${longNames.get(topic)}: one of this venue's further topics`];
  if (region) return [`in\u00a0${row.dataset.region}`, ""];
  if (field !== undefined) {
    const name = fieldNames.get([...rowCache.get(row).families][field]);
    return [name, `${name}: the field this venue is centred on`];
  }
  const quoted = words.map((word) => `“${word}”`).join(", ");
  return [`mentions ${quoted}`, `${quoted}: in this venue's full name, format, scope or schedule`];
}

function explainRow(row, { entries, all }, strong, terms) {
  const entry = topicBox(row);
  const { box, byTopic } = entry;
  if (!box) return;
  const { topics, families, haystack } = rowCache.get(row);
  // A venue centred on a chosen field shows one of its topics; any other is listed for
  // the topics chosen one by one.
  const mine = entries.filter((one) => !one.whole || one.wide || families.has(one.family));
  const chosen = (all ? mine.map((one) => [one]) : [mine]).map((group) => new Set(group.flatMap((one) => one.leaves))).filter((choice) => choice.size);
  const { order, reasons } = chosen.length || terms.length ? matchReasons({ chosen, terms, haystack, own: [...byTopic.keys()],
    places: row.dataset.deadlineGroup ? 2 : Infinity, topics: [...topics], names: searchedNames,
    fields: [...families].map((family) => searchable(fieldNames.get(family))), region: searchable(row.dataset.region || ""),
    seen: searchable([...entry.read.map((node) => node.textContent), entry.place].join(" ")) }) : { order: [...byTopic.keys()], reasons: [] };
  const texts = reasons.map((reason) => reasonText(reason, row));
  const key = texts.map(([text]) => text).join("|");
  if (entry.key !== key) {
    entry.key = key;
    entry.added = reasons.map(({ topic }, index) => {
      const tag = part(topic ? "tag" : "tag is-word", ...texts[index]);
      if (topic) tag.dataset.topic = topic;
      return tag;
    });
  }
  const reasonTags = new Set(entry.added);
  byTopic.forEach((tag, topic) => {
    if (strong.has(topic) || terms.some((group) => answersWord(searchedNames.get(topic), group))) reasonTags.add(tag);
  });
  const named = new Set(reasons.map((reason) => reason.topic));
  const others = order.filter((topic) => !named.has(topic)).map((topic) => byTopic.get(topic));
  // In sight: a topic that answers, then other reasons, then what the venue is about.
  const rank = (tag) => (!reasonTags.has(tag) ? 2 : tag.dataset.topic ? 0 : 1);
  const inSight = [...entry.added, ...others.splice(0, 2 - entry.added.length)].sort((one, two) => rank(one) - rank(two));
  const tags = [...inSight, ...others];
  if (tags.length !== box.children.length || tags.some((tag, index) => tag !== box.children[index])) box.replaceChildren(...tags.flatMap((tag) => [tag, " "]));
  tags.forEach((tag) => {
    const { topic } = tag.dataset;
    const name = topic ? nameShown(topic, terms) : tag.textContent;
    if (tag.textContent !== name) tag.textContent = name;
    tag.classList.toggle("is-match", strong.has(topic));
    tag.classList.toggle("is-reason", reasonTags.has(tag));
  });
  // Both are needed to explain the row, not just the first.
  box.classList.toggle("is-both", chosen.length + terms.length > 1 && reasonTags.has(inSight[1]));
  // A closed phone card shows the reasons alone (site.css).
  box.parentElement.classList.toggle("has-reason", reasonTags.size > 0);
  countHidden(box, 2);
}
function countHidden(box, shown) {
  const hidden = box.children.length - shown;
  if (hidden > 0) box.dataset.more = `+${hidden}`; else delete box.dataset.more;
}

// Only the open list; the other one follows when its tab opens.
function explainRows(context) {
  const strong = new Set(context.topics.entries.filter((entry) => !entry.whole || entry.wide).flatMap((entry) => entry.leaves));
  const terms = searchedWords();
  foundWords?.clear();
  const onDeadlines = !document.querySelector("#panel-deadlines").hidden;
  (onDeadlines ? deadlineGroups : conferenceRows).forEach((row) => {
    if (row.dataset.filterMatch !== "true") return;
    explainRow(row, context.topics, strong, terms);
    if (!terms.length) return;
    const { read, box } = topicBox(row);
    [...read, ...box?.children || []].forEach((node) => markWords(node.firstChild, terms));
    if (row.dataset.expanded === "true") markOpened(row, terms);
  });
  showLongReasons(terms);
}
function markWords(text, terms) {
  if (!foundWords || text?.nodeType !== Node.TEXT_NODE) return;
  terms.flat().forEach((term) => {
    const place = findTerm(text.data, term);
    if (place) foundWords.add(new StaticRange({ startContainer: text, startOffset: place[0], endContainer: text, endOffset: place[1] }));
  });
}
// The opened row: its steps, its rules and the description, where the word of a
// "mentions" stands.
function markOpened(row, terms = searchedWords()) {
  const panel = row.querySelector(".row-detail");
  if (!terms.length || !panel) return;
  const walker = document.createTreeWalker(panel, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) markWords(walker.currentNode, terms);
}

// A row has a line for each of two topics. Where the first is cut before the searched word,
// it takes both lines; the second stays only if the row needs it.
function showLongReasons(terms = searchedWords()) {
  deadlinesBody.querySelectorAll(".topic-tags.is-long").forEach((box) => {
    box.classList.remove("is-long");
    countHidden(box, 2);
  });
  if (!terms.length) return;
  const range = document.createRange();
  const cut = deadlineGroups.filter((row) => !row.hidden).map((row) => topicBox(row).box).filter((box) => {
    const tag = box?.firstElementChild;
    if (!tag || tag.scrollWidth <= tag.clientWidth) return false;
    const room = tag.getBoundingClientRect().right - 12;  // before the "…"
    return terms.flat().some((term) => {
      const place = findTerm(tag.textContent, term);
      if (!place) return false;
      range.setStart(tag.firstChild, place[0]);
      range.setEnd(tag.firstChild, place[1]);
      return range.getBoundingClientRect().right > room;
    });
  });
  cut.forEach((box) => {
    box.classList.add("is-long");
    countHidden(box, box.classList.contains("is-both") ? 2 : 1);
  });
}
addEventListener("resize", () => showLongReasons());
