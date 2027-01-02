// Unit tests for assets/logic.js (pure helpers) with Node's built-in runner:
//   node --test tests/js/*.test.mjs
// No dependencies; the browser suites still cover DOM wiring.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/logic.js', import.meta.url), 'utf8');
const context = vm.createContext({Intl, Date});
vm.runInContext(`${source}\nthis.api = {normalizeSearch, matchesSearch, parseSearch, searchStem, suggestSearch, formatRemaining, countdownText, describeRemaining, submissionTag, submissionFacts, describeInstant, computeSubmissionState, stepIsOver, isPassed, latestTime, routesAfter, nextDecision, withinWindow, WITHIN_DAYS, urgencyLevel, horizonFraction, timelineDates, timelineEditions, monthTicks, spreadLabels};`, context);
const {normalizeSearch, matchesSearch, parseSearch, searchStem, suggestSearch, formatRemaining, countdownText, describeRemaining, submissionTag, submissionFacts, describeInstant, computeSubmissionState, stepIsOver, isPassed, latestTime, routesAfter, nextDecision, withinWindow, WITHIN_DAYS, urgencyLevel, horizonFraction, timelineDates, timelineEditions, monthTicks, spreadLabels} = context.api;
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

test('exact countdowns sharpen to minutes on the last day', () => {
  const now = Date.parse('2026-10-01T00:00:00Z');
  assert.equal(formatRemaining(now + (2 * 24 + 5) * 3600e3, now), '2d 5h');
  assert.equal(formatRemaining(now + (5 * 60 + 20) * 60e3 + 30e3, now), '5h 20m');
  assert.equal(formatRemaining(now + 3 * 3600e3, now), '3h 0m');
  assert.equal(formatRemaining(now + 43 * 60e3 + 59e3, now), '43 min');
  assert.equal(formatRemaining(now + 30e3, now), '<1 min');
  assert.equal(formatRemaining(now - 60e3, now), '<1 min', 'never negative');
  assert.equal(describeRemaining(now + (5 * 60 + 1) * 60e3, now), '5 hours 1 minute left');
  assert.equal(describeRemaining(now + 43 * 60e3, now), '43 minutes left');
  assert.equal(describeRemaining(now + 20e3, now), 'less than a minute left');
});

test('estimated countdowns use one coarse unit', () => {
  const now = Date.parse('2026-10-01T00:00:00Z');
  const days = (count) => now + count * 24 * 3600e3 + 5 * 3600e3;
  assert.equal(countdownText(days(5), now, true), '~5 days');
  assert.equal(countdownText(days(1), now, true), '~1 day');
  assert.equal(countdownText(days(21), now, true), '~3 weeks');
  assert.equal(countdownText(days(150), now, true), '~5 months');
  assert.equal(countdownText(days(616), now, true), '~20 months');
  assert.equal(countdownText(days(800), now, true), '~2 years');
  assert.equal(countdownText(now + 3 * 3600e3, now, true), '~3 hours');
  assert.equal(countdownText(now + 30 * 60e3, now, true), '~1 hour', 'an estimate never claims minutes');
  assert.equal(describeRemaining(now + 30 * 60e3, now, true), 'about 1 hour left, estimated');
  assert.equal(describeRemaining(days(21), now, true), 'about 3 weeks left, estimated');
  // A confirmed day with an unannounced hour keeps exact units behind the tilde.
  assert.equal(countdownText(days(4), now, false, true), '~4d 5h');
  assert.equal(countdownText(days(4), now), '4d 5h');
});

test('row tags name exceptions and the opened row states both facts (ADR-073)', () => {
  const action = {opens_at: '2026-10-10T12:00:00Z'};
  const plain = {action: {}};
  assert.equal(submissionTag({kind: 'opportunity', ...plain}), '');
  assert.equal(submissionTag({kind: 'closed'}), '');
  assert.equal(submissionTag({kind: 'estimated', ...plain}), 'Estimated');
  assert.equal(submissionTag({kind: 'open', ...plain}), 'Open now');
  assert.equal(submissionTag({kind: 'scheduled', action}), 'Opens Oct 10');
  assert.equal(submissionTag({kind: 'unknown'}), 'Deadline unannounced');
  const facts = (state) => [...submissionFacts(state)].map((pair) => pair.join(': '));
  assert.deepEqual(facts({kind: 'opportunity', ...plain}), ['Deadline: confirmed', 'Submission site: opening not verified']);
  assert.deepEqual(facts({kind: 'estimated', ...plain}), ['Deadline: estimated', 'Submission site: opening not verified']);
  assert.deepEqual(facts({kind: 'scheduled', action}), ['Deadline: confirmed', 'Submission site: opens Oct 10']);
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
  ['passed mandatory abstract', [gate({time: now - 1}), paper()], 'closed', null],
  ['exactly expired abstract', [gate({time: now}), paper()], 'closed', null],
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
  assert.equal(submissionTag(guess), 'Estimated');
  assert.equal(latestTime(guess.milestone), now + 11 * day, 'the list places it at the end of the two weeks');
  assert.equal(state(paper(ago(14, guessed))).kind, 'closed');
  assert.equal(state(paper(ago(3))).kind, 'closed', 'a published deadline is over at once');
  // A required first step follows the same rule.
  const first = state(gate(ago(3, guessed)), paper(guessed));
  assert.deepEqual([first.kind, first.action.type, first.action.overdue], ['estimated', 'abstract', true]);
  assert.equal(state(gate(ago(15, guessed)), paper()).kind, 'closed');
  assert.equal(state(gate(ago(3)), paper(guessed)).kind, 'closed');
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
  assert(!isPassed({time: now, grace: 1}, [{type: 'poster', time: 0}], now), 'an unrelated step closes nothing');
  // Close to the meeting the generator allows fewer days.
  assert.equal(latestTime(state(paper(ago(2, {estimated: true, grace: 4}))).action), now + 2 * day);
  assert.equal(state(paper(ago(4, {estimated: true, grace: 4}))).kind, 'closed');
  assert.equal(latestTime(null), Infinity);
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

test('horizon bar: share of a 90-day window left, clamped', () => {
  const now = Date.UTC(2026, 10, 21, 12);
  const day = 24 * 3600 * 1000;
  assert.equal(horizonFraction(now + 45 * day, now), 0.5);
  assert.equal(horizonFraction(now + 200 * day, now), 1);
  assert.equal(horizonFraction(now - day, now), 0);
  assert.equal(horizonFraction(NaN, now), 0);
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
