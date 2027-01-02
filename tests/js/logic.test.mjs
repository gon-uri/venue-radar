// Unit tests for assets/logic.js (pure helpers) with Node's built-in runner:
//   node --test tests/js/*.test.mjs
// No dependencies; the browser suites still cover DOM wiring.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/logic.js', import.meta.url), 'utf8');
// A function, because the formatters keep the time zone in which they were made.
const load = () => {
  const context = vm.createContext({Intl, Date});
  vm.runInContext(`${source}\nthis.api = {normalizeSearch, matchesSearch, parseSearch, searchStem, suggestSearch, countdownParts, countdownText, describeRemaining, dayWords, officialDay, listedDay, whenText, estimateWindow, ownTime, describeInstant, submissionTag, submissionFacts, computeSubmissionState, registeredRoutes, mainPapersClosedBy, stepIsOver, isPassed, latestTime, routesAfter, nextDecision, withinWindow, WITHIN_DAYS, urgencyLevel, timelineDates, timelineEditions, monthTicks, spreadLabels};`, context);
  return context.api;
};
const {normalizeSearch, matchesSearch, parseSearch, searchStem, suggestSearch, countdownParts, countdownText, describeRemaining, dayWords, officialDay, listedDay, whenText, estimateWindow, describeInstant, submissionTag, submissionFacts, computeSubmissionState, registeredRoutes, mainPapersClosedBy, stepIsOver, isPassed, latestTime, routesAfter, nextDecision, withinWindow, WITHIN_DAYS, urgencyLevel, timelineDates, timelineEditions, monthTicks, spreadLabels} = load();
const MIN = 60e3;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const TYPES = new Set(['abstract', 'discussion_paper', 'extended_abstract', 'full_paper', 'journal_paper',
  'late_abstract', 'poster', 'regular_paper', 'resource_paper', 'short_paper', 'special_session_paper', 'workshop_paper']);

test('search folds accents and punctuation', () => {
  assert.equal(normalizeSearch('Montréal, Québec'), 'montreal quebec');
  assert.equal(normalizeSearch('S+SSPR / CNS*'), 's sspr cns');
});

const hay = (text) => ` ${normalizeSearch(text)} `;
const finds = (text, query) => matchesSearch(hay(text), parseSearch(query));

test('every word must match, from the start of a word', () => {
  const text = 'IEEE CDC 2027 Lisbon Portugal Control & Robotics AIES fairness causal neuroimaging';
  assert(finds(text, 'lisbon control') && finds(text, 'control lisbon'));
  assert(!finds(text, 'lisbon vision'));
  assert(finds(text, 'ai'), 'AIES starts with ai');
  assert(!finds('fairness', 'ai'));
  assert(!finds(text, 'usa'), '"usa" is not inside "causal"');
  assert(finds(text, 'imaging'), 'words of five letters or more also match inside a word');
  assert(finds(text, 'robot'), 'the start of a word is enough');
});

test('aliases, plurals and word endings find the same rows', () => {
  assert(finds('NeurIPS 2027', 'NIPS'));
  assert(finds('Explainability & Interpretability', 'XAI'));
  assert(finds('Explainability & Interpretability', 'explainable'));
  assert(finds('explainable AI', 'explainability'));
  assert(finds('Natural Language Processing & LLMs', 'large language models'));
  assert(finds('large language models', 'llms'));
  assert(finds('Atlanta, Georgia, USA', 'united states') && finds('Atlanta, Georgia, USA', 'US'));
  assert(!finds('using data', 'US') && !finds('usability', 'USA'), 'country codes match whole words only');
  assert(finds('graph network methods', 'networks'));
  assert(finds('RLC reinforcement learning conference 2027 Providence', 'rl providence'));
  assert(!finds('NeurIPS 2027', 'nips 2028'), 'other words still have to match');
});

test('word endings are cut only from long words', () => {
  assert.equal(searchStem('interpretability'), 'interpret');
  assert.equal(searchStem('networks'), 'network');
  for (const word of ['reliable', 'series'.slice(0, 5), 'analysis', 'corpus', 'usable']) assert.equal(searchStem(word), word);
});

test('a misspelt search suggests the closest known word', () => {
  const rows = [hay('NeurIPS 2027 machine learning'), hay('ICML 2027 causal learning'), hay('MICCAI Vienna Austria')];
  const names = ['neurips', 'icml', 'miccai'];
  assert.equal(suggestSearch('nuerips', rows, names), 'neurips');
  assert.equal(suggestSearch('micai 2027', rows, names), null, 'a suggestion must find something');
  assert.equal(suggestSearch('micai', rows, names), 'miccai');
  assert.equal(suggestSearch('zzzzzz', rows, names), null);
  assert.equal(suggestSearch('neurips', rows, names), null);
});

test('time left: whole days until the last week, then hours, then minutes (ADR-080)', () => {
  const now = Date.parse('2026-10-01T00:00:00Z');
  const left = (ms, extra) => countdownText({time: now + ms, ...extra}, now);
  for (const [ms, text] of [[98 * DAY + 23 * HOUR, '98 days'], [7 * DAY, '7 days'], [7 * DAY - 1, '6 d 23 h'],
    [3 * DAY + 20 * HOUR + 59 * MIN, '3 d 20 h'], [2 * DAY, '2 d 0 h'], [2 * DAY - 1, '1 d 23 h'], [DAY, '1 d 0 h'],
    [DAY - 1, '23 h 59 min'], [HOUR, '1 h 0 min'], [HOUR - 1, '59 min'], [MIN, '1 min'], [MIN - 1, '<1 min']]) assert.equal(left(ms), text);
  assert.equal(left(-HOUR), '<1 min', 'never negative');
  // A published day without an hour: whole days, and only about right on the last one.
  for (const [ms, text] of [[9 * DAY + 5 * HOUR, '9 days'], [7 * DAY - 1, '6 days'], [2 * DAY - 1, '1 day'], [DAY, '1 day'],
    [DAY - 1, '~23 h'], [HOUR, '~1 h'], [HOUR - 1, '<1 h']]) assert.equal(left(ms, {approximate_time: true}), text);
  // The page sets the number large and its unit small.
  const parts = (ms, extra) => [...countdownParts({time: now + ms, ...extra}, now)];
  assert.deepEqual(parts(9 * DAY), ['9', 'days']);
  assert.deepEqual(parts(3 * DAY + 20 * HOUR), ['3', 'd 20 h']);
  assert.deepEqual(parts(120 * DAY, {estimated: true}), ['~4', 'months']);
  assert.deepEqual(parts(DAY, {estimated: true}), ['any', 'day']);
});

test('estimated countdowns use one coarse unit, and "any day" in the last week', () => {
  const now = Date.parse('2026-10-01T00:00:00Z');
  const left = (ms, extra) => countdownText({time: now + ms, estimated: true, ...extra}, now);
  for (const [ms, text] of [[800 * DAY, '~2 years'], [616 * DAY, '~20 months'], [150 * DAY, '~5 months'], [56 * DAY, '~2 months'],
    [56 * DAY - 1, '~8 weeks'], [21 * DAY, '~3 weeks'], [14 * DAY, '~2 weeks'], [14 * DAY - 1, '~13 days'], [7 * DAY, '~7 days'],
    [7 * DAY - 1, 'any day'], [30 * MIN, 'any day']]) assert.equal(left(ms), text);
  assert.equal(left(-3 * DAY, {overdue: true}), 'any day');
  assert.equal(left(3 * DAY, {theirs: true}), '~3 days', 'an estimated decision or meeting counts down');
  assert.equal(left(3 * HOUR, {theirs: true}), '~1 day', 'and never says zero');
  assert.equal(left(21 * DAY, {approximate_time: true}), '~3 weeks', 'an hour we do not know changes nothing');
});

test('screen readers hear the time left as a sentence', () => {
  const now = Date.parse('2026-10-01T00:00:00Z');
  const says = (ms, extra) => describeRemaining({time: now + ms, ...extra}, now);
  assert.equal(says(9 * DAY + 5 * HOUR), '9 days left');
  assert.equal(says(DAY + HOUR), '1 day 1 hour left');
  assert.equal(says(5 * HOUR + MIN), '5 hours 1 minute left');
  assert.equal(says(43 * MIN), '43 minutes left');
  assert.equal(says(MIN - 1), 'less than a minute left');
  const day = {approximate_time: true};
  assert.equal(says(6 * DAY + 5 * HOUR, day), '6 days left, exact hour unannounced');
  assert.equal(says(7 * HOUR, day), 'about 7 hours left, exact hour unannounced');
  assert.equal(says(HOUR - 1, day), 'less than an hour left, exact hour unannounced');
  assert.equal(says(21 * DAY, {estimated: true}), 'about 3 weeks left, estimated');
  assert.equal(says(7 * DAY - 1, {estimated: true}), 'Any day now, estimated');
  assert.equal(says(-3 * DAY, {estimated: true, overdue: true}), 'Any day now, estimated');
});

// A moment on the reader's own clock, so these tests give the same result in every time zone.
const on = (...date) => new Date(...date).getTime();
const stepOn = (day, extra = {}) => ({day, time: Date.parse(`${day}T23:59:00-12:00`), ...extra});
const guessOn = (day, grace = 14) => stepOn(day, {estimated: true, grace});

test('a row writes the day the organizers published, with its year only when it is not this year (ADR-080)', () => {
  const paper = stepOn('2027-01-04');  // January 5 in UTC
  assert.equal(whenText(paper, on(2027, 0, 1, 0, 0)), 'Mon, Jan 4');
  assert.equal(whenText(paper, on(2026, 11, 31, 23, 59)), 'Mon, Jan 4, 2027');
  assert.equal(whenText(guessOn('2027-05-04'), on(2027, 0, 2)), 'Around May 4');
  assert.equal(whenText(guessOn('2027-05-04'), on(2026, 11, 2)), 'Around May 4, 2027');
  // A passed estimate names the last day we expect it, which may be in the next year.
  const passed = {...guessOn('2026-12-28'), overdue: true};
  assert.equal(whenText(passed, on(2026, 11, 30)), 'Expected by Jan 11, 2027');
  assert.equal(whenText(passed, on(2027, 0, 2)), 'Expected by Jan 11');
  assert.equal(listedDay(passed) - officialDay(passed), 14 * DAY);
  assert.equal(listedDay(paper), officialDay(paper));
  // A meeting has no stored day of its own: its start is midnight in UTC.
  assert.equal(dayWords(officialDay({time: Date.parse('2027-08-17T00:00:00Z')}), on(2027, 0, 2)), 'Aug 17');
});

test('an estimate names the weeks it may fall in (ADR-080)', () => {
  const may = guessOn('2027-05-04');
  assert.equal(estimateWindow(may, on(2027, 0, 2)), 'Apr 13 – May 18', '21 days before to 14 after');
  assert.equal(estimateWindow(may, on(2027, 3, 13, 23, 59)), 'Apr 13 – May 18');
  assert.equal(estimateWindow(may, on(2027, 3, 14)), 'Apr 14 – May 18', 'it never starts in the past');
  assert.equal(estimateWindow(may, on(2027, 4, 3)), 'May 3 – 18', 'one month is named once');
  assert.equal(estimateWindow(guessOn('2027-01-05'), on(2026, 9, 1)), 'Dec 15 – Jan 19', 'no year, also where it changes');
  assert.equal(estimateWindow(guessOn('2027-05-04', 5), on(2027, 0, 2)), 'Apr 13 – May 9', 'fewer extra days before a meeting');
  assert.equal(estimateWindow(guessOn('2027-05-25', 0), on(2027, 0, 2)), 'May 4 – 25');
});

test("the reader's own time is in English, with the usual name of the zone (ADR-080)", () => {
  const at = Date.parse('2027-01-05T11:59:00Z');
  const zone = process.env.TZ;
  try {
    for (const [name, text] of [['Europe/Stockholm', 'Tue, Jan 5, 12:59 CET'], ['America/New_York', 'Tue, Jan 5, 06:59 EST'],
      ['Asia/Tokyo', 'Tue, Jan 5, 20:59 GMT+9'], ['Etc/GMT+12', 'Mon, Jan 4, 23:59 GMT-12']]) {
      process.env.TZ = name;
      const there = load();
      assert.equal(there.ownTime(at), text);
      assert.equal(there.describeInstant(at), `Jan 5, 2027, 11:59 UTC (your time: ${text})`);
    }
  } finally {
    if (zone === undefined) delete process.env.TZ;
    else process.env.TZ = zone;
  }
});

test('row tags name exceptions and the opened row states both facts (ADR-073, ADR-080)', () => {
  const today = on(2026, 9, 7);
  // October 10 where the organizers are, October 11 in UTC.
  const action = {opens_at: '2026-10-11T04:00:00Z', opens_day: '2026-10-10'};
  const plain = {action: {}};
  assert.equal(submissionTag({kind: 'opportunity', ...plain}, today), '');
  assert.equal(submissionTag({kind: 'closed'}, today), '');
  assert.equal(submissionTag({kind: 'estimated', ...plain}, today), '', '"Around" in the date already says it');
  assert.equal(submissionTag({kind: 'registered', ...plain}, today), '', 'the note beside the step says it');
  assert.equal(submissionTag({kind: 'open', ...plain}, today), 'Open now');
  assert.equal(submissionTag({kind: 'scheduled', action}, today), 'Opens Oct 10');
  assert.equal(submissionTag({kind: 'scheduled', action}, on(2025, 11, 1)), 'Opens Oct 10, 2026');
  assert.equal(submissionTag({kind: 'unknown'}, today), 'Deadline unannounced');
  const facts = (state) => [...submissionFacts(state, today)].map((pair) => pair.join(': '));
  assert.deepEqual(facts({kind: 'opportunity', ...plain}), ['Deadline: confirmed', 'Submission site: opening not verified']);
  assert.deepEqual(facts({kind: 'estimated', action: {estimated: true}}), ['Deadline: estimated', 'Submission site: opening not verified']);
  assert.equal(facts({kind: 'estimated', ...plain})[0], 'Deadline: confirmed', 'a published first step before an estimated paper');
  assert.deepEqual(facts({kind: 'open', ...plain}), ['Deadline: confirmed', 'Submission site: open']);
  assert.deepEqual(facts({kind: 'scheduled', action}), ['Deadline: confirmed', 'Submission site: opens Oct 10']);
  assert.deepEqual(facts({kind: 'registered', ...plain}), ['Deadline: confirmed', 'Open to: papers registered in time']);
  assert.deepEqual(facts({kind: 'registered', action: {estimated: true}}), ['Deadline: estimated', 'Open to: papers registered in time']);
  assert.deepEqual(facts({kind: 'closed'}), []);
});

test('instants are described in UTC with the viewer time', () => {
  assert.match(describeInstant(Date.parse('2026-10-10T20:00:00Z')), /^Oct 10, 2026, 20:00 UTC \(your time: .+\)$/);
});

// Same route fixtures as tests/submission_behavior.mjs, without a browser.
const now = Date.parse('2026-10-07T12:00:00Z');
const makeDeadline = (type, at, extra = {}) => ({type, time: Date.parse(at), estimated: false, approximate_time: false, ...extra});
const paper = extra => makeDeadline('full_paper', '2026-11-01T12:00:00Z', extra);
const gate = extra => makeDeadline('abstract', '2026-10-20T12:00:00Z', {gate_for: 'full_paper', ...extra});
const futureOpening = '2026-10-10T12:00:00Z';
const pastOpening = '2026-10-01T12:00:00Z';
const fixtures = [
  ['unknown opening', [paper()], 'opportunity', 'full_paper'],
  ['scheduled opening', [paper({opens_at: futureOpening})], 'scheduled', 'full_paper'],
  ['published open', [paper({opens_at: pastOpening})], 'open', 'full_paper'],
  ['observed open', [paper({open_observed_on: '2026-10-05'})], 'open', 'full_paper'],
  ['estimated open date', [paper({estimated: true, opens_at: pastOpening})], 'estimated', 'full_paper'],
  ['estimated paper after confirmed gate', [gate(), paper({estimated: true})], 'estimated', 'abstract'],
  ['estimated mandatory gate', [gate({estimated: true}), paper()], 'estimated', 'abstract'],
  ['mandatory abstract', [gate(), paper()], 'opportunity', 'abstract'],
  ['gate opening unknown despite paper opening', [gate(), paper({opens_at: pastOpening})], 'opportunity', 'abstract'],
  ['mandatory gate scheduled', [gate({opens_at: futureOpening}), paper()], 'scheduled', 'abstract'],
  ['passed mandatory abstract', [gate({time: now - 1}), paper()], 'registered', 'full_paper'],
  ['exactly expired abstract', [gate({time: now}), paper()], 'registered', 'full_paper'],
  ['expired abstract and paper', [gate({time: now - 1}), paper({time: now})], 'closed', null],
  ['expired paper', [paper({time: now})], 'closed', null],
  ['independent paper track', [gate({time: now - 1}), paper(), makeDeadline('short_paper', '2026-11-12T12:00:00Z')], 'opportunity', 'short_paper'],
  ['organizer and production milestones first', [makeDeadline('workshop_proposal', '2026-10-08T12:00:00Z'), makeDeadline('camera_ready', '2026-10-09T12:00:00Z'), paper()], 'opportunity', 'full_paper'],
  ['only post-submission activity', [paper({time: now - 1}), makeDeadline('paper_update', '2026-10-09T12:00:00Z'), makeDeadline('camera_ready', '2026-10-10T12:00:00Z')], 'closed', null],
  ['organizer proposal without paper information', [makeDeadline('workshop_proposal', '2026-10-08T12:00:00Z')], 'unknown', null],
  ['ARR commitment alone', [makeDeadline('commitment', '2026-10-08T12:00:00Z')], 'unknown', null],
  ['deadline unannounced', [], 'unknown', null],
  ...['workshop_paper', 'poster', 'extended_abstract', 'discussion_paper', 'journal_paper', 'resource_paper', 'special_session_paper']
    .map(type => [type, [makeDeadline(type, '2026-11-01T12:00:00Z')], 'opportunity', type]),
];

for (const [name, details, kind, action] of fixtures) {
  test(`route: ${name}`, () => {
    const state = computeSubmissionState(details, '2027-06-01', '2027-06-03', 'confirmed', now, TYPES);
    assert.equal(state.kind, kind);
    assert.equal(state.action?.type ?? null, action);
    if (state.action) assert.equal(state.action, state.milestone, 'summary and countdown share the action');
  });
}

test('a passed estimate stays open for two weeks, a passed deadline does not (ADR-078)', () => {
  const day = 24 * 3600e3;
  const guessed = {estimated: true, grace: 14};
  const ago = (days, extra = {}) => ({time: now - days * day, ...extra});
  const state = (...details) => computeSubmissionState(details, '2027-06-01', '2027-06-03', 'confirmed', now, TYPES);
  const guess = state(paper(ago(3, guessed)));
  assert.deepEqual([guess.kind, guess.action.overdue, guess.action.time], ['estimated', true, now - 3 * day]);
  assert.match(guess.description, /^Our estimated date has passed/);
  assert.equal(countdownText(guess.action, now), 'any day');
  assert.equal(latestTime(guess.milestone), now + 11 * day, 'the list places it at the end of the two weeks');
  assert.equal(state(paper(ago(14, guessed))).kind, 'closed');
  assert.equal(state(paper(ago(3))).kind, 'closed', 'a published deadline is over at once');
  // A required first step follows the same rule.
  const first = state(gate(ago(3, guessed)), paper(guessed));
  assert.deepEqual([first.kind, first.action.type, first.action.overdue], ['estimated', 'abstract', true]);
  assert.equal(state(gate(ago(15, guessed)), paper()).kind, 'closed', 'nobody knows whether anyone could register');
  // It gives way to another track that is due before those two weeks end.
  const other = (days, extra = {}) => makeDeadline('workshop_paper', new Date(now + days * day).toISOString(), extra);
  assert.equal(state(paper(ago(3, guessed)), other(3)).action.type, 'workshop_paper');
  assert.equal(state(paper(ago(3, guessed)), other(3, guessed)).action.type, 'workshop_paper');
  assert.equal(state(paper(ago(3, guessed)), other(12)).action.type, 'full_paper');
  // Ahead of time nothing changes.
  const ahead = state(paper(guessed));
  assert.deepEqual([ahead.action.overdue, latestTime(ahead.milestone)], [false, ahead.action.time]);
  assert(stepIsOver({time: now}, now) && !stepIsOver({time: now, ...guessed}, now));
  assert(stepIsOver({time: now, estimated: true}, now), 'a decision or a meeting gets no extra days');
  const passedPaper = {type: 'full_paper', time: now, ...guessed};
  const firstStep = (days) => ({type: 'abstract', gate_for: 'full_paper', time: now - days * day, ...guessed});
  assert(!isPassed(passedPaper, [firstStep(1), passedPaper], now), 'both are still expected any day');
  assert(isPassed(passedPaper, [firstStep(15), passedPaper], now), 'without the required first step nobody can submit');
  assert(!isPassed({...passedPaper, time: now + 1}, [firstStep(15)], now), 'a day ahead has not passed');
  assert(!isPassed(passedPaper, [{...firstStep(15), estimated: false, grace: 0}], now), 'authors who registered in time can still submit');
  assert(!isPassed({time: now, grace: 1}, [{type: 'poster', time: 0}], now), 'an unrelated step closes nothing');
  // Close to the meeting the generator allows fewer days.
  assert.equal(latestTime(state(paper(ago(2, {estimated: true, grace: 4}))).action), now + 2 * day);
  assert.equal(state(paper(ago(4, {estimated: true, grace: 4}))).kind, 'closed');
  assert.equal(latestTime(null), Infinity);
});

test('papers registered in time keep a venue listed (ADR-080)', () => {
  const state = (...details) => computeSubmissionState(details, '2027-06-01', '2027-06-03', 'confirmed', now, TYPES);
  const kind = (...details) => state(...details).kind;
  const passed = (days, extra = {}) => gate({time: now - days * DAY, ...extra});
  const due = (days, extra = {}) => paper({time: now + days * DAY, ...extra});
  // The venue stands under the date of the paper; the description names the day of the first step.
  const left = state(passed(2, {day: '2026-10-04'}), due(5));
  assert.deepEqual([left.kind, left.action.type, left.action.time, left.action.overdue], ['registered', 'full_paper', now + 5 * DAY, false]);
  assert.equal(left.description, 'The required first step closed on Oct 4. Only papers registered by then can still be submitted.');
  // At most 31 days lie between the two steps; a longer gap means a review in between.
  assert.equal(kind(passed(10), due(21)), 'registered');
  assert.equal(kind(passed(10), due(22)), 'closed');
  assert.equal(kind(passed(1 / 24), due(8 / 24)), 'registered', 'both steps on the same day');
  // Our own estimate of a first step is no evidence that anyone could register.
  const guessed = {estimated: true, grace: 14};
  assert.equal(kind(passed(15, guessed), due(5)), 'closed');
  assert.equal(kind(passed(3, guessed), due(5)), 'estimated', 'within its extra days it is still to come');
  // An estimated paper date keeps its extra days.
  assert.equal(kind(passed(3), due(5, guessed)), 'registered');
  const late = state(passed(10), due(-3, guessed));
  assert.deepEqual([late.kind, late.action.overdue, countdownText(late.action, now), latestTime(late.action)], ['registered', true, 'any day', now + 11 * DAY]);
  assert.equal(kind(passed(20), due(-14, guessed)), 'closed');
  // A track that is open to everyone comes first, also when it is due later.
  const short = (days, extra = {}) => makeDeadline('short_paper', new Date(now + days * DAY).toISOString(), extra);
  assert.deepEqual([state(passed(2), due(5), short(60)).action.type, kind(passed(2), due(5), short(60))], ['short_paper', 'opportunity']);
  // Two such papers: the one due first. Each goes with its own first step.
  const shortGate = (days) => makeDeadline('late_abstract', new Date(now - days * DAY).toISOString(), {gate_for: 'short_paper'});
  assert.equal(state(passed(2), due(5), shortGate(1), short(4)).action.type, 'short_paper');
  const routes = registeredRoutes([passed(2), due(5), shortGate(40), short(4)], now, TYPES);
  assert.deepEqual([...routes].map((route) => [route.type, route.gate.type].join()), ['full_paper,abstract']);
});

test('papers with several required first steps (ADR-080)', () => {
  const kind = (...details) => computeSubmissionState(details, '2027-06-01', '2027-06-03', 'confirmed', now, TYPES).kind;
  const title = (days) => makeDeadline('registration', new Date(now + days * DAY).toISOString(), {gate_for: 'full_paper'});
  const abstract = (days) => gate({time: now + days * DAY});
  const due = paper({time: now + 5 * DAY});
  assert.equal(kind(title(1), abstract(3), due), 'opportunity');
  assert.equal(kind(title(-1), abstract(3), due), 'registered', 'one of them has closed');
  assert.equal(kind(title(-4), abstract(-1), due), 'registered');
  // The order in which the data lists the steps means nothing.
  assert.equal(kind(title(-40), abstract(-1), due), kind(abstract(-1), title(-40), due));
});

test('main papers closed: only other tracks still take new work (ADR-080)', () => {
  const closedBy = (...details) => mainPapersClosedBy(details, (step) => stepIsOver(step, now))?.type ?? null;
  const ago = (days, extra = {}) => ({time: now - days * DAY, ...extra});
  const workshop = makeDeadline('workshop_paper', '2026-12-01T12:00:00Z');
  const track = (type, extra) => makeDeadline(type, '2026-11-20T12:00:00Z', extra);
  assert.equal(closedBy(paper(), workshop), null);
  assert.equal(closedBy(paper(ago(1)), workshop), 'full_paper');
  assert.equal(closedBy(gate(ago(1)), paper(), workshop), 'abstract', 'a paper goes with its first step');
  assert.equal(closedBy(gate(ago(8)), paper(ago(1)), workshop), 'abstract', 'the first of the two closed it');
  assert.equal(closedBy(makeDeadline('short_paper', '2026-10-01T12:00:00Z'), workshop), null, 'a venue without main papers');
  // Full, regular and journal papers all count; the last one to close gives the day.
  assert.equal(closedBy(paper(ago(1)), track('journal_paper'), workshop), null);
  assert.equal(closedBy(paper(ago(1)), track('regular_paper'), workshop), null);
  assert.equal(closedBy(paper(ago(3)), track('journal_paper', ago(1)), track('regular_paper', ago(2)), workshop), 'journal_paper');
  // An estimated main paper is still to come in its extra days.
  assert.equal(closedBy(paper(ago(3, {estimated: true, grace: 14})), workshop), null);
  assert.equal(closedBy(paper(ago(14, {estimated: true, grace: 14})), workshop), 'full_paper');
  // A Plan B asks for the day of the decision, when nothing gets extra days.
  const after = (day, ...details) => mainPapersClosedBy(details, (step) => step.time <= Date.parse(day))?.type ?? null;
  assert.equal(after('2026-10-25T12:00:00Z', gate(), paper(), workshop), 'abstract');
  assert.equal(after('2026-10-25T12:00:00Z', paper(), workshop), null);
  assert.equal(after('2026-11-03T12:00:00Z', paper({estimated: true, grace: 14}), workshop), 'full_paper');
});

test('Plan B keeps what a paper can still go to after the decision (ADR-064, ADR-078)', () => {
  const papers = new Set(['full_paper', 'short_paper', 'workshop_paper']);
  const decision = Date.parse('2026-10-25T12:00:00Z');
  const kept = (...details) => [...routesAfter(details, decision, papers)].map((item) => item.type).join();
  const workshop = makeDeadline('workshop_paper', '2026-12-01T12:00:00Z');
  const camera = makeDeadline('camera_ready', '2026-10-09T12:00:00Z');
  assert.equal(kept(paper(), workshop), 'full_paper,workshop_paper');
  assert.equal(kept(gate(), paper(), workshop, camera), 'workshop_paper,camera_ready', 'a first step that closes before it takes its paper along');
  assert.equal(kept(paper({time: decision}), workshop), 'workshop_paper');
  assert.equal(kept(makeDeadline('poster', '2026-10-20T12:00:00Z')), 'poster', 'only paper routes are judged');
  // The row then shows the step that is left, still counted from today.
  const open = makeDeadline('workshop_paper', '2026-12-01T12:00:00Z', {open_observed_on: '2026-10-05'});
  const state = computeSubmissionState(routesAfter([gate(), paper(), open], decision, papers), '2027-06-01', '2027-06-03', 'confirmed', now, papers);
  assert.deepEqual([state.kind, state.action.type], ['open', 'workshop_paper']);
  // A rejected paper was never registered, so a first step that has closed ends the route (ADR-080).
  const registered = [gate({time: now - DAY}), paper({time: now + 20 * DAY})];
  assert.equal(computeSubmissionState(registered, '2027-06-01', '2027-06-03', 'confirmed', now, papers).kind, 'registered');
  assert.equal(kept(...registered), '');
});

test('the decision to wait for is the next one ahead', () => {
  const types = new Set(['notification', 'second_cycle_notification']);
  const first = makeDeadline('notification', '2026-10-01T12:00:00Z');
  const second = makeDeadline('second_cycle_notification', '2026-12-01T12:00:00Z');
  assert.equal(nextDecision([second, first], now, types), second);
  assert.equal(nextDecision([second, {...first, time: now + 1}], now, types).type, 'notification');
  assert.equal(nextDecision([first], now, types), first, 'a passed decision still names the venue of an old link');
  assert.equal(nextDecision([paper()], now, types), null);
});

test('meeting start and end close every route', () => {
  const details = [paper()];
  assert.equal(computeSubmissionState(details, '2026-10-01', '2026-10-09', 'confirmed', now, TYPES).kind, 'ongoing');
  assert.equal(computeSubmissionState(details, '2026-09-01', '2026-09-03', 'confirmed', now, TYPES).kind, 'past');
});

test('time-range window includes its last instant and nothing without a time (ADR-051)', () => {
  const now = Date.parse('2026-11-14T12:00:00Z');
  const day = 24 * 60 * 60 * 1000;
  assert.deepEqual([...WITHIN_DAYS], [30, 90, 180]);
  assert.equal(withinWindow(now + 30 * day, now, 30), true, 'exactly at the horizon is inside');
  assert.equal(withinWindow(now + 30 * day + 1, now, 30), false);
  assert.equal(withinWindow(now + 400 * day, now, 0), true, '0 means Any');
  assert.equal(withinWindow(undefined, now, 90), false, 'no next action, no match');
  assert.equal(withinWindow(NaN, now, 0), true);
});

test('countdown urgency: final under 48 h, soon under 7 days, estimates stay calm', () => {
  const now = Date.UTC(2026, 10, 21, 12);
  const hour = 3600 * 1000;
  assert.equal(urgencyLevel(now + 47 * hour, now), 'final');
  assert.equal(urgencyLevel(now + 48 * hour, now), 'soon');
  assert.equal(urgencyLevel(now + 7 * 24 * hour - 1, now), 'soon');
  assert.equal(urgencyLevel(now + 7 * 24 * hour, now), 'calm');
  assert.equal(urgencyLevel(now + 5 * hour, now, true), 'calm');
  assert.equal(urgencyLevel(now - hour, now), 'calm');
});

test('timeline: the paper route ahead, then a sent paper, then other submissions (ADR-074)', () => {
  const now = Date.UTC(2026, 11, 24);
  const at = (month, day) => Date.UTC(2027, month - 1, day);
  const past = Date.UTC(2026, 10, 1);
  const papers = new Set(['full_paper', 'regular_paper', 'short_paper']);
  const dates = (details, start = '2027-07-01', confidence = 'confirmed') => timelineDates(details, start, confidence, now, TYPES, papers);
  const type = (item) => item && item.type;
  // The main paper wins over an earlier short one, with its own gate and the decision after it.
  const full = dates([{type: 'short_paper', time: at(1, 5)}, {type: 'full_paper', time: at(2, 1)},
    {type: 'abstract', time: at(1, 25), gate_for: 'full_paper'}, {type: 'notification', time: at(1, 20)}, {type: 'notification', time: at(4, 1)}]);
  assert.deepEqual([type(full.submission), type(full.first), full.decision.time], ['full_paper', 'abstract', at(4, 1)]);
  // Second round: the first round's decision is not the answer to it.
  const rounds = dates([{type: 'full_paper', time: past}, {type: 'notification', time: now - 1},
    {type: 'regular_paper', time: at(2, 18)}, {type: 'second_cycle_notification', time: at(4, 1)}]);
  assert.deepEqual([type(rounds.submission), type(rounds.decision)], ['regular_paper', 'second_cycle_notification']);
  // A sent paper outranks a poster call; without a decision date it does not.
  const poster = {type: 'poster', time: at(3, 1)};
  assert.equal(dates([{type: 'full_paper', time: past}, {type: 'notification', time: at(1, 13)}, poster]).submission.time, past);
  assert.equal(type(dates([{type: 'full_paper', time: past}, poster]).submission), 'poster');
  assert.equal(dates([{type: 'full_paper', time: past}]).submission, null);
  assert.equal(dates([], '2027-07-01', 'estimated').conference.estimated, true);
  // Our own date has just passed, so the paper is still to come (ADR-078).
  const guess = {type: 'full_paper', time: now - 5 * 24 * 3600e3, estimated: true, grace: 14};
  assert.equal(dates([guess, {type: 'notification', time: at(4, 1)}, poster]).submission, guess);
  assert.equal(type(dates([{...guess, time: now - 15 * 24 * 3600e3}, poster]).submission), 'poster');
  assert.equal(dates([], '2026-12-24'), null, 'a meeting that has started is left out');
});

test('timeline: one line per edition to submit to or waiting for (ADR-074)', () => {
  const now = 100;
  const edition = (id, submission, conference) => ({id, dates: {submission: submission && {time: submission}, conference: {time: conference}}});
  const ids = (list) => [...timelineEditions(list, now)].map((item) => item.id).join();
  assert.equal(ids([edition('b', 400, 500), edition('a', 50, 200), edition('c', 700, 800)]), 'a,b');
  assert.equal(ids([edition('b', null, 500), edition('a', null, 200)]), 'a', 'no submission at all: the next meeting');
  assert.equal(ids([{id: 'x', dates: null}]), '');
  const overdue = edition('o', 50, 300);
  Object.assign(overdue.dates.submission, {estimated: true, grace: 14});
  assert.equal(ids([overdue, edition('b', 400, 500)]), 'o', 'an estimate that has just passed is still the next one');
});

test('timeline: month marks thin out and labels never touch (ADR-074)', () => {
  const start = Date.UTC(2026, 11, 24);
  const end = Date.UTC(2027, 8, 27);
  const months = (width) => [...monthTicks(start, end, width)].map((time) => new Date(time).getUTCMonth() + 1);
  assert.deepEqual(months(900), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(months(340), [1, 3, 5, 7, 9]);
  assert.deepEqual([...spreadLabels([50, 150], [40, 40], 200)], [30, 130], 'centred when there is room');
  assert.deepEqual([...spreadLabels([50, 60, 195], [40, 40, 40], 200)], [30, 76, 160]);
  assert.deepEqual([...spreadLabels([190, 195], [40, 40], 200)], [114, 160], 'pushed back from the edge');
});
