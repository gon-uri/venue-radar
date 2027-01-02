// Where everything stands on the radar (ADR-083): the scale, the rings and the names.
// No DOM access, so it is unit-tested in Node (tests/js/plot.test.mjs); radar.js draws it.

// Today is the edge on the left and the way to the right is time. Near dates get more
// room, and a short range is drawn evenly. lead: days until the day of the question;
// longest: days until the last date of a path.
function radarView(days, lead = 0, longest = 0) {
  const range = Math.max(days ? lead + days + 1 : Math.max(365, lead + 185), longest);
  return { range, exp: range > 300 ? .6 : range > 120 ? .72 : range > 45 ? .85 : 1 };
}

// All rings share one centre left of the panel, like the ripples of the logo. A ring is
// named by its apex, where it crosses the middle; above and below it bends back. With
// many rows the field on the left is part of a wider circle, or its outer rows would
// lose their room: they give up 18px at most.
const tenth = (value) => Math.round(value * 10) / 10;
function sourceRadius(source, rowsHeight, unit = 1) {
  return tenth(Math.max(source + 24, (rowsHeight / 2) ** 2 / (36 * unit) + 9 * unit));
}
function radarFrame({ width, source, radius = source + 24, margin, top, bottom }, view, now) {
  const end = width - margin;
  const centre = source - radius;
  const apex = (time) => source + (end - source) * Math.max(0, (time - now) / (view.range * DAY_MS)) ** view.exp;
  const bend = (at, y) => centre + Math.sqrt(Math.max(0, (at - centre) ** 2 - (y - bottom / 2) ** 2));
  const turn = (at, from, to, clockwise) => {
    const radius = tenth(at - centre);
    return `${tenth(bend(at, from))},${tenth(from)}A${radius},${radius} 0 0 ${clockwise} ${tenth(bend(at, to))},${tenth(to)}`;
  };
  return {
    width, source, bottom, apex, bend,
    row: (index, count) => top + (index + .5) * (bottom - top) / count,
    arc: (at, from = 0, to = bottom) => `M${turn(at, from, to, 1)}`,
    sector: (at, until) => `M${turn(until, 0, bottom, 1)}L${turn(at, bottom, 0, 0)}Z`,
  };
}

// The rings: the first of every month, or every week in a short range. The ring after
// one week is always there, because "due this week" ends on it.
const ringMonth = new Intl.DateTimeFormat("en", { month: "short" });
const ringDay = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });
function radarTicks(now, { range }) {
  const today = new Date(now);
  const day = (months, days) => new Date(today.getFullYear(), today.getMonth() + months, days);
  const limit = now + range * DAY_MS;
  const ticks = [{ time: now + 7 * DAY_MS, label: "1 week" }];
  if (range > 100) {
    for (let month = 1; day(month, 1) <= limit; month += 1) {
      const first = day(month, 1);
      const year = first.getMonth() === 0;
      ticks.push({ time: first.getTime(), label: year ? String(first.getFullYear()) : ringMonth.format(first), year });
    }
  } else {
    const step = range > 45 ? 14 : 7;
    for (let days = 7 + step; day(0, today.getDate() + days) <= limit; days += step) {
      const date = day(0, today.getDate() + days);
      ticks.push({ time: date.getTime(), label: ringDay.format(date) });
    }
  }
  return ticks.filter(({ time }) => time <= limit).sort((a, b) => a.time - b.time);
}

// Labels on one line, centred on their places: those that matter come first, and one
// that would touch another or leave the line is left out. items: { x, width, first }.
function fitLabels(items, from, to, gap = 8) {
  const taken = [];
  const fits = ({ x, width }) => x - width / 2 >= from && x + width / 2 <= to
    && taken.every(([start, end]) => x + width / 2 + gap <= start || x - width / 2 - gap >= end);
  return new Set([...items].sort((a, b) => Boolean(b.first) - Boolean(a.first)).filter((item) => {
    if (!fits(item)) return false;
    taken.push([item.x - item.width / 2, item.x + item.width / 2]);
    return true;
  }));
}

// Marks of one row with almost the same date lean apart a little, up and down in turn.
function leanApart(places, near = 8, lean = 3.4) {
  let before = null;
  return places.map((x) => {
    const shift = before && x - before.x < near ? (before.shift > 0 ? -lean : lean) : 0;
    before = { x, shift };
    return shift;
  });
}

const meets = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];  // boxes: [left, top, right, bottom]

// A name stands beside its mark where it covers nothing: right, left, above or below.
// The most important venues choose first. Level 2 and more may stand over up to three
// marks of a lower level, which step back; in a crowded picture the others only stand
// on the right, where nobody mistakes a name for a neighbour's. A venue with marks in
// several rows is named at the first one that has room.
// names: { marks, width, leftOnly } in order of importance; marks and dots: { x, y, level }.
function placeNames(names, dots, { frame, unit = 1, key = null }) {
  const taken = key ? [key] : [];
  const behind = new Set();
  const places = new Map();
  const crowded = names.length > 60;
  const inside = ([x1, y1, x2, y2]) => x2 <= frame.width - 6 && y1 >= -2 && y2 <= frame.bottom + 3
    && x1 >= frame.bend(frame.source, (y1 + y2) / 2) + 6;
  const boxes = dots.map((dot) => [dot, [dot.x - 5.5 * unit, dot.y - 5.5 * unit, dot.x + 5.5 * unit, dot.y + 5.5 * unit]]);
  names.forEach(({ marks, width, leftOnly }) => marks.some((mark) => {
    if (behind.has(mark)) return false;
    const { x, y, level } = mark;
    const box = (x1, y1, x2, y2) => [x + x1 * unit, y + y1 * unit, x + x2 * unit, y + y2 * unit];
    const w = width / unit;
    const right = { box: box(7, -7, 11 + w, 6), x: 8, y: 4.2, anchor: "start" };
    const left = { box: box(-22 - w, -7, -7, 6), x: -8, y: 4.2, anchor: "end" };
    const above = { box: box(-4, -19, w, -7), x: -3, y: -8.5, anchor: "start" };
    const below = { box: box(-4, 7, w, 19), x: -3, y: 16.5, anchor: "start" };
    const spots = leftOnly ? [left] : level > 1 ? [right, left, above, below] : level ? [right, left] : crowded ? [right] : [right, above, below];
    let best = null;
    for (const spot of spots) {
      if (!inside(spot.box) || taken.some((other) => meets(spot.box, other))) continue;
      const under = boxes.filter(([dot, own]) => dot !== mark && meets(spot.box, own)).map(([dot]) => dot);
      if (under.length && (level < 2 || spot === left || under.length > 3 || under.some((dot) => dot.level >= level))) continue;
      if (!best || under.length < best.under.length) best = { ...spot, under };
      if (!under.length) break;
    }
    if (!best) return false;
    best.under.forEach((dot) => behind.add(dot));
    taken.push(best.box);
    places.set(mark, { x: x + best.x * unit, y: y + best.y * unit, anchor: best.anchor });
    return true;
  }));
  behind.forEach((dot) => places.delete(dot));
  return { places, behind };
}

// The dates of a path stand on its own line: right of their mark, or left of it where the
// next mark or the end of the line is too close, and then well away from the mark before.
// A date may have a shorter text (widths, the best first); what finds no place is left out.
// dates: { x, widths, from } in order; from: the first mark, if several share one text.
function placeDates(dates, start, end, unit = 1) {
  let used = start + 4 * unit;
  return dates.map(({ x, widths, from = x }, index) => {
    const next = dates[index + 1];
    const until = (next ? next.from ?? next.x : end) - 18 * unit;
    const which = widths.findIndex((width) => x + width < until || from - 8 * unit - width > used);
    const right = which >= 0 && x + widths[which] < until;
    used = x + (right ? widths[which] + 20 * unit : 18 * unit);
    return which < 0 ? null : { which, x: right ? x + 8 * unit : from - 8 * unit, anchor: right ? "start" : "end" };
  });
}

// The dates along the way of the venue that is pointed at stand between the other marks:
// beside their own, above or below it, where they cover nothing of this venue. What comes
// after the last ring (far) is written at the right end.
// dates: { x, width, far }; taken: boxes in use; limits of the row: { y, from, to, bottom }.
function placeWay(dates, taken, { y, from, to, bottom }, unit = 1) {
  const used = [...taken];
  return dates.map(({ x, width, far }) => {
    const middle = Math.max(from + width / 2, Math.min(x, to - width / 2));
    const around = (down) => [[middle, down, "middle"], [x - 4 * unit, down, "start"], [x + 4 * unit, down, "end"]];
    const spots = far ? [[to, 4.2, "end"], [to, -9, "end"], [to, 18, "end"]] : [[x + 8 * unit, 4.2, "start"], ...around(-9), ...around(18)];
    for (const [at, down, anchor] of spots) {
      const left = at - { start: 0, middle: width / 2, end: width }[anchor];
      const box = [left - 4 * unit, y + (down - 10) * unit, left + width + 4 * unit, y + (down + 3) * unit];
      if (left < from || left + width > to || box[1] < 0 || box[3] > bottom + 4 || used.some((other) => meets(box, other))) continue;
      used.push(box);
      return { x: at, y: y + down * unit, anchor, left };
    }
    return null;
  });
}
