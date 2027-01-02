// Unit tests for "I have a … ready …" in assets/logic.js (ADR-082).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/logic.js', import.meta.url), 'utf8');
// The rules for one time zone: a day begins at the reader's own midnight.
const rules = (zone) => {
  const before = process.env.TZ;
  process.env.TZ = zone;
  const context = vm.createContext({Intl, Date});
  vm.runInContext(`${source}\nthis.api = {readyOn, reaches, routesFor, answerState, spareText, mainPapersClosedBy, missesDay, officialDay};`, context);
  const wrap = (work) => (...values) => {
    const own = process.env.TZ;
    process.env.TZ = zone;
    try { return work(...values); } finally { process.env.TZ = own; }
  };
  process.env.TZ = before;
  return Object.fromEntries(Object.entries(context.api).map(([name, work]) => [name, wrap(work)]));
};
const DAY = 864e5;
const now = Date.parse('2027-01-02T09:00:00Z');
const PAPERS = new Set(['full_paper', 'regular_paper', 'journal_paper']);
const ALL = new Set([...PAPERS, 'short_paper', 'workshop_paper', 'abstract', 'poster']);
// As the page stores them: the instant and the organizers' own day.
const step = (type, day, hour = '23:59:59-12:00', extra = {}) => ({type, day, time: Date.parse(`${day}T${hour}`), ...extra});
const dayOnly = (type, day, extra = {}) => step(type, day, '23:59:59-12:00', {approximate_time: true, ...extra});
const guess = (type, day, extra = {}) => dayOnly(type, day, {estimated: true, grace: 14, ...extra});
const names = (list) => [...list].map((item) => item.type).join();
const stockholm = rules('Europe/Stockholm');
const ask = (iso, types = PAPERS, extra = {}) => ({types, ...stockholm.readyOn(iso, now), ...extra});
const venue = {start: '2027-08-01', end: '2027-08-05', confidence: 'confirmed'};
const answer = (details, question, moment = now) => {
  const state = stockholm.answerState(details, venue, moment, question, ALL);
  return [state.kind, state.action?.type ?? null, state.paper?.type ?? null];
};

test('a day is one on the reader\'s calendar, and still ahead', () => {
  const day = stockholm.readyOn('2027-03-15', now);
  assert.equal(new Date(day.from).toISOString(), '2027-03-14T23:00:00.000Z');
  assert.equal(new Date(day.day).toISOString(), '2027-03-15T12:00:00.000Z');
  assert.equal(new Date(rules('America/Los_Angeles').readyOn('2027-03-15', now).from).toISOString(), '2027-03-15T07:00:00.000Z');
  for (const wrong of ['', null, undefined, 'now', '2027-3-15', '2027-02-30', '2027-13-01', '2027-03-15T00:00', '0027-03-15', '3027-03-15']) assert.equal(stockholm.readyOn(wrong, now), null, String(wrong));
  for (const over of ['2026-12-31', '2027-01-02']) assert.equal(stockholm.readyOn(over, now), null, `${over} is now`);
  assert(stockholm.readyOn('2027-01-03', now));
});

test('a published hour counts on the reader\'s clock, a day without one on the organizers\' calendar', () => {
  const day = ask('2027-03-15');
  const counts = (item, question = day, by = stockholm) => by.reaches(item, question);
  assert(counts(step('full_paper', '2027-03-15')));
  assert(counts(step('full_paper', '2027-03-14')), 'an AoE cutoff on the 14th ends at 12:59 on the 15th in Stockholm');
  assert(!counts(step('full_paper', '2027-03-14', '23:59:59+00:00').time > day.from ? {} : step('full_paper', '2027-03-14', '22:59:59+00:00')), 'over as the day begins');
  assert(!counts(dayOnly('full_paper', '2027-03-14')), 'nobody published that hour');
  assert(counts(dayOnly('full_paper', '2027-03-15')));
  assert(!counts(guess('full_paper', '2027-03-14')), 'an estimate counts by its own day, without its extra days');
  assert(counts(guess('full_paper', '2027-03-15')));
  // In California the same cutoff on the 14th ends before the 15th begins.
  const west = rules('America/Los_Angeles');
  assert(!counts(step('full_paper', '2027-03-14', '23:59:59-07:00'), west.readyOn('2027-03-15', now), west));
  assert(counts(step('full_paper', '2027-03-15', '08:00:00+00:00'), west.readyOn('2027-03-15', now), west));
});

test('an abstract may be due before the paper is ready', () => {
  const abstract = (day, extra) => step('abstract', day, undefined, {gate_for: 'full_paper', ...extra});
  const icml = [abstract('2027-01-14'), step('full_paper', '2027-01-22')];
  assert.deepEqual(answer(icml, ask('2027-01-10')), ['opportunity', 'abstract', null]);
  assert.deepEqual(answer(icml, ask('2027-01-20')), ['opportunity', 'abstract', 'full_paper'], 'register first');
  assert.deepEqual(answer(icml, ask('2027-01-24')), ['early', 'abstract', null], 'the paper itself closes before');
  // Once the abstract has closed, the paper is for those who registered in time.
  const later = Date.parse('2027-01-16T12:00:00Z');
  assert.deepEqual(answer(icml, {types: PAPERS, ...stockholm.readyOn('2027-01-20', later)}, later), ['registered', 'full_paper', null]);
  assert.deepEqual(answer(icml, {types: PAPERS, ...stockholm.readyOn('2027-01-25', later)}, later), ['closed', null, null], 'their paper is too late as well');
  // A review between the two steps: the second is for invited authors.
  const gap = (days) => [abstract('2027-02-01'), step('full_paper', new Date(Date.parse('2027-02-01') + days * DAY).toISOString().slice(0, 10))];
  assert.deepEqual(answer(gap(31), ask('2027-02-03')), ['opportunity', 'abstract', 'full_paper']);
  assert.deepEqual(answer(gap(32), ask('2027-02-03')), ['early', 'abstract', null]);
  assert.deepEqual(answer([abstract('2027-02-01', {estimated: true, grace: 14}), guess('full_paper', '2027-02-08')], ask('2027-02-05')), ['estimated', 'abstract', 'full_paper']);
});

test('a Plan B does not register a paper that is under review elsewhere', () => {
  const plan = ask('2027-05-04', PAPERS, {strict: true});
  const abstract = step('abstract', '2027-05-01', undefined, {gate_for: 'full_paper'});
  assert.deepEqual(answer([abstract, step('full_paper', '2027-05-09')], plan), ['early', 'abstract', null]);
  assert.deepEqual(answer([{...abstract, day: '2027-05-04', time: Date.parse('2027-05-04T23:59:59-12:00')}, step('full_paper', '2027-05-09')], plan), ['opportunity', 'abstract', null], 'due the day after the decision');
  const closed = [step('abstract', '2026-12-20', undefined, {gate_for: 'full_paper'}), step('full_paper', '2027-01-10')];
  assert.deepEqual(answer(closed, {types: PAPERS}), ['registered', 'full_paper', null]);
  assert.deepEqual(answer(closed, ask('2027-01-08', PAPERS, {strict: true})), ['closed', null, null], 'never registered, so no Plan B');
});

test('a venue that drops out says why', () => {
  const poster = step('poster', '2027-04-20');
  assert.deepEqual(answer([step('full_paper', '2027-02-01'), poster], {types: PAPERS}), ['opportunity', 'full_paper', null], 'ready now');
  assert.deepEqual(answer([step('full_paper', '2026-11-01'), poster], {types: PAPERS}), ['other', 'poster', null], 'no full paper any more');
  assert.deepEqual(answer([poster], ask('2027-03-15')), ['other', 'poster', null], 'it never took full papers');
  assert.deepEqual(answer([step('full_paper', '2026-11-01')], ask('2027-03-15')), ['closed', null, null]);
  assert.deepEqual(answer([], ask('2027-03-15')), ['unknown', null, null], 'nothing published yet');
  // Of several routes, the last one that closes before the day.
  const routes = [step('full_paper', '2027-01-20'), step('journal_paper', '2027-03-01'), step('regular_paper', '2027-02-01'), poster];
  assert.deepEqual(answer(routes, ask('2027-03-15')), ['early', 'journal_paper', null]);
  assert.deepEqual(answer(routes, ask('2027-03-15', ALL)), ['opportunity', 'poster', null]);
  assert.deepEqual(answer([guess('full_paper', '2026-12-28')], ask('2027-01-05')), ['early', 'full_paper', null], 'our estimate has passed, any day now');
  // The tip names the deadline that is too soon: the paper's own, or its first step when
  // the paper itself is due later (here with a review between the two).
  const last = (details, question) => stockholm.answerState(details, venue, now, question, ALL).last.type;
  const first = step('abstract', '2027-01-14', undefined, {gate_for: 'full_paper'});
  assert.equal(last([first, step('full_paper', '2027-01-22')], ask('2027-03-15')), 'full_paper');
  assert.equal(last([first, step('full_paper', '2027-03-20')], ask('2027-03-15')), 'abstract');
  assert.equal(last([step('full_paper', '2027-01-22')], ask('2027-03-15')), 'full_paper');
  // Papers registered in time are nothing new to send: such a venue has closed for the others.
  const sent = [step('abstract', '2026-12-20', undefined, {gate_for: 'full_paper'}), step('full_paper', '2027-01-10')];
  assert.deepEqual(answer(sent, {types: new Set(['poster'])}), ['closed', null, null]);
  const over = {...venue, start: '2026-12-01', end: '2026-12-05'};
  assert.equal(stockholm.answerState([step('full_paper', '2027-02-01')], over, now, ask('2027-01-15'), ALL).kind, 'past');
});

test('only the routes of that kind are taken out of the schedule', () => {
  const details = [step('abstract', '2027-01-14', undefined, {gate_for: 'full_paper'}), step('full_paper', '2027-01-22'), step('workshop_paper', '2027-04-22'), step('notification', '2027-03-01')];
  assert.equal(names(stockholm.routesFor(details, ask('2027-03-15', ALL), ALL)), 'workshop_paper,notification');
  assert.equal(names(stockholm.routesFor(details, ask('2027-01-20', ALL), ALL)), names(details));
  const papersClosed = (iso, extra) => { const question = ask(iso, ALL, extra); return stockholm.mainPapersClosedBy(details, (item, paper) => stockholm.missesDay(item, paper, question))?.type ?? null; };
  assert.equal(papersClosed('2027-01-20'), null, 'the abstract is registered before');
  assert.equal(papersClosed('2027-01-20', {strict: true}), 'abstract');
  assert.equal(papersClosed('2027-03-15'), 'full_paper');
});

test('days to spare are counted on the calendar', () => {
  const spare = (item, question = ask('2027-03-15'), extra = {}) => stockholm.spareText({action: item, ...extra}, question);
  assert.equal(spare(step('full_paper', '2027-03-15')), 'due that day');
  assert.equal(spare(step('full_paper', '2027-03-14')), 'until 12:59 that day', 'the cutoff on the reader\'s own clock');
  assert.equal(spare(step('full_paper', '2027-03-15', '17:00:00+00:00')), 'until 18:00 that day');
  assert.equal(spare(step('full_paper', '2027-03-16')), '1 day to spare');
  assert.equal(spare(step('full_paper', '2027-03-25')), '10 days to spare');
  assert.equal(spare(dayOnly('full_paper', '2027-03-15')), 'due that day');
  assert.equal(spare(guess('full_paper', '2027-03-20')), 'may close first', 'its weeks begin on February 27');
  assert.equal(spare(guess('full_paper', '2027-04-04')), 'may close first');
  assert.equal(spare(guess('full_paper', '2027-04-05')), '~21 days to spare');
  assert.equal(spare(step('abstract', '2027-03-10'), ask('2027-03-15'), {paper: {}}), 'register first');
  // A Plan B counts from the decision, which the sentence names.
  const plan = ask('2027-05-04', PAPERS, {strict: true, decided: Date.parse('2027-05-03T12:00:00Z')});
  assert.equal(spare(step('full_paper', '2027-05-04'), plan), '1 day after it');
  assert.equal(spare(step('full_paper', '2027-05-15'), plan), '12 days after it');
  assert.equal(spare(guess('full_paper', '2027-05-28'), plan), '~25 days after it');
  assert.equal(spare(guess('full_paper', '2027-05-04'), plan), 'may close first');
  // The same day as the decision, printed in another time zone: the answer is the reader's own hour.
  assert.equal(spare(step('full_paper', '2027-05-03'), plan), 'until Tue 13:59');
  // Counted from a decision that is our estimate, every number is one.
  assert.equal(spare(step('full_paper', '2027-05-15'), {...plan, around: true}), '~12 days after it');
  // In Auckland a deadline printed for the day before ends on the day after.
  const auckland = rules('Pacific/Auckland');
  assert.equal(auckland.spareText({action: step('full_paper', '2027-01-14')}, auckland.readyOn('2027-01-15', now)), 'until Sat 00:59');
});
