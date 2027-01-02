// "I have a [full paper] ready [on Mar 15]" (ADR-082): one question that every row of the
// list answers. A Plan B is the same question for the day after a decision (ADR-064).
// The rules are in logic.js; core.js asks once per pass.
const ABSTRACT_TYPES = new Set(["abstract", "late_abstract", "extended_abstract", "poster", "discussion_paper"]);
const KINDS = {
  any: { noun: "submission", many: "submissions" },
  full: { noun: "full paper", many: "full papers", types: RANKED_TYPES },
  abstract: { noun: "abstract or poster", many: "abstracts or posters", types: ABSTRACT_TYPES },
};
const question = { kind: "any", day: "" };  // day: "2027-03-15" on the reader's calendar; "" is now
let focus = null;  // a Plan B or a shared shortlist (ADR-065); a banner names it
let ask = null;    // what the rows answer in this pass; null without a question

const planB = () => (focus?.kind === "after" ? focus : null);
function resetQuestion() {
  Object.assign(question, { kind: "any", day: "" });
}

// Once the day has come, the paper is ready now; after the decision of a Plan B, too,
// unless the venue decides a second time.
function renewAsk(now) {
  if (planB()) focus = { ...planBFocus(focus.edition, now), wide: focus.wide };
  const plan = planB();
  const later = readyOn(plan ? plan.day : question.day, now);
  if (!later) question.day = "";
  ask = !plan && !later && question.kind === "any" ? null
    : { types: KINDS[question.kind].types || submissionTypes, ...later, ...(plan && { strict: true, decided: officialDay(plan.decision), around: plan.decision.estimated }) };
}

function submissionState(row, now, about = ask) {
  const details = deadlineData.get(row) || [];
  const { conferenceStart: start, conferenceEnd: end, confidence } = row.dataset;
  return about ? answerState(details, { start, end, confidence }, now, about, submissionTypes)
    : computeSubmissionState(details, start, end, confidence, now, submissionTypes);
}

// ---- The answer of a row stands under its time left; what needs more words has a tip.
// A venue that does not answer the question shows with "Show closed" and says why.
const isAway = (state) => state.kind === "early" || state.kind === "other";
const dayOf = (step, now) => `${step.estimated ? "around " : ""}${dayWords(officialDay(step), now)}`;
function rowAnswer(state, now) {
  const { noun, many } = KINDS[question.kind];
  if (state.kind === "other") return [`no ${noun}`, `This venue still takes other submissions, but no ${many}.`];
  if (state.kind === "early") return ["closes before", `The ${state.last.gate_for ? "required first step" : "last deadline"} for ${many} ${state.last.time > now ? "is" : "was expected"} ${dayOf(state.last, now)}, before ${dayWords(ask.day, now)}.`];
  if (!ask?.day || !listedKinds.includes(state.kind)) return ["", ""];
  return [spareText(state, ask), state.paper ? `The required first step ${state.action.time > now ? "is due" : "was expected"} ${dayOf(state.action, now)}, before your paper is ready. Take it in time: the paper itself is due ${dayOf(state.paper, now)}.` : ""];
}
function renderSpare(row, state, now) {
  const node = row.querySelector("[data-spare]");
  const [text, tip] = rowAnswer(state, now);
  node.hidden = !text;
  setText(node, text);
  setTip(node, tip);
  node.classList.toggle("is-close", isAway(state) || text === "may close first");
  row.classList.toggle("is-away", isAway(state));
}

// The link behind the counter names the main reason why rows are left out; its tip, all of them.
function hiddenWords(kinds) {
  const count = (kind) => kinds.filter((item) => item === kind).length;
  const [early, other] = [count("early"), count("other")];
  const closed = kinds.length - early - other;
  const tip = "Conferences whose submission routes have closed, or whose deadline is not announced yet";
  if (!early && !other) return [`Show ${closed} closed`, tip];
  const reasons = [early && `${early} close${early === 1 ? "s" : ""} before ${planB() ? "then" : "that day"}`,
    other && `${other} take${other === 1 ? "s" : ""} no ${KINDS[question.kind].many}`, closed && `${closed} ${closed === 1 ? "is" : "are"} closed already`].filter(Boolean);
  return [early ? `${early} close${early === 1 ? "s" : ""} before` : `Show ${kinds.length} other${kinds.length === 1 ? "" : "s"}`, `Show ${kinds.length === 1 ? "it" : "them"}: ${reasons.join(", ")}`];
}
function noAnswerText(count, now) {
  const { many } = KINDS[question.kind];
  const when = ask.day ? ` that are ready on ${dayWords(ask.day, now)}` : " now";
  return count === 1 ? `The one matching conference takes no ${many}${when}.` : `None of the ${count} matching conferences takes ${many}${when}.`;
}

// ---- The sentence. Each menu is a select over its own words, so it is as wide as they are.
const askBox = document.querySelector("#question");
const kindMenu = document.querySelector("#ask-kind");
const dayMenu = document.querySelector("#ask-day");
const dayField = document.querySelector("#ask-date");
const isoDay = (time) => { const day = new Date(time); return [day.getFullYear(), day.getMonth() + 1, day.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };
const dayWord = (iso, now) => `on ${dayWords(Date.parse(`${iso}T12:00:00Z`), now)}`;

// "now", the first day of the next four months, the day in use and a free choice.
function fillDayMenu(now) {
  const today = new Date(now);
  const months = [1, 2, 3, 4].map((n) => isoDay(new Date(today.getFullYear(), today.getMonth() + n, 1)));
  const plan = planB();
  const own = plan ? [["plan", `after ${plan.title.replace(/ \d{4}.*$/, "")} decides, ${plan.decision.estimated ? "~" : ""}${dayWords(officialDay(plan.decision), now)}`]]
    : question.day && !months.includes(question.day) ? [[question.day, dayWord(question.day, now)]] : [];
  const choices = [["", "now"], ...months.map((iso) => [iso, dayWord(iso, now)]), ...own, ["pick", "on another day\u2026"]];
  const key = choices.join("|");
  if (dayMenu.dataset.key !== key) {
    dayMenu.dataset.key = key;
    dayMenu.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  }
  dayMenu.value = plan ? "plan" : question.day;
}
function renderQuestion(now) {
  fillDayMenu(now);
  kindMenu.value = question.kind;
  setText(askBox.querySelector("[data-article]"), question.kind === "abstract" ? "I have an" : "I have a");
  [kindMenu, dayMenu].forEach((menu) => setText(menu.previousElementSibling, menu.selectedOptions[0].textContent));
  askBox.classList.toggle("is-set", Boolean(ask));
}

// An answer starts with the venues that fit. Closed ones on the screen, for which a link
// or the reader had asked before, would stand between them.
function startAsking() {
  if (!ask) openOnly = true;
}
function setReady(iso) {
  startAsking();
  if (planB()) focus = null;
  question.day = iso;
  applyFilters();
}
function openDayField(open) {
  dayField.hidden = !open;
  typedInto = null;  // the next day is another entry for the Back button
}
function initializeQuestion() {
  kindMenu.addEventListener("change", () => {
    startAsking();
    question.kind = kindMenu.value;
    applyFilters();
  });
  dayMenu.addEventListener("change", () => {
    if (dayMenu.value !== "pick") {
      if (dayMenu.value !== "plan") setReady(dayMenu.value);
      return;
    }
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dayField.min = isoDay(tomorrow);
    dayField.max = isoDay(Date.now() + 5 * 365 * DAY_MS);  // so a year has four figures
    dayField.value = question.day;
    renderQuestion(Date.now());
    openDayField(true);
    dayField.focus();
    try { dayField.showPicker(); } catch (error) { /* the field is there to type in */ }
  });
  // A date typed by hand passes through years such as 0002; they are not days ahead.
  // While it is typed it may still change; a day chosen in the browser's calendar, whose
  // keys never reach the field, ends the choice (on touch screens the calendar stays).
  let typed = false;
  dayField.addEventListener("focus", () => { typed = false; });
  dayField.addEventListener("change", () => {
    if (!readyOn(dayField.value, Date.now())) return;
    setReady(dayField.value);
    if (!typed && matchMedia("(pointer: fine)").matches) dayMenu.focus();
  });
  dayField.addEventListener("keydown", (event) => {
    typed = true;
    if (event.key !== "Enter" && event.key !== "Escape") return;
    event.preventDefault();
    dayMenu.focus();
  });
  dayField.addEventListener("blur", () => openDayField(false));
}

// ---- Focus views: a shared shortlist (?list=, ADR-065) or a Plan B (?after=, ADR-064).
// At most one is active.
const focusBanner = document.querySelector("#focus-banner");
const seriesNames = new Map([...document.querySelectorAll("[data-star]")].map((button) => [button.dataset.star, button.dataset.starName]));

function shortlistFocus(slugs) {
  const series = new Set(slugs.filter((slug) => seriesNames.has(slug)));
  return series.size ? { kind: "list", series } : null;
}

// Plan B: other series sharing a central family, for the day after the next decision.
function planBFocus(edition, now = Date.now()) {
  const source = deadlineRowByEdition.get(edition);
  const decision = source && nextDecision(deadlineData.get(source) || [], now, decisionTypes);
  if (!decision || !Number.isFinite(decision.time)) return null;
  return { kind: "after", edition, decision, day: new Date(officialDay(decision) + DAY_MS).toISOString().slice(0, 10),
    slug: source.dataset.seriesSlug, families: rowCache.get(source).families, wide: false,
    title: source.querySelector("td a")?.textContent || edition };
}

// A field the reader chooses takes the place of "the same field".
function planField(topics) {
  const plan = planB();
  return plan && !plan.wide && !topics.entries.length ? plan.families : null;
}
function focusMatches(row, context) {
  if (!focus) return true;
  if (focus.kind === "list") return focus.series.has(row.dataset.seriesSlug);
  if (row.dataset.seriesSlug === focus.slug) return false;
  if (context.sameField && ![...rowCache.get(row).families].some((family) => context.sameField.has(family))) return false;
  // The other tab lists the venues that answer.
  return row.hasAttribute("data-deadline-group")
    || eligibleKinds.includes(stateByRow.get(deadlineRowByEdition.get(row.dataset.edition))?.kind);
}

// The other tab lists the same venues whatever the range says, and no steps.
function planText(context, now) {
  const inList = !askBox.hidden;
  const count = (inList ? deadlineGroups.filter((row) => eligibleKinds.includes(stateByRow.get(row).kind)) : conferenceRows).filter((row) => !row.hidden).length;
  const one = count === 1;
  const filtered = context.terms.length || context.groups.length || context.topics.entries.length || context.starredOnly || (inList && context.within);
  const where = context.sameField ? " in the same field" : filtered ? "" : " in any field";
  const day = `${dayWords(officialDay(focus.decision), now)}${focus.decision.estimated ? " (estimated)" : ""}`;
  return `Plan B for ${focus.title}: ${count || "no"} venue${one || !count ? "" : "s"}${where}${filtered ? ` that match${one || !count ? "es" : ""} your filters` : ""} take${one || !count ? "s" : ""} ${KINDS[question.kind].many} ${
    ask.day ? `the day after its decision on ${day}.${inList && count ? " Each row shows the step that is open then." : ""}` : `now. Its decision was due on ${day}.`}`;
}
function renderFocus(context, now) {
  focusBanner.hidden = !focus;
  if (!focus) return;
  const star = focusBanner.querySelector("[data-focus-star]");
  const field = focusBanner.querySelector("[data-focus-field]");
  const plan = planB();
  field.hidden = !plan || context.topics.entries.length > 0;
  setText(field, plan?.wide ? "Same field only" : "Every field");
  setText(focusBanner.querySelector("[data-focus-clear]"), plan ? "Clear Plan B" : "Show all venues");
  star.hidden = Boolean(plan) || [...focus.series].every((slug) => starred.has(slug));
  const names = plan ? [] : [...focus.series].map((slug) => seriesNames.get(slug)).sort((a, b) => a.localeCompare(b));
  setText(focusBanner.querySelector("[data-focus-text]"), plan ? planText(context, now) : `Shared shortlist: ${names.length} series (${names.join(", ")}).`);
}

// The Plan B link shows under the next decision ahead.
function renderPlanBButtons(now) {
  document.querySelectorAll("[data-plan-b]").forEach((button) => {
    const decision = nextDecision(deadlineData.get(deadlineRowByEdition.get(button.dataset.planB)) || [], now, decisionTypes);
    button.closest(".plan-b-line").hidden = !(decision && decision.time > now
      && decision.type === button.closest("[data-deadline-row]").dataset.deadlineType);
  });
}

function initializeFocus() {
  document.querySelectorAll("[data-plan-b]").forEach((button) => button.addEventListener("click", () => {
    const plan = planBFocus(button.dataset.planB);
    if (!plan) return;
    focus = plan;
    Object.assign(question, { kind: "full", day: "" });
    // Start from the whole catalogue: a search or a range would hide later deadlines.
    keepHash = false;
    search.value = "";
    starredOnly.checked = false;
    openOnly = true;  // the venue itself has often closed and was found among the others
    setWithin(0);
    activateTab("deadlines");
    applyFilters();
    focusBanner.scrollIntoView({ block: "nearest" });
    focusBanner.focus({ preventScroll: true });
  }));
  focusBanner.querySelector("[data-focus-clear]").addEventListener("click", () => {
    if (planB()) resetQuestion();
    focus = null;
    applyFilters();
    // The button is gone with its banner; the focus goes to what stands above the list.
    (askBox.hidden ? document.querySelector('[data-tab-target][aria-selected="true"]') : dayMenu).focus({ preventScroll: true });
  });
  focusBanner.querySelector("[data-focus-field]").addEventListener("click", () => {
    focus.wide = !focus.wide;
    applyFilters();
  });
  focusBanner.querySelector("[data-focus-star]").addEventListener("click", () => {
    if (focus?.kind !== "list") return;
    focus.series.forEach((slug) => starred.add(slug));
    saveStarred();
    renderStars();
    applyFilters();
  });
}
