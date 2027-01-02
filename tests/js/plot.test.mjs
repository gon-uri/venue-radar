// Unit tests for assets/plot.js: where things stand on the radar (ADR-083).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../../assets/${name}`, import.meta.url), 'utf8');
const context = vm.createContext({Intl, Date});
vm.runInContext(`${read('logic.js')}\n${read('plot.js')}\nthis.api = {radarView, radarFrame, radarTicks, sourceRadius, fitLabels, leanApart, placeNames, placeDates, placeWay};`, context);
const {radarView, radarFrame, radarTicks, sourceRadius, fitLabels, leanApart, placeNames, placeDates, placeWay} = context.api;
const DAY = 864e5;
const now = new Date(2027, 0, 2, 9).getTime();
const room = {width: 1084, source: 184, margin: 92, top: 9, bottom: 169};
const near = (a, b, text) => assert(Math.abs(a - b) < .2, `${text || 'about equal'}: ${a} and ${b}`);

test('the range: a year, or what the reader chose, and never less than the last path', () => {
  assert.equal(radarView(0).range, 365);
  assert.equal(radarView(0, 300).range, 485, 'half a year after the chosen day');
  assert.equal(radarView(30).range, 31);
  assert.equal(radarView(90, 72).range, 163, '"due within" counts from the chosen day');
  assert.equal(radarView(0, 0, 420).range, 420, 'the last meeting of a starred venue');
  assert.equal(radarView(0, 0, 200).range, 365);
  assert.deepEqual([0, 180, 90, 30].map((days) => radarView(days).exp), [.6, .72, .85, 1], 'a short range is drawn evenly');
});

test('the scale: today is the edge on the left, later dates lie further right, near ones have more room', () => {
  const frame = radarFrame(room, radarView(0), now);
  near(frame.apex(now), 184);
  near(frame.apex(now - 5 * DAY), 184, 'what has passed stands at the edge');
  near(frame.apex(now + 365 * DAY), 992, 'the range ends where the key begins');
  near(radarFrame(room, radarView(30), now).apex(now + 15.5 * DAY), 588, '30 days are drawn evenly');
  const places = [1, 7, 30, 90, 180, 365].map((days) => frame.apex(now + days * DAY));
  assert(places.every((x, index) => !index || x > places[index - 1]));
  assert(places[2] - places[0] > (places[5] - places[4]) * .5, 'a month now has more room than a month next winter');
});

test('the rings: one centre, symmetrical about the middle, the rows between the edges', () => {
  const frame = radarFrame(room, radarView(0), now);
  const time = now + 60 * DAY;
  const x = (when, y) => frame.bend(frame.apex(when), y);
  near(x(time, 84.5), frame.apex(time), 'the apex is in the middle');
  near(x(time, 9), x(time, 160));
  assert(x(time, 9) < frame.apex(time), 'a ring bends back above and below');
  assert(frame.apex(now) - x(now, 0) > frame.apex(time) - x(time, 0), 'and is flatter further out');
  const rows = [0, 1, 2, 3, 4, 5, 6, 7].map((index) => frame.row(index, 8));
  near(rows[0], 19); near(rows[7], 159);
  assert.match(frame.arc(300), /^M[\d.]+,0A324,324 0 0 1 [\d.]+,169$/);
  assert.match(frame.sector(184, 300), /^M.*A324,324.*L.*A208,208.*Z$/);
});

test('the field on the left keeps room for its outer rows', () => {
  assert.equal(sourceRadius(184, 160), 208, 'eight rows: 24px left of the panel');
  const edge = (source, height, unit = 1) => { const radius = sourceRadius(source, height, unit); return radius - Math.sqrt(radius ** 2 - (height / 2) ** 2); };
  assert(edge(184, 160) < 18);
  near(edge(184, 280), 18, 'fourteen starred venues');
  near(edge(112, 336), 18, 'on a phone');
  near(edge(276, 420, 1.5), 27, 'with letters half as large again');
});

test('the rings are named by month, or by week in a short range', () => {
  const labels = (view) => [...radarTicks(now, view)].map((tick) => tick.label);
  assert.deepEqual(labels(radarView(0)), ['1 week', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', '2028']);
  assert.deepEqual(labels(radarView(30)), ['1 week', 'Jan 16', 'Jan 23', 'Jan 30']);
  assert.deepEqual(labels(radarView(90)), ['1 week', 'Jan 23', 'Feb 6', 'Feb 20', 'Mar 6', 'Mar 20', 'Apr 3']);
  assert.deepEqual([...radarTicks(now, radarView(0))].filter((tick) => tick.year).map((tick) => tick.label), ['2028']);
  const late = new Date(2027, 0, 27).getTime();
  assert.deepEqual([...radarTicks(late, radarView(0))].slice(0, 2).map((tick) => tick.label), ['Feb', '1 week'], 'in the order of time');
});

test('labels on the axis: the important ones first, none touches another', () => {
  const item = (x, width, first) => ({x, width, first});
  const [day, feb, today] = [item(100, 60, true), item(140, 30), item(30, 40, true)];
  assert.deepEqual([...fitLabels([day, feb, today], 0, 400)], [day, today]);
  assert.deepEqual([...fitLabels([feb, day, today], 0, 400)], [day, today], 'whatever their order');
  const far = item(390, 40);
  assert.equal(fitLabels([far], 0, 400).size, 0, 'nothing leaves the line');
  assert.equal(fitLabels([item(100, 20), item(128, 20)], 0, 400, 8).size, 2, '8px apart is enough');
});

test('marks of one day lean apart', () => {
  assert.deepEqual([...leanApart([10, 12, 14, 40])], [0, 3.4, -3.4, 0]);
  assert.deepEqual([...leanApart([10, 30])], [0, 0]);
});

test('names: beside their marks, over none that matters, never over another name', () => {
  const frame = radarFrame(room, radarView(0), now);
  const dot = (x, y, level = 0) => ({x, y, level});
  const at = (names, dots = names.map(({mark}) => mark), key = null) => placeNames(names.map(({mark, ...name}) => ({marks: [mark], ...name})), dots, {frame, key});
  const alone = dot(400, 80, 2);
  assert.deepEqual({...at([{mark: alone, width: 40}]).places.get(alone)}, {x: 408, y: 84.2, anchor: 'start'}, 'to the right when there is room');
  // A neighbour of the same level on the right: the name goes to the left.
  const neighbour = dot(420, 80, 2);
  assert.equal(at([{mark: alone, width: 40}], [alone, neighbour]).places.get(alone).anchor, 'end');
  // Two small ones there: a top venue may stand over them, and they step back.
  const small = [dot(420, 80), dot(430, 80)];
  const over = at([{mark: alone, width: 40}, ...small.map((mark) => ({mark, width: 30}))], [alone, dot(385, 80, 2), dot(400, 62, 2), dot(400, 96, 2), ...small]);
  assert(over.places.has(alone) && over.behind.size === 2 && small.every((mark) => over.behind.has(mark) && !over.places.has(mark)));
  // But over three at most.
  const four = [412, 424, 436, 448].map((x) => dot(x, 80));
  const walls = [dot(385, 80, 2), dot(400, 62, 2), dot(400, 96, 2)];
  assert(at([{mark: alone, width: 60}], [alone, ...walls, ...four.slice(1)]).places.has(alone) && !at([{mark: alone, width: 60}], [alone, ...walls, ...four]).places.has(alone));
  // In a crowded picture a lesser venue only stands on the right.
  const beside = [{mark: small[0], width: 30}];
  const rest = Array.from({length: 60}, () => ({mark: dot(300, 20), width: 2000}));
  assert(at(beside, [small[0], small[1]]).places.has(small[0]) && !at([...beside, ...rest], [small[0], small[1]]).places.has(small[0]));
  // A lesser venue never covers a mark, and nothing leaves the picture or enters the key.
  assert.equal(at([{mark: small[0], width: 30}], [small[0], dot(435, 80), dot(420, 66), dot(425, 92)]).places.size, 0);
  const last = dot(1070, 80, 2);
  assert.equal(at([{mark: last, width: 40}]).places.get(last).anchor, 'end');
  const byKey = dot(950, 20);
  assert(at([{mark: byKey, width: 60}]).places.has(byKey) && !at([{mark: byKey, width: 60}], [byKey], [970, 0, 1084, 60]).places.has(byKey));
  const missed = dot(600, 80);
  assert.equal(at([{mark: missed, width: 40, leftOnly: true}]).places.get(missed).anchor, 'end', 'a venue that closes before the chosen day stands on its side');
  // A venue in two rows is named once: in the first row with room, which here is the second.
  const [crowded, free] = [dot(600, 80), dot(600, 120)];
  const around = [[640, 80], [560, 80], [600, 66], [620, 92]].map(([x, y]) => dot(x, y, 2));
  const twice = placeNames([{marks: [crowded, free], width: 60}], [crowded, free, ...around], {frame}).places;
  assert.deepEqual([...twice.keys()], [free]);
  assert.deepEqual([...placeNames([{marks: [free, crowded], width: 60}], [crowded, free], {frame}).places.keys()], [free]);
  // Many names at once: none overlaps another.
  const crowd = Array.from({length: 80}, (_, index) => ({mark: dot(220 + (index * 97) % 760, 19 + (index % 8) * 20, index % 3), width: 30 + index % 40}));
  const {places} = at(crowd);
  const boxes = [...places].map(([mark, {x, y, anchor}]) => { const {width} = crowd.find((name) => name.mark === mark); const left = anchor === 'end' ? x - width : x; return [left, y - 9, left + width, y + 3]; });
  boxes.forEach((a, index) => boxes.slice(index + 1).forEach((b) => assert(a[0] >= b[2] || a[2] <= b[0] || a[1] >= b[3] || a[3] <= b[1], 'names never touch')));
  assert(places.size > 10);
});

test('dates of a path: on their line, and never mistaken for those of the mark before', () => {
  const at = (dates, end = 1000) => [...placeDates(dates, 200, end)].map((spot) => spot && `${spot.which} ${spot.x} ${spot.anchor}`);
  assert.deepEqual(at([{x: 300, widths: [40]}, {x: 500, widths: [40]}]), ['0 308 start', '0 508 start'], 'right of their marks');
  // No room before the next mark: left of the mark, if the edge leaves room for it.
  assert.deepEqual(at([{x: 300, widths: [40]}, {x: 350, widths: [40]}]), ['0 292 end', '0 358 start']);
  assert.deepEqual(at([{x: 230, widths: [40]}, {x: 280, widths: [40]}]), [null, '0 288 start']);
  // A date left of its mark keeps away from the mark before it, whose date it would seem to be.
  assert.deepEqual(at([{x: 300, widths: [40]}, {x: 380, widths: [40]}, {x: 400, widths: [40]}]), ['0 308 start', null, '0 408 start']);
  // Two marks with one text stand before both; where that is too long, the nearest date stays.
  assert.deepEqual(at([{x: 306, from: 300, widths: [60, 40]}, {x: 372, widths: [40]}]), ['0 292 end', '0 380 start']);
  assert.deepEqual(at([{x: 246, from: 240, widths: [60, 40]}, {x: 312, widths: [40]}]), ['1 254 start', '0 320 start']);
  assert.deepEqual(at([{x: 300, widths: [40]}, {x: 900, widths: [40]}], 940), ['0 308 start', '0 892 end'], 'nothing runs under the key');
});

test('dates along a way: beside their marks, above or below, or left to the tip', () => {
  const row = {y: 100, from: 200, to: 900, bottom: 160};
  const at = (dates, taken = []) => [...placeWay(dates, taken, row)].map((spot) => spot && [spot.x, spot.y, spot.anchor].join(' '));
  assert.deepEqual(at([{x: 400, width: 60}]), ['408 104.2 start']);
  assert.deepEqual(at([{x: 400, width: 60}], [[420, 94, 434, 106]]), ['400 91 middle'], 'above, when the next mark is close');
  assert.deepEqual(at([{x: 400, width: 60}], [[420, 94, 434, 106], [380, 80, 420, 92]]), ['400 118 middle'], 'or below');
  assert.deepEqual(at([{x: 890, width: 60}]), ['870 91 middle'], 'and never beyond the end of the row');
  assert.deepEqual(at([{width: 200, far: true}, {x: 860, width: 60}]), ['900 104.2 end', '860 91 middle'], 'what comes after the last ring stands at the end');
  assert.deepEqual(at([{x: 400, width: 60}], [[300, 60, 500, 130]]), [null]);
  assert.equal(placeWay([{x: 400, width: 60}], [[420, 6, 434, 18]], {...row, y: 12})[0].y, 30, 'the highest row has no room above it');
});
