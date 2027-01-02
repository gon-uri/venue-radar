// Unit tests for the filter answers in assets/logic.js (ADR-081).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../../assets/logic.js', import.meta.url), 'utf8');
const context = vm.createContext({Intl, Date});
vm.runInContext(`${source}\nthis.api = {searchable, parseSearch, matchesTerm, findTerm, matchReasons};`, context);
const {searchable: hay, parseSearch, matchesTerm, findTerm, matchReasons} = context.api;
const found = (text, term) => { const place = findTerm(text, term); return place ? text.slice(...place) : null; };

test('the searched word is found where it stands, accents and all', () => {
  assert.equal(found('Montréal, Canada', 'montreal'), 'Montréal');
  assert.equal(found('Linko\u0308ping, Sweden', 'linkoping'), 'Linko\u0308ping', 'an accent stored on its own stays with its letter');
  assert.equal(found('Neuroimaging & brain mapping', 'imaging'), 'imaging', 'inside a word from five letters on');
  assert.equal(found('Probabilistic & causal ML', 'usa'), null, 'whole words only for short names');
  assert.equal(found('Seattle, USA', 'usa'), 'USA');
  assert.equal(found('Time series', 'time series'), 'Time series');
  assert.equal(found('NLP & LLMs', 'nlp llm'), 'NLP & LLM', 'signs between two words count as a space');
  assert.equal(found('Graphs & graphics', 'graphics'), 'graphics');
  assert.equal(found('Explainability & trust', 'explainable'), 'Explainability', 'a word found by its stem is marked whole');
  assert.equal(found('Graph neural networks', 'network'), 'network');
  assert.equal(found('FAccT 2027', 'ct'), null, 'two letters never match inside a word');
  assert.equal(found('', 'ai'), null);
});

test('what is marked is exactly what the search matches', () => {
  const texts = ['AISTATS 2027', 'Graph neural networks', 'U.S.A.', 'Rio de Janeiro, Brazil', 'S+SSPR / CNS*', 'Kyōto', 'Human-AI interaction',
    'Robustness & safety', 'São Paulo', 'IEEE/ACM IROS', 'Straße 7'];
  const terms = ['ai', 'us', 'graph', 'networks', 'network', 'neural network', 'kyoto', 'sspr', 'cns', 'safety', 'interaction', 'sao paulo', '2027', 'rio', 'iros'];
  for (const text of texts) for (const term of terms) {
    assert.equal(Boolean(findTerm(text, term)), matchesTerm(hay(text), term), `${term} in ${text}`);
  }
});

// A row on Upcoming Deadlines has room for two topics; what it cannot say itself is added.
const names = new Map([['xai', 'Explainability Explainability & Interpretability'], ['fair', 'Fairness & accountability'], ['ml', 'Machine learning'],
  ['ts', 'Time series'], ['rl', 'Reinforcement learning'], ['causal', 'Probabilistic & causal ML']].map(([topic, name]) => [topic, hay(name)]));
const FIELD = 'Complex Systems, Time Series & Signals';
function reasons(query, {chosen = [], own = ['ml', 'rl'], further = [], places = 2, seen = '', text = '', region = ''} = {}) {
  const topics = [...own, ...further];
  const answer = matchReasons({chosen: chosen.map((choice) => new Set(choice)), terms: parseSearch(query), own, places, topics, names,
    fields: [hay(FIELD)], region: hay(region), seen: hay(seen), haystack: hay([seen, text, region, FIELD, ...topics.map((topic) => names.get(topic))].join(' '))});
  const plain = JSON.parse(JSON.stringify(answer));
  return {order: plain.order, added: plain.reasons.map(({topic, region: place, field, words}) => topic || (place && 'region') || (field !== undefined && 'field') || words)};
}
const added = (...args) => reasons(...args).added;

test('a row that speaks for itself adds nothing', () => {
  assert.deepEqual(reasons(''), {order: ['ml', 'rl'], added: []});
  assert.deepEqual(added('kyoto', {seen: 'IJCAI 2027 Kyoto, Japan'}), []);
  assert.deepEqual(added('', {chosen: [['ml', 'xai']]}), [], 'one of the chosen topics is in sight');
  assert.deepEqual(added('', {chosen: [['xai']]}), [], 'never a topic the venue does not have');
});

test('its own topics that answer most stand first', () => {
  const own = ['ml', 'rl', 'fair', 'ts'];
  assert.deepEqual(reasons('time series', {own}), {order: ['ts', 'ml', 'rl', 'fair'], added: []});
  assert.deepEqual(reasons('time series', {own, chosen: [['fair']]}), {order: ['ts', 'fair', 'ml', 'rl'], added: []}, 'two words against one choice');
  assert.deepEqual(reasons('fairness', {own, chosen: [['ml', 'fair']]}).order, ['fair', 'ml', 'rl', 'ts'], 'two answers in one topic');
});

test('each choice and each word finds something in sight', () => {
  const further = ['fair', 'ts', 'xai'];
  assert.deepEqual(added('', {chosen: [['fair']], further}), ['fair']);
  assert.deepEqual(added('', {chosen: [['fair'], ['ts']], further}), ['fair', 'ts'], '"All selected families": one topic of each');
  assert.deepEqual(added('', {chosen: [['fair', 'ts']], further}), ['fair'], '"Any": one is enough');
  assert.deepEqual(added('imaging', {chosen: [['fair']], further, text: 'imaging'}), ['fair', ['imaging']]);
  assert.deepEqual(added('europe', {chosen: [['fair']], further, region: 'Europe'}), ['fair', 'region']);
  assert.deepEqual(added('time series', {chosen: [['fair', 'ts']], further}), ['ts'], 'the topic that answers both comes first');
  // The first tag takes the place of the topic that answered the word, so that one returns.
  assert.deepEqual(reasons('machine reinforcement', {chosen: [['fair']], further}).added, ['fair', 'rl']);
});

test('a searched word names the topic, the region, the field or itself', () => {
  assert.deepEqual(added('fairness', {further: ['fair']}), ['fair']);
  assert.deepEqual(added('interpretability', {further: ['xai']}), ['xai'], 'also by the long name of a topic');
  assert.deepEqual(added('europe', {region: 'Europe'}), ['region']);
  assert.deepEqual(added('north america', {region: 'North America'}), ['region']);
  assert.deepEqual(added('asia', {region: 'Oceania', text: 'Pacific-Asia Conference'}), [['asia']], 'a name is no region');
  assert.deepEqual(added('time series'), ['field'], 'only our name of the field has it');
  assert.deepEqual(added('imaging', {text: 'imaging and sensing'}), [['imaging']]);
});

test('the quoted words are the venue\'s own', () => {
  assert.deepEqual(added('robots', {text: 'robotics and control'}), [['robotics']]);
  assert.deepEqual(added('vision', {text: 'after revision'}), [['revision']], 'found inside a word, so the word is shown');
  assert.deepEqual(added('llm kyoto', {seen: 'Kyoto', text: 'large language models'}), [['large language models']]);
  assert.deepEqual(added('causal inference', {text: 'on causal inference'}), [['causal inference']], 'a phrase stays one');
  assert.deepEqual(added('causal inference', {text: 'inference, then causal'}), [['causal', 'inference']]);
  assert.deepEqual(added('causal inference', {further: ['causal'], text: 'on causal inference'}), [['causal inference']], 'the phrase says more than the topic');
  assert.deepEqual(added('causal inference', {further: ['causal'], text: 'inference'}), ['causal', ['inference']]);
  assert.deepEqual(added('causal europe', {further: ['causal'], region: 'Europe'}), ['causal', 'region']);
});

test('the other tab shows all topics', () => {
  const own = ['ml', 'rl', 'fair', 'ts'];
  assert.deepEqual(added('time series', {own, places: Infinity}), []);
  assert.deepEqual(added('', {own, further: ['xai'], chosen: [['xai']], places: Infinity}), ['xai']);
});
