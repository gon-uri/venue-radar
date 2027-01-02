import assert from 'node:assert/strict';
import {reload} from './ui.mjs';

// Regressions for ADR-083: the radar above the list. Its rows are the filters with their
// numbers, its marks are the venues of the list at their dates, and starred venues show
// their whole path. Where things stand is tested in tests/js/plot.test.mjs.
const START = '2026-12-02T12:00:00Z';
const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
async function ownPage(page, options = {}) {
  const context = await page.context().browser().newContext({viewport: {width: 1440, height: 900}, timezoneId: 'Europe/Stockholm', locale: 'en-US', ...options});
  const own = await context.newPage();
  own.errors = [];
  own.on('pageerror', (error) => own.errors.push(error.message));
  await own.route(/giscus|goatcounter/, (route) => route.abort());
  await own.addInitScript((start) => { Date.now = () => Date.parse(window.testClock || start); }, START);
  return own;
}
const at = (own, clock) => own.evaluate((value) => { window.testClock = value; applyFilters(); }, clock);

// A page that glides to a row has arrived when it stands still.
const glided = (page) => page.evaluate(() => new Promise((done) => {
  let [last, still] = [NaN, 0];
  const look = () => { still = scrollY === last ? still + 1 : 0; last = scrollY; if (still > 12) done(); else requestAnimationFrame(look); };
  look();
}));

// The drawing in words: marks with their row, place and look, and the names beside them.
const picture = (own) => own.evaluate(() => {
  const marks = [...radarLayers.dots.nodes].map(([key, node]) => {
    const [edition, row] = key.split('|');
    return {edition, row, x: +node.getAttribute('cx'), y: +node.getAttribute('cy'), look: node.getAttribute('class')};
  });
  return {marks, names: [...radarLayers.names.children].map((node) => node.textContent), axis: [...radarLayers.ticks.children].map((node) => node.textContent),
    rows: [...document.querySelectorAll('[data-radar-rows] button')].map((button) => button.textContent.trim())};
});
// Names touch neither each other, nor the key, nor the edges.
const crowding = (own) => own.evaluate(() => {
  const area = radar.getBoundingClientRect();
  const key = Object.values(radarKeys).find((list) => list.offsetWidth)?.getBoundingClientRect();
  const boxes = ['names', 'ticks'].flatMap((layer) => [...radarLayers[layer].children]).map((node) => [node.textContent, node.getBoundingClientRect()])
    .filter(([, box]) => box.width);
  const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3.5;  // lines of letters may stand close
  return boxes.flatMap(([text, box], index) => [
    ...(box.left < area.left || box.right > area.right + .5 || box.top < area.top - 3 || box.bottom > area.bottom + 2 ? [`${text} leaves the radar`] : []),
    ...(key && meet(box, key) ? [`${text} under the key`] : []),
    ...boxes.slice(index + 1).filter(([, other]) => meet(box, other)).map(([other]) => `${text} touches ${other}`)]);
});

export async function checkRadar(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const own = await ownPage(page);
  const open = (end = '') => own.goto(base + end).then(() => own.evaluate(() => document.fonts.ready.then(() => true))).then(() => settle(own));
  const rowButton = (name) => own.locator('[data-radar-rows] button').filter({hasText: name});
  const query = () => own.evaluate(() => location.search);

  // ---- The list and the radar say the same: a mark in every field of every listed venue,
  // later dates further right, and the rest counted at the end.
  await own.addInitScript(() => {
    window.heights = new Set();
    const seen = new MutationObserver(() => {
      const frame = document.querySelector('#radar');
      if (!frame) return;
      seen.disconnect();
      new ResizeObserver(() => window.heights.add(frame.offsetHeight)).observe(frame);
    });
    seen.observe(document, {childList: true, subtree: true});
  });
  await open();
  assert.equal(await own.evaluate(() => window.heights.size), 1, 'The frame has its height before the scripts draw in it');
  const truth = () => own.evaluate(() => deadlineGroups.filter((row) => !row.hidden).flatMap((row) => row.dataset.families.split(' ').map((field) => {
    const {time, estimated} = stateByRow.get(row).action;
    const box = document.querySelector(`[data-radar-rows] [data-row="${field}"]`).getBoundingClientRect();
    const y = box.top + box.height / 2 - radar.getBoundingClientRect().top;
    return {edition: row.dataset.edition, row: field, time, estimated, soon: row.querySelector('[data-time-left]').dataset.urgency !== 'calm', y, x: plot.frame.bend(plot.frame.apex(time), y)};
  })));
  const compare = async (text) => {
    const [facts, {marks, axis}] = [await truth(), await picture(own)];
    const drawn = new Map(marks.map((mark) => [`${mark.edition}|${mark.row}`, mark]));
    const range = await own.evaluate(() => Date.now() + scene.view.range * 864e5);
    const inside = facts.filter((fact) => fact.time <= range);
    for (const fact of inside) {
      const mark = drawn.get(`${fact.edition}|${fact.row}`);
      assert(mark && !/is-off/.test(mark.look), `${text}: ${fact.edition} has its mark in ${fact.row}`);
      assert.equal(/is-estimate/.test(mark.look), Boolean(fact.estimated), `${text}: ${fact.edition} filled or outlined`);
      assert.equal(/is-soon/.test(mark.look), fact.soon, `${text}: ${fact.edition} in the colour of its row`);
      assert(Math.abs(mark.y - fact.y) < 5 && Math.abs(mark.x - fact.x) < 7, `${text}: ${fact.edition} stands at its day, in ${fact.row}`);
    }
    assert.equal(marks.filter((mark) => !/is-off/.test(mark.look)).length, inside.length, `${text}: no mark without a row in the list`);
    const beyond = new Set(facts.filter((fact) => fact.time > range).map((fact) => fact.edition)).size;
    assert.equal(axis.find((label) => /later$/.test(label)) || '', beyond ? `+${beyond} later` : '', text);
    for (const field of new Set(inside.map((fact) => fact.row))) {
      const line = inside.filter((fact) => fact.row === field).sort((a, b) => a.time - b.time).map((fact) => drawn.get(`${fact.edition}|${field}`).x);
      assert(line.every((x, index) => !index || x > line[index - 1] - 2), `${text}: ${field} in the order of time`);
    }
    return marks;
  };
  await compare('Start');
  assert.deepEqual(await crowding(own), []);
  const numbers = () => own.evaluate(() => [...document.querySelectorAll('[data-radar-rows] button:not(.radar-back)')].map((button) => parseInt(button.querySelector('.radar-n').textContent, 10)));
  const filterNumbers = () => own.evaluate(() => fieldInputs.map((input) => facetCounts.get(input).count));
  assert.deepEqual(await numbers(), await filterNumbers());

  // ---- A field is the same filter as in the rail; its row opens into its topics.
  await rowButton('Healthcare').click();
  assert.equal(await query(), '?families=healthcare');
  assert(await own.locator('[data-family-toggle="healthcare"]').isChecked());
  const topics = (await picture(own)).rows;
  assert.deepEqual(topics.map((text) => text.replace(/ ?\d+ venues?$/, '')), ['Healthcare AI', 'Biomedical imaging', 'Biometrics', 'All fields']);
  assert.match(await own.evaluate(() => document.activeElement.textContent), /^Healthcare AI/, 'The row pressed is gone; the focus goes into the field');
  assert.equal(await own.getByRole('group', {name: 'Topics of Healthcare & Biometrics'}).count(), 1);
  const height = await own.evaluate(() => radar.offsetHeight);
  // One topic leaves only that topic, a second press brings the whole field back.
  await rowButton('Biomedical imaging').click();
  assert.equal(await query(), '?topics=biomedical-imaging');
  const count = (await numbers())[1];
  assert.match(await own.locator('#result-count').innerText(), new RegExp(`^${count} open`), 'The number says what the press shows');
  assert.deepEqual(await own.$$eval('[data-radar-rows] button', (buttons) => buttons.map((button) => button.getAttribute('aria-pressed'))), ['false', 'true', 'false', null]);
  await rowButton('Biomedical imaging').press('Enter');
  assert.equal(await query(), '?families=healthcare');
  assert.match(await own.evaluate(() => document.activeElement.textContent), /^Biomedical imaging/, 'The focus stays');
  await rowButton('All fields').click();
  assert.equal(await query(), '');
  assert.match(await own.evaluate(() => document.activeElement.textContent), /^Healthcare/);
  assert.equal(await own.evaluate(() => radar.offsetHeight), height, 'The list below stays where it is');
  // Two fields keep the eight rows; the venues of the others step back.
  await rowButton('Vision').click();
  await own.locator('[data-family-toggle="neuroscience"]').evaluate((input) => input.click());
  assert.equal((await picture(own)).rows.length, 8);
  assert.deepEqual(await own.$$eval('[data-radar-rows] [aria-pressed="true"] .radar-name', (names) => names.map((name) => name.textContent)), ['Vision', 'Neuroscience']);
  assert((await picture(own)).marks.every((mark) => /is-off/.test(mark.look) || ['signals-vision', 'neuroscience'].includes(mark.row)));
  await own.locator('#clear-filters').click();
  // Topics of two fields find venues centred elsewhere: no listed venue turns grey for that.
  await open('?topics=machine-learning,eeg-meg-neural-signals');
  const faint = await own.evaluate(() => {
    const coloured = new Set([...radarLayers.dots.nodes].filter(([, node]) => !node.classList.contains('is-off')).map(([key]) => key.split('|')[0]));
    const listed = deadlineGroups.filter((row) => !row.hidden && stateByRow.get(row).action.time < scene.now + scene.view.range * 864e5);
    return [listed.length, listed.filter((row) => !coloured.has(row.dataset.edition)).map((row) => row.dataset.edition)];
  });
  assert(faint[0] > 40);
  assert.deepEqual(faint[1], []);
  // A chosen row stays readable when it finds nothing.
  await open('?topics=machine-learning,graphs-graph-learning&icore=A*');
  const ink = await own.$$eval('[data-radar-rows] [aria-pressed="mixed"]', (rows) => rows.map((row) => getComputedStyle(row).color));
  assert.equal(ink.length, 2);
  assert.equal(ink[0], ink[1]);
  await open();

  // ---- A search, a range and a rank: what the list leaves out is small and grey, and has no name.
  await own.locator('#search').fill('robotics');
  await compareListed(own);
  assert.deepEqual(await numbers(), await filterNumbers());
  await own.locator('#search').fill('');
  for (const [days, label] of [[30, /^[A-Z][a-z]{2} \d+$/], [90, /^[A-Z][a-z]{2} \d+$/], [180, /^([A-Z][a-z]{2}|2027)$/]]) {
    await own.locator(`.horizon [data-within="${days}"]`).click();
    await compare(`${days} days`);
    assert((await picture(own)).axis.some((text) => label.test(text)), `${days} days: ${(await picture(own)).axis}`);
    assert.deepEqual(await crowding(own), [], `${days} days`);
  }
  await own.locator('.horizon [data-within="0"]').click();

  // ---- The day of the question: what closes before it is grey, the last of it by name.
  await own.locator('#ask-kind').selectOption('full');
  await own.evaluate(() => setReady('2027-03-15'));
  assert.equal(await own.locator('[data-radar-day]').innerText(), 'Ready Mar 15, 2027');
  await compareListed(own);
  const days = await own.evaluate(() => { const edge = plot.frame.apex(ask.from); return plot.targets.filter((mark) => mark.at < edge - 1).map((mark) => [mark.row.dataset.edition, stateByRow.get(mark.row).paper ? 'first step' : stateByRow.get(mark.row).action.estimated]); });
  assert(days.every(([, reason]) => reason), `Only a first step or an estimate stands before the day: ${JSON.stringify(days)}`);
  const missed = await own.evaluate(() => [...radarLayers.names.nodes].filter(([, node]) => node.classList.contains('is-off')).map(([edition]) => {
    const row = deadlineGroups.find((item) => item.dataset.edition === edition);
    return (ask.from - latestTime(stateByRow.get(row).last || stateByRow.get(row).action)) / 864e5;
  }));
  assert(missed.length > 1 && missed.every((early) => early < 15), `The venues just missed are named: ${missed}`);
  const line = () => own.evaluate(() => radarLayers.day.firstElementChild?.getAttribute('d') === plot.frame.arc(plot.frame.apex(focus?.decision?.time ?? ask.from)));
  assert(await line(), 'The line stands at that day');
  await own.evaluate(() => { focus = planBFocus('icml-2027'); question.kind = 'full'; applyFilters(); });
  assert.equal(await own.locator('[data-radar-day]').innerText(), 'ICML decides May 3, 2027');
  await own.evaluate(() => { focus = deadlineGroups.map((row) => planBFocus(row.dataset.edition)).find((plan) => plan?.decision.estimated); applyFilters(); });
  assert.match(await own.locator('[data-radar-day]').innerText(), / decides ~[A-Z][a-z]{2} \d+/, 'An estimated decision looks like one');
  await open();

  // ---- Pointing at a mark names it and shows its way; a press opens its row.
  const spot = (edition) => own.evaluate((id) => { const box = radar.getBoundingClientRect(); const mark = plot.targets.find((target) => target.row.dataset.edition === id); return [box.left + mark.x, box.top + mark.y]; }, edition);
  const way = () => own.evaluate(() => [...radarLayers.wayNames.children].map((node) => node.textContent));
  await own.mouse.move(...await spot('icml-2027'));
  const tip = own.locator('#tip-bubble');
  assert.equal(await tip.innerText(), 'ICML 2027\nAbstract · Thu, Jan 14, 2027\n43 days left');
  assert.deepEqual((await way()).filter((text) => text !== 'ICML'), ['Paper Jan 22', 'Decision May 3', 'Rio de Janeiro Jul 31']);
  assert.equal(await own.evaluate(() => radarCanvas.classList.contains('is-pointing')), true);
  // The minute passes under a resting pointer: the way and the tip stay. What leaves the list takes them along.
  await own.evaluate(() => refreshInPlace());
  assert.equal((await way()).length > 2 && await tip.innerText(), 'ICML 2027\nAbstract · Thu, Jan 14, 2027\n43 days left');
  await own.evaluate(() => { search.value = 'robotics'; applyFilters(); });
  assert(await tip.isHidden());
  assert.deepEqual(await way(), []);
  await own.evaluate(() => { search.value = ''; applyFilters(); });
  await own.mouse.move(0, 0);
  await own.mouse.move(...await spot('icml-2027'));
  await own.locator('.subhead').hover();
  assert(await tip.isHidden());
  assert.deepEqual(await way(), []);
  await own.mouse.click(...await spot('neurips-2027'));
  await own.waitForFunction(() => document.querySelector('#deadline-neurips-2027').dataset.expanded === 'true' && document.activeElement.closest('#deadline-neurips-2027'));
  await glided(own);
  const place = await own.locator('#deadline-neurips-2027').boundingBox();
  assert(place.y >= 0 && place.y < 700, `The row is in view: ${JSON.stringify(place)}`);
  await own.evaluate(() => scrollTo({top: 0, behavior: 'instant'}));
  // Empty space and grey marks do nothing.
  const before = await query();
  await own.mouse.click(...await own.evaluate(() => { const box = radar.getBoundingClientRect(); return [box.right - 20, box.bottom - 30]; }));
  assert.equal(await query(), before);

  // ---- A row of the list shows the same way, with the mouse and with the keyboard.
  const first = own.locator('#deadlines-body > tr:not([hidden])').first();
  await first.hover({position: {x: 300, y: 10}});
  await own.waitForFunction(() => radarLayers.wayMarks.children.length > 0);
  const named = await first.locator('td a').first().innerText();
  await own.locator('.subhead').hover();
  await own.waitForFunction(() => radarLayers.wayMarks.children.length === 0);
  await first.locator('.deadline-toggle').focus();
  await own.waitForFunction(() => radarLayers.wayMarks.children.length > 0);
  assert.equal(await own.evaluate(() => hot.row.querySelector('td a').textContent.trim()), named.trim());
  await own.locator('#search').focus();
  await own.waitForFunction(() => radarLayers.wayMarks.children.length === 0);

  // ---- Every date of every way is readable, or the tip says it; nothing stands beyond the last ring.
  for (const [width, high, end] of [[1440, 900, ''], [1440, 900, '?within=30'], [1440, 900, '?families=ml-ai'], [1024, 768, '?within=90']]) {
    await own.setViewportSize({width, height: high});
    await open(end);
    const unread = await own.evaluate(() => {
      const box = (node) => node.getBoundingClientRect();
      const [area, key] = [box(radar), box(Object.values(radarKeys).find((list) => list.offsetWidth))];
      const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3.5;
      const last = plot.frame.apex(scene.now + scene.view.range * 864e5);
      const found = plot.targets.flatMap((target) => {
        pointAt(target);
        const own = deadlineData.get(target.row);
        const steps = venueMarks(target.row, pathOf(own, own.find((item) => item.type === target.call.step.gate_for) || target.call.step, target.row.dataset.conferenceStart, target.row.dataset.confidence), scene.now).marks.filter((mark) => !mark.passed).slice(1);
        const texts = [...radarLayers.wayNames.nodes].filter(([name]) => name !== 'name').map(([, node]) => node);
        const said = `${texts.map((node) => node.textContent).join(' · ')}\n${markTip(target)}`;
        const boxes = [...texts, ...[...radarLayers.names.nodes].filter(([edition]) => edition === target.row.dataset.edition).map(([, node]) => node)].map(box);
        const name = [...radarLayers.names.nodes.values(), ...radarLayers.wayNames.nodes.values()].filter((node) => node.checkVisibility({checkOpacity: true}) && node.textContent === shortName(target.row));
        return [...(name.length === 1 ? [] : [`${target.row.dataset.edition} is named ${name.length} times`]), ...steps.filter((step) => !said.includes(step.label)).map((step) => `${target.row.dataset.edition} ${step.kind} is not said`),
          ...boxes.flatMap((one, index) => [...(meet(one, key) ? ['under the key'] : []), ...(one.right > area.right || one.left < area.left || one.top < area.top - 3 ? ['outside'] : []), ...(boxes.slice(index + 1).some((other) => meet(one, other)) ? ['on another date'] : [])]).map((where) => `${target.row.dataset.edition} ${where}`),
          ...[...radarLayers.wayMarks.children].filter((node) => box(node).left - area.left > last + 8).map(() => `${target.row.dataset.edition} beyond the last ring`)];
      });
      pointAt(null);
      return found;
    });
    assert.deepEqual(unread, [], `${width}px ${end}`);
  }
  await own.setViewportSize({width: 1440, height: 900});
  await open('?families=ml-ai');
  assert((await picture(own)).names.length >= 20, 'An opened field names its venues in every row with room');
  await open();

  // ---- Every width, and letters half as large again: names find a place or stay away.
  for (const [width, high, letters] of [[1920, 1080, ''], [1440, 700, ''], [1200, 800, ''], [1024, 768, ''], [768, 1024, ''], [1440, 900, '150%']]) {
    await own.setViewportSize({width, height: high});
    await own.evaluate((size) => { document.documentElement.style.fontSize = size; }, letters);
    await settle(own);
    await own.waitForFunction(() => room && room.width === radar.clientWidth && room.height === radar.clientHeight);
    assert.deepEqual(await crowding(own), [], `${width}px ${letters}`);
    assert((await picture(own)).names.length >= 20, `${width}px ${letters}: enough venues are named`);
    const cut = await own.$$eval('.radar-name', (names) => names.filter((name) => name.scrollWidth > name.clientWidth).map((name) => name.textContent));
    assert.deepEqual(cut, [], `${width}px ${letters}: whole field names`);
    assert(!(await own.evaluate(() => document.documentElement.scrollWidth > innerWidth)) || letters, `No overflow at ${width}px`);
    if (width < 1200) {
      assert.equal(await own.locator('[data-chip-family]').evaluateAll((chips) => chips.filter((chip) => chip.offsetParent).length), 0, 'The rows of the radar take the place of the chips');
      // The search stands on the line of "More filters", and covers nothing of the opened panel.
      await own.locator('#filter-details > summary').click();
      const covered = await own.$$eval('#filter-details > summary, .filter-content input, .filter-content summary', (parts) => parts.filter((part) => {
        const box = part.getBoundingClientRect();
        const top = part.checkVisibility() && box.bottom < innerHeight && document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        return top && !(part.contains(top) || top.contains(part));
      }).map((part) => part.value || part.textContent.trim()));
      assert.deepEqual(covered, [], `${width}px: the opened filters answer the pointer`);
      await own.locator('#filter-details > summary').click();
    }
  }
  await own.evaluate(() => { document.documentElement.style.fontSize = ''; });
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7]) {
    await own.locator('[data-radar-rows] button').nth(index).click();
    const cut = await own.$$eval('.radar-name', (names) => names.filter((name) => name.scrollWidth > name.clientWidth).map((name) => name.textContent));
    assert.deepEqual(cut, [], 'Whole topic names');
    await own.locator('.radar-back').click();
  }

  // ---- The other tab and phones have no radar; coming back, it fits the new width.
  await own.locator('#tab-conferences').click();
  assert(await own.locator('#radar').isHidden());
  await own.setViewportSize({width: 1300, height: 900});
  await own.locator('#tab-deadlines').click();
  await own.waitForFunction(() => room && room.width === radar.clientWidth && plot.width === radar.clientWidth);
  await own.setViewportSize({width: 390, height: 844});
  assert(await own.locator('#radar').isHidden(), 'Phones start with the list');
  assert((await own.locator('[data-chip-family]').first().boundingBox()).width > 40, 'and keep the chips');
  // On paper the drawing has one size, upright and across.
  await own.emulateMedia({media: 'print'});
  await own.evaluate(() => dispatchEvent(new Event('beforeprint')));
  const drawn = await own.evaluate(() => [plot.width, plot.height, true]);
  for (const [width, height] of [[1050, 720], [720, 1050]]) {
    await own.setViewportSize({width, height});
    assert.deepEqual(await own.evaluate(() => [radar.clientWidth, radar.clientHeight, radar.getBoundingClientRect().right <= innerWidth]), drawn, `Paper of ${width}px`);
  }
  await own.emulateMedia({media: 'screen'});
  await own.setViewportSize({width: 1440, height: 900});
  await own.evaluate(() => dispatchEvent(new Event('afterprint')));
  assert(await own.evaluate(() => plot.width === radar.clientWidth && plot.width > 1000));
  assert.deepEqual(own.errors, []);
  await own.context().close();
  const touch = await ownPage(page, {hasTouch: true, viewport: {width: 1024, height: 768}});
  await touch.goto(`${base}?families=healthcare`);
  const low = await touch.$$eval('[data-radar-rows] button', (rows) => rows.map((row) => [row.textContent.trim(), row.offsetHeight]).filter(([, height]) => height < 24));
  assert.deepEqual(low, [], 'Every row is high enough for a finger');
  await touch.context().close();
  const plain = await ownPage(page, {javaScriptEnabled: false});
  await plain.goto(base);
  assert(await plain.locator('#radar').isHidden(), 'Without scripts there is no empty frame');
  await plain.context().close();
  console.log('Radar passed: marks and numbers of the list, fields and topics, day, ways, press, keyboard, six sizes.');
}

// Coloured marks are the listed venues, whatever leaves the others out.
async function compareListed(own) {
  const wrong = await own.evaluate(() => {
    const listed = new Set(deadlineGroups.filter((row) => !row.hidden && listedKinds.includes(stateByRow.get(row).kind)).map((row) => row.dataset.edition));
    return [...radarLayers.dots.nodes].filter(([key, node]) => !node.classList.contains('is-off') !== listed.has(key.split('|')[0])).map(([key]) => key);
  });
  assert.deepEqual(wrong, [], 'Coloured marks are the listed venues');
}

// Starred venues: their whole paths on one scale (before: ADR-074).
export async function checkRadarPaths(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const own = await ownPage(page);
  const only = own.locator('.starred-toggle input');
  const open = async (stars, {end = '', clock = START, on = true} = {}) => {
    await own.goto(base);
    await own.evaluate((list) => localStorage.setItem('venue-radar:starred', JSON.stringify(list)), stars);
    if (end) await own.goto(base + end); else await reload(own);
    await own.evaluate(() => document.fonts.ready.then(() => true));
    await at(own, clock);
    if (on && !(await only.isChecked())) await only.check();
    await settle(own);
  };
  const names = () => own.$$eval('[data-radar-rows] button', (buttons) => buttons.map((button) => button.textContent));
  const line = (edition) => own.evaluate((id) => ({
    marks: Object.fromEntries([...radarLayers.marks.nodes].filter(([key]) => key.startsWith(`${id}|`)).map(([key, node]) => [key.split('|')[1], node.getAttribute('class')])),
    places: Object.fromEntries(plot.targets.filter((mark) => mark.path.id === id).map((mark) => [mark.kind, {at: plot.frame.apex(mark.time), time: mark.time, x: mark.x}])),
    labels: [...radarLayers.names.nodes].filter(([key]) => key.startsWith(`${id}|`)).map(([, node]) => node.textContent),
    from: Math.min(...[...radarLayers.bars.nodes].filter(([key]) => key.startsWith(`${id}|`)).map(([, node]) => +node.getAttribute('x1'))),
    words: document.querySelector(`[data-radar-rows] [data-row="${id}"]`).getAttribute('aria-label')}), edition);

  // ---- With "Starred" the rows are the venues, in the order of what comes next.
  await open(['icml', 'kdd', 'neurips'], {on: false});
  assert.equal((await names()).length, 8, 'The stars alone change nothing');
  await only.check();
  assert.deepEqual(await names(), ['ICML 2027', 'KDD 2027', 'NeurIPS 2027']);
  const icml = await line('icml-2027');
  assert.deepEqual(icml.marks, {first: 'is-first', submission: 'is-submission', decision: 'is-decision', conference: 'is-conference'});
  assert.equal(icml.words, 'ICML 2027: First required step Jan 14, 2027. Submission due Jan 22, 2027. Decision May 3, 2027. Conference starts Jul 31, 2027. Open its row');
  assert.deepEqual(icml.labels, ['Jan 14, 22', 'May 3', 'Jul 31'], 'Two steps close together share one label');
  const neurips = await line('neurips-2027');
  assert(Object.values(neurips.marks).every((look) => /is-estimate/.test(look)), 'Outlines are our estimates');
  assert(neurips.labels.every((text) => text.startsWith('~')));
  assert.deepEqual(await crowding(own), []);
  // Same dates, same place: one scale for every row.
  const all = await own.evaluate(() => plot.targets.map((mark) => [mark.time, plot.frame.apex(mark.time)]).sort((a, b) => a[0] - b[0]));
  assert(all.every(([, x], index) => !index || x >= all[index - 1][1]));

  // Pointing at a date names it and draws it through every row; a press on a row opens the venue.
  const decision = await own.evaluate(() => { const box = radar.getBoundingClientRect(); const mark = plot.targets.find((target) => target.path.id === 'icml-2027' && target.kind === 'decision'); return [box.left + mark.x, box.top + mark.y]; });
  await own.mouse.move(...decision);
  assert.match(await own.locator('#tip-bubble').innerText(), /^ICML 2027\nDecision May \d+, 2027$/);
  assert.equal(await own.evaluate(() => radarLayers.guide.children.length), 1);
  assert(await own.evaluate(() => document.querySelector('#tip-bubble').getBoundingClientRect().bottom <= radar.getBoundingClientRect().top), 'The rows to compare with stay in view');
  await own.locator('.subhead').hover();
  assert.equal(await own.evaluate(() => radarLayers.guide.children.length), 0);
  await own.locator('[data-radar-rows] button').nth(1).press('Enter');
  await own.waitForFunction(() => document.querySelector('#deadline-kdd-2027').dataset.expanded === 'true');

  // The filters count here too; "due within" does not cut a path.
  const range = () => own.evaluate(() => scene.view.range);
  const whole = await range();
  await own.locator('.horizon [data-within="90"]').click();
  assert.deepEqual(await names(), ['ICML 2027', 'KDD 2027']);
  assert(await range() >= 365 && await range() <= whole);
  await own.locator('.horizon [data-within="0"]').click();
  await own.evaluate(() => { question.kind = 'abstract'; applyFilters(); });
  assert.equal((await names()).length, 8, 'No starred venue answers: the fields again');
  await own.evaluate(() => { resetQuestion(); applyFilters(); });

  // A star taken away or added: the row just pressed stays under the pointer.
  await open(['icml', 'kdd', 'uai', 'ecml-pkdd'], {on: false});
  const star = own.locator('[data-deadline-group]:not([hidden]) [data-star="neurips"]').first();
  await star.scrollIntoViewIfNeeded();
  for (let times = 0; times < 2; times += 1) {
    const before = (await star.boundingBox()).y;
    await star.click();
    await settle(own);
    assert(Math.abs((await star.boundingBox()).y - before) <= 2, 'The row stays put');
  }

  // ---- A sent paper waits for its decision: the line begins today. What is over has no mark.
  await open(['icassp', 'icml'], {clock: '2026-12-24T12:00:00Z'});
  const sent = await line('icassp-2027');
  assert.deepEqual(Object.keys(sent.marks), ['decision', 'conference']);
  assert.match(sent.words, /^ICASSP 2027: Submission closed .*\. Decision Jan \d+, 2027/);
  const edge = await own.evaluate(() => plot.frame.bend(plot.frame.source, plot.frame.row(scene.rows.findIndex((row) => row.key === 'icassp-2027'), scene.rows.length)));
  assert(Math.abs(sent.from - edge) < 1, `From today's edge: ${sent.from} and ${edge}`);
  assert(await own.locator('#deadline-icassp-2027').isHidden());
  await own.locator('[data-radar-rows] [data-row="icassp-2027"]').click();
  await own.waitForFunction(() => !document.querySelector('#deadline-icassp-2027').hidden && document.querySelector('#deadline-icassp-2027').dataset.expanded === 'true');
  // Amber is for a step of yours within seven days, not for the decision of others.
  await at(own, '2027-01-10T12:00:00Z');
  assert.equal((await line('icassp-2027')).marks.decision, 'is-decision');
  assert.deepEqual([(await line('icml-2027')).marks.first, (await line('icml-2027')).marks.submission], ['is-first is-soon', 'is-submission']);
  await at(own, '2027-01-20T12:00:00Z');
  assert.match((await line('icml-2027')).words, /First required step closed Jan \d+, 2027\. Submission due/);
  assert(!('first' in (await line('icml-2027')).marks));
  assert.equal(await own.evaluate(() => markTip(plot.targets.find((mark) => mark.path.id === 'icml-2027' && mark.kind === 'submission'))),
    'ICML 2027\nFirst required step closed Jan 14, 2027\nSubmission due Jan 22, 2027', 'Who did not register in time learns it from the tip');

  // ---- What comes next always has its date, whatever stands beside it; no date runs under the key.
  for (const width of [1440, 1024]) {
    await own.setViewportSize({width, height: 900});
    await open(['icml']);
    const bare = await own.evaluate(() => {
      const key = radarKeys.paths.getBoundingClientRect();
      const meet = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3.5;
      const slugs = [...new Set(deadlineGroups.map((row) => row.dataset.seriesSlug))];
      const sets = [...slugs.map((slug) => [slug]), ...slugs.map((_, index) => slugs.filter((slug, other) => other % 29 === index % 29 && other >= index).slice(0, 8))];
      return sets.flatMap((set) => {
        starred = new Set(set);
        applyFilters();
        if (scene.mode !== 'paths') return [];
        const labels = [...radarLayers.names.nodes];
        return [...scene.rows.map(({path}) => path).filter((path) => {
          const next = path.marks.find((mark) => !mark.passed);
          return !labels.some(([name, node]) => name.startsWith(`${path.id}|`) && node.textContent.startsWith(next.label));
        }).map((path) => `${path.id} without its next date among ${set}`), ...labels.filter(([, node]) => meet(node.getBoundingClientRect(), key)).map(([name]) => `${name} under the key among ${set}`)];
      });
    });
    assert.deepEqual(bare, [], `${width}px`);
  }
  await own.setViewportSize({width: 1440, height: 900});

  // ---- The chosen day and the decision of a Plan B stand among starred venues too.
  for (const [end, text] of [['?starred=1&ready=2027-03-15&kind=full', 'Ready Mar 15, 2027'], ['?starred=1&after=icml-2027', 'ICML decides May 3, 2027']]) {
    await open(['icml', 'kdd', 'neurips'], {end});
    assert.equal(await own.locator('[data-radar-day]').innerText(), text);
    assert.equal(await own.evaluate(() => radarLayers.day.firstElementChild?.getAttribute('d') === plot.frame.arc(plot.frame.apex(focus?.decision?.time ?? ask.from))), true);
    assert.deepEqual(await crowding(own), [], end);
  }

  // ---- Many stars: fourteen rows, the rest is counted. Names keep their room in the curve.
  const many = ['aaai', 'icml', 'kdd', 'uai', 'ecml-pkdd', 'miccai', 'icassp', 'cvpr', 'neurips', 'pakdd', 'ijcai', 'acl', 'emnlp', 'colt', 'iclr', 'aistats', 'nice'];
  for (const [width, height] of [[1440, 900], [1000, 800], [390, 844], [320, 700]]) {
    await own.setViewportSize({width, height});
    await open(many);
    const shown = await names();
    assert.equal(shown.length, 14);
    assert((await picture(own)).axis.some((text) => /^\+\d+ more$/.test(text)) || width < 400, `${width}px: the rest is counted`);
    assert.deepEqual(await crowding(own), [], `${width}px`);
    const outside = await own.evaluate(() => { const box = radar.getBoundingClientRect(); return [...document.querySelectorAll('.radar-name')].filter((name, index) => {
      const text = document.createRange(); text.selectNodeContents(name); const own = text.getBoundingClientRect();
      return own.right - box.left > plot.frame.bend(plot.frame.source, plot.frame.row(index, 14)) - 2; }).map((name) => name.textContent); });
    assert.deepEqual(outside, [], `${width}px: names end before the edge of the dark field`);
    assert(!(await own.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `No overflow at ${width}px`);
  }
  // On a phone the names need no year, except where it is the difference; the dates that fit are there.
  await own.setViewportSize({width: 390, height: 844});
  await open(['icml', 'ecml-pkdd']);
  assert(await own.locator('#radar').isVisible());
  assert.deepEqual(await own.$$eval('.radar-name', (items) => items.map((item) => item.innerText.trim())), ['ICML', 'ECML PKDD']);
  assert((await picture(own)).names.some((text) => /^Jan 14/.test(text)), 'The date of what comes next');
  await only.uncheck();
  assert(await own.locator('#radar').isHidden());
  await own.setViewportSize({width: 1440, height: 900});

  // ---- A shared shortlist is compared at once. A series without a coming edition is named.
  await open([], {end: '?list=icml,neurips', on: false});
  assert.deepEqual(await names(), ['ICML 2027', 'NeurIPS 2027']);
  await open(['icml']);
  for (const [first, last, kind] of [[-9, -6, 'past'], [-1, 1, 'ongoing']]) {  // over, or its meeting is under way
    assert.equal(await own.evaluate(([first, last]) => {
      const day = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
      const rows = deadlineGroups.filter((row) => row.dataset.seriesSlug === 'kdd');
      rows.forEach((row) => Object.assign(row.dataset, {conferenceStart: day(first), conferenceEnd: day(last)}));
      starred.add('kdd');
      fieldNote.textContent = fieldNote.dataset.text = '';
      applyFilters();
      return stateByRow.get(rows[0]).kind;
    }, [first, last]), kind);
    assert(await own.locator('#field-note').isVisible());
    assert.equal(await own.locator('#field-note').innerText(), 'No upcoming dates: KDD.');
  }
  assert.deepEqual(own.errors, []);
  await own.evaluate(() => localStorage.removeItem('venue-radar:starred'));
  await own.context().close();
  console.log('Starred paths passed: order, one scale, guide, filters, sent papers, estimates, many stars, phones, shared list.');
}
