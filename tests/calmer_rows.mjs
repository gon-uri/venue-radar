import assert from 'node:assert/strict';
import {showClosed, tokenColor} from './ui.mjs';

// Regressions for ADR-080: calmer rows and honest estimates. Each check opens pages
// with their own clock and time zone, because a row also shows the reader's clock.
async function onPage(page, url, {width = 1440, height = 1000, timezoneId = 'Europe/Stockholm', clock = '2026-10-06T12:00:00Z', ...options}, check) {
  const own = await page.context().browser().newPage({viewport: {width, height}, timezoneId, ...options});
  try {
    await own.addInitScript(time => { Date.now = () => Date.parse(time); }, clock);
    await own.route(/giscus[.]app|goatcounter[.]com/, route => route.abort());
    await own.goto(url.split('#')[0].split('?')[0]);
    await own.evaluate(() => document.fonts.ready);
    await check(own);
  } finally {
    await own.close();
  }
}
const at = (page, time) => page.evaluate(time => { Date.now = () => Date.parse(time); applyFilters(); }, time);
const row = (page, id) => page.locator(`#deadlines-body [data-deadline-group][data-edition="${id}"]`);
const listed = page => page.locator('#deadlines-body [data-deadline-group]:visible');
const text = async locator => (await locator.innerText()).replace(/\s+/g, ' ').trim();

// Two lines at 1440px: a third one is only for a long name, place or note.
export async function checkRowLines(page, url) {
  await onPage(page, url, {}, async page => {
    await showClosed(page, true);
    const heights = (await listed(page).evaluateAll(rows => rows.map(row => row.getBoundingClientRect().height))).sort((a, b) => a - b);
    assert(heights[Math.floor(heights.length / 2)] < 58, 'A row is usually 56px high');
    const long = await listed(page).evaluateAll(rows => {
      // Text that is there for screen readers only, or clipped after the second topic, is 1px wide.
      const lines = cell => {
        const bottoms = [];
        const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
        while (texts.nextNode()) {
          if (!texts.currentNode.data.trim() || texts.currentNode.parentElement.getBoundingClientRect().width <= 1) continue;
          const range = document.createRange();
          range.selectNodeContents(texts.currentNode);
          for (const {bottom} of range.getClientRects()) if (bottoms.every(other => Math.abs(other - bottom) > 8)) bottoms.push(bottom);
        }
        return bottoms.length;
      };
      const long = row => row.querySelector('[data-label="Conference"] > a').getClientRects().length > 1
        || row.querySelector('.where-when').getBoundingClientRect().height > 24;
      if (rows.filter(long).length > rows.length / 8) return [`${rows.filter(long).length} long names or places`];
      return rows.filter(row => !long(row))
        .flatMap(row => ['Conference', 'Time left', 'Topics'].filter(label => lines(row.querySelector(`[data-label="${label}"]`)) > 2).map(label => `${row.dataset.edition}: ${label}`));
    });
    assert.deepEqual(long, [], 'A short name and place need two lines');
  });
  console.log('Row lines passed: two lines per row, usually 56px.');
}

// Nothing is wider than its cell, and the page never scrolls sideways.
export async function checkRowFit(page, url) {
  await onPage(page, url, {}, async page => {
    await showClosed(page, true);
    const wide = [];
    const sizes = [[761], [900], [1024], [1100], [1280], [1400], [1440], [761, '125%'], [1280, '150%'], [1440, '200%']];
    for (const [width, letters = ''] of sizes) {
      await page.setViewportSize({width, height: 1000});
      // With larger letters the time left must still fit, and at 150% the date and the ranks too:
      // each would cover its neighbour.
      await page.evaluate(letters => { document.documentElement.style.fontSize = letters; }, letters);
      wide.push(...await page.evaluate(() => [
        ...(document.documentElement.scrollWidth > innerWidth ? [`${innerWidth}px: the page scrolls sideways`] : []),
        ...new Set([...document.querySelectorAll('#panel-deadlines tr:not([hidden]) > :is(th, td):not(.row-detail)')]
          .filter(cell => {
            const letters = document.documentElement.style.fontSize;
            return !letters || cell.dataset.label === 'Time left' || (letters === '150%' && ['Next milestone', 'ICORE / CCF'].includes(cell.dataset.label));
          })
          .filter(cell => cell.scrollWidth > cell.clientWidth + 1)  // one pixel for rounding
          .map(cell => `${innerWidth}px: "${cell.innerText.replace(/\s+/g, ' ')}" needs ${cell.scrollWidth}px of ${cell.clientWidth}px`)),
      ]));
    }
    assert.deepEqual(wide, []);
  });
  console.log('Row fit passed: every cell holds its content at seven widths, the time left also with larger letters.');
}

// A published date and our estimate never look alike; the reader's clock only helps with a near hour.
export async function checkRowDates(page, url) {
  await onPage(page, url, {clock: '2026-10-06T11:58:00Z'}, async page => {
    const clock = id => row(page, id).locator('[data-own-clock]');
    assert(await clock('aamas-2027').isHidden(), '31 days and a minute before the cutoff');
    await at(page, '2026-10-06T12:00:00Z');
    assert.equal(await text(clock('aamas-2027')), 'Fri 12:59 your time');
    for (const [id, when, left] of [
      ['aamas-2027', 'Thu, Nov 5 23:59 AoE', '30 days'],
      ['alt-2027', 'Mon, Oct 12 23:59 AoE', '6 d 23 h'],
      ['dynamics-days-lac-2026', 'Sat, Oct 10 no hour given', '4 days'],
      ['neurips-2027', 'Around May 4, 2027 Apr 13 – May 18', '~7 months'],
    ]) {
      assert.equal(await text(row(page, id).locator('[data-next-when]')), when);
      assert.equal(await text(row(page, id).locator('[data-time-left]')), left);
    }
    // Amber means due within seven days; the last two days are filled.
    const mark = id => row(page, id).locator('[data-time-left]').evaluate(node => [getComputedStyle(node, '::before').backgroundColor, getComputedStyle(node).backgroundColor]);
    const [accent, amber, urgent] = await Promise.all(['--accent', '--soon-mark', '--urgent'].map(name => tokenColor(page, name)));
    assert.deepEqual(await mark('aamas-2027'), [accent, 'rgba(0, 0, 0, 0)']);
    assert.deepEqual(await mark('alt-2027'), [amber, 'rgba(0, 0, 0, 0)']);
    assert.deepEqual(await mark('aistats-2027'), [amber, urgent]);
    // The same step is amber in its schedule, and no other one.
    assert.deepEqual(await listed(page).evaluateAll(rows => rows.filter(row => {
      const amber = [...row.querySelectorAll('[data-deadline-row][data-urgency]')].map(step => step.dataset.deadlineType);
      const due = deadlineData.get(row).filter(step => (submissionTypes.has(step.type) || step.gate_for) && !step.estimated && step.time > Date.now() && step.time - Date.now() < 7 * 864e5).map(step => step.type);
      return amber.sort().join() !== due.sort().join();
    }).map(row => row.dataset.edition)), []);
    assert(await page.locator('[data-deadline-row][data-urgency]').count() > 2);
    // Near dates are written large, far ones small.
    const size = id => row(page, id).locator('[data-time-left]').evaluate(node => parseFloat(getComputedStyle(node).fontSize));
    const [near, middle, far] = await Promise.all(['alt-2027', 'aamas-2027', 'neurips-2027'].map(size));
    assert(near > middle && middle > far, `Sizes by distance: ${[near, middle, far]}`);
    for (const day of ['2026-10-06', '2027-01-02', '2027-04-20', '2027-05-18']) {
      await at(page, `${day}T12:00:00Z`);
      assert.deepEqual(await listed(page).evaluateAll(rows => rows.filter(row => {
        const step = stateByRow.get(row).milestone;
        const estimated = Boolean(step.estimated), noHour = !estimated && Boolean(step.approximate_time);
        const mark = getComputedStyle(row.querySelector('[data-time-left]'), '::before');
        const when = row.querySelector('[data-next-when]').textContent;
        return (mark.backgroundColor === 'rgba(0, 0, 0, 0)' && parseFloat(mark.borderTopWidth) > 0) !== estimated
          || /^(Around .+ – |Expected by )/.test(when) !== estimated
          || / no hour given\*?$/.test(when) !== noHour
          || row.querySelector('[data-own-clock]').hidden === (!estimated && !noHour && step.time - Date.now() < 31 * 864e5)
          || /Estimated|time est/.test(row.querySelector('.next-summary').textContent);
      }).map(row => row.dataset.edition)), [], `Marks, dates and hours agree on ${day}`);
    }
  });
  // What a note means opens with the keyboard, not only under a mouse.
  await onPage(page, url, {clock: '2027-01-20T12:00:00Z'}, async page => {
    for (const [part, words, tip] of [
      ['[data-papers-note]', /^Main papers closed$/, /^Main papers closed /],
      ['[data-papers-note]', /^Registered papers only$/, /^The required first step closed on /],
    ]) {
      const first = listed(page).filter({has: page.locator(`${part}:visible`, {hasText: words})}).first();
      await first.locator('.deadline-toggle').focus();
      for (let i = 0; i < 12 && !(await first.locator(part).evaluate(node => node === document.activeElement)); i += 1) await page.keyboard.press('Tab');
      assert.match(await page.locator('#tip-bubble').innerText(), tip, part);
    }
  });
  // A reader in the time zone of the deadline needs no second clock.
  await onPage(page, url, {timezoneId: 'Etc/GMT+12'}, async page => {
    assert(await row(page, 'aamas-2027').locator('[data-own-clock]').isHidden());
    assert.equal(await text(row(page, 'mlsys-2027').locator('[data-own-clock]')), 'Fri 07:00 your time', 'Its hour is in UTC-7');
  });
  console.log('Row dates passed: marks, likely weeks, missing hours, amber and filled, own clock.');
}

// Who can still submit once a first step or the main papers have closed.
export async function checkPaperNotes(page, url) {
  await onPage(page, url, {clock: '2026-09-30T11:58:00Z'}, async page => {
    const aistats = row(page, 'aistats-2027');
    const note = aistats.locator('[data-papers-note]');
    const tip = async locator => { await locator.hover(); return page.locator('#tip-bubble').innerText(); };
    const counter = () => page.locator('#result-count').evaluate(node => [node.firstChild.data, node.title]);
    assert.equal(await aistats.locator('[data-next-what]').innerText(), 'Abstract');
    assert(await note.isHidden());
    // Abstracts closed on September 29 AoE: one minute later only registered papers are left.
    await at(page, '2026-09-30T12:00:00Z');
    assert.equal(await aistats.locator('[data-next-what]').innerText(), 'Full paper');
    assert.equal(await note.innerText(), 'Registered papers only');
    assert.equal(await tip(note), 'The required first step closed on Sep 29. Only papers registered by then can still be submitted.');
    const open = await listed(page).count() - 1;
    assert.deepEqual(await counter(), [`${open} open`, `${open} open, and 1 for registered papers only`], 'Listed, but not counted as open');
    await at(page, '2026-10-07T11:58:00Z');
    assert(await aistats.isVisible());
    await at(page, '2026-10-07T12:00:00Z');
    assert(!(await aistats.isVisible()), 'It leaves the list with its paper deadline');
    assert.deepEqual(await counter(), [`${await listed(page).count()} open`, '']);
    // RSS 2027 reviews for 133 days between its two stages, so it closes with the first.
    await at(page, '2026-12-05T11:58:00Z');
    assert(await row(page, 'rss-2027').isVisible());
    await at(page, '2026-12-05T12:00:00Z');
    assert(!(await row(page, 'rss-2027').isVisible()));

    await at(page, '2026-10-06T12:00:00Z');
    assert.deepEqual(await listed(page).filter({has: page.locator('[data-papers-note]:visible', {hasText: 'Main papers closed'})}).evaluateAll(rows => rows.map(row => row.dataset.edition)),
      ['ieee-bhi-2026', 'ieee-ssci-2027', 'aamas-2027', 'iui-2027', 'iconip-2026', 'icassp-2027', 'wsdm-2027', 'chi-2027'], 'Only other tracks are open');
    assert.equal(await tip(row(page, 'aamas-2027').locator('[data-papers-note]')),
      'Main papers closed Oct 1. Papers registered in time are due Oct 8. The rank and the acceptance rate describe main papers.');
    // No paper date was published for IVA 2027, so the day is named as our estimate.
    await at(page, '2027-04-12T12:00:00Z');
    assert.equal(await tip(row(page, 'iva-2027').locator('[data-papers-note]')),
      'Main papers closed Mar 28 (estimated). The rank and the acceptance rate describe main papers.');
  });
  console.log('Paper notes passed: registered papers only, main papers closed.');
}

// A row shows one state: the first that applies in the order of ADR-080, point 7.
export async function checkOneState(page, url) {
  await onPage(page, url, {}, async page => {
    const wrong = [];
    for (const [day, id, state] of [
      ['2026-10-06', 'aistats-2027', 'Registered papers only'],
      ['2026-10-06', 'cosyne-2027', 'Open now'],
      ['2026-10-06', 'mlsys-2027', 'Opens Oct 19'],
      ['2026-10-30', 'aamas-2027', 'Main papers closed'],  // its site is open, for other tracks
      ['2027-05-18', 'smc-2027', 'any day'],  // an estimated date for its last other track
    ]) {
      await at(page, `${day}T12:00:00Z`);
      wrong.push(...await listed(page).evaluateAll((rows, [day, id, state]) => rows.flatMap(row => {
        const shown = [...row.querySelectorAll('[data-time-left], [data-submission-status], [data-papers-note]')]
          .filter(node => !node.hidden && (!node.matches('[data-time-left]') || node.textContent === 'any day')).map(node => node.textContent);
        const right = row.dataset.edition === id ? shown.join() === state : shown.length < 2;
        return right ? [] : [`${day} ${row.dataset.edition}: ${shown.join(' + ')}`];
      }), [day, id, state]));
    }
    assert.deepEqual([...new Set(wrong)], []);
  });
  console.log('One state passed: the first that applies.');
}

// An opened row adds to the row above it and changes nothing there.
export async function checkOpenedRow(page, url) {
  await onPage(page, url, {}, async page => {
    assert.deepEqual(await listed(page).evaluateAll(rows => rows.filter(row => {
      const before = [row.getBoundingClientRect().height, row.querySelector('.topic-tags').innerText];
      row.querySelector('.deadline-toggle').click();
      const after = [row.querySelector('.row-detail').getBoundingClientRect().top - row.getBoundingClientRect().top, row.querySelector('.topic-tags').innerText];
      const topics = row.querySelector('[data-topics-fact]').innerText;
      row.querySelector('.deadline-toggle').click();
      return Math.abs(after[0] - before[0]) > 1 || after[1] !== before[1]
        || topics.split('; also ')[0] !== `Topics: ${[...row.querySelectorAll('.tag')].map(tag => tag.textContent).join(', ')}`;
    }).map(row => row.dataset.edition)), [], 'The row keeps its height, and the panel names every topic');

    const icml = row(page, 'icml-2027');
    await icml.locator('.deadline-toggle').click();
    assert.deepEqual(await icml.locator('.step-gap:visible').allInnerTexts(), ['8 days', '~3 weeks', '~3 months', '3 months']);
    assert(await icml.locator('[data-deadline-row]').evaluateAll(stops => stops.slice(0, -1).every((stop, i) => {
      const gap = stop.querySelector('.step-gap').getBoundingClientRect();
      return gap.left > stop.getBoundingClientRect().left + 12 && gap.right < stops[i + 1].getBoundingClientRect().left;
    })), 'The time stands between its two steps');
    const [steps, venue, rules, links] = await Promise.all(['.detail-schedule', '.about-archival', '.paper-rules', '.detail-links'].map(part => icml.locator(part).boundingBox()));
    assert(venue.y > steps.y + steps.height && venue.x + venue.width <= rules.x && rules.x + rules.width <= links.x, 'Below the schedule: venue, rules, links');
    const file = icml.locator('.detail-links .to-calendar');
    assert.equal(await text(file), 'Add to calendar');
    assert.deepEqual(await file.evaluate(link => [link.getAttribute('href'), link.hasAttribute('download')]), ['conferences/icml-2027.ics', true]);

    // The size has a column from 1440px and stands in the opened row below that.
    for (const [width, column] of [[1440, true], [1439, false]]) {
      await page.setViewportSize({width, height: 1000});
      assert.equal(await page.locator('#panel-deadlines th', {hasText: /^Size$/}).isVisible(), column, `Column at ${width}px`);
      assert.equal(await icml.locator('td[data-label="Size"]').isVisible(), column);
      assert.equal(await icml.locator('.fact-size').isVisible(), !column);
    }
    assert.equal(await text(icml.locator('.fact-size')), 'Size: XXL');
    await page.setViewportSize({width: 1700, height: 1000});
    assert.equal(Math.round((await page.locator('main').boundingBox()).width), 1560, 'Wide screens get a wider page');
  });
  console.log('Opened row passed: same row above, topics, time between steps, calendar file, size.');
}

// Phones keep their cards: one column, closed and opened, with the new texts and marks.
export async function checkPhoneRows(page, url) {
  for (const width of [390, 760]) {
    await onPage(page, url, {width, height: 844}, async page => {
      // Every block spans the card, one below the other.
      const column = boxes => boxes.every((box, i) => Math.abs(box.left - 15) <= 15 && Math.abs(width - 15 - box.right) <= 15 && (!i || box.top >= boxes[i - 1].bottom - 1));
      const boxes = locator => locator.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().toJSON()).sort((a, b) => a.top - b.top));
      assert(column(await boxes(listed(page))), `One card per line at ${width}px`);
      const card = row(page, 'aamas-2027');
      assert.equal(await text(card.locator('.next-summary')), 'Thu, Nov 5 23:59 AoE Blue Sky Ideas abstract registration Main papers closed Your time: Fri, Nov 6, 12:59 CET');
      assert(await card.locator('[data-own-clock]').isHidden(), 'The long form is enough');
      assert.equal(await row(page, 'neurips-2027').locator('[data-time-left]').evaluate(node => getComputedStyle(node, '::before').backgroundColor), 'rgba(0, 0, 0, 0)');
      await card.locator('.mobile-info-toggle').click();
      const parts = card.locator('[data-deadline-row], [data-submission-facts], .about-venue > *, .detail-links, td.mobile-detail:not(.row-detail)');
      assert(await parts.count() >= 13 && column(await boxes(parts)), `One column in an open card at ${width}px`);
    });
  }
  console.log('Phone rows passed: one column, new texts and marks.');
}

// The marks carry the meaning: they stay in high contrast and on paper, and without
// scripts the opened panel keeps its two columns.
export async function checkMarksEverywhere(page, url) {
  const marks = {
    row: '#deadlines-body [data-edition="aamas-2027"] [data-time-left]::before',
    estimate: '#deadlines-body [data-edition="neurips-2027"] [data-time-left]::before',
    step: '#deadlines-body [data-edition="icml-2027"] [data-deadline-type="full_paper"]::before',
    line: '#deadlines-body [data-edition="icml-2027"] [data-deadline-type="full_paper"]::after',
    guide: '.shapes i:nth-child(1)', decisionGuide: '.shapes i:nth-child(2)',
    arrow: '#deadlines-body [data-edition="icml-2027"] .expand-icon', topics: '.topic-family summary::after', menu: '.ask-menu::after',
  };
  const open = async page => {
    await page.evaluate(() => localStorage.setItem('venue-radar:starred', '["icml", "kdd", "aamas"]'));
    await page.reload();
    await at(page, '2026-10-06T12:00:00Z');
    await row(page, 'icml-2027').locator('.deadline-toggle').click();
    return page.evaluate(marks => Object.fromEntries(Object.entries(marks).map(([name, selector]) => {
      const [node, pseudo] = selector.split('::');
      const {backgroundColor, borderTopColor, printColorAdjust} = getComputedStyle(document.querySelector(node), pseudo && `::${pseudo}`);
      return [name, {fill: backgroundColor, edge: borderTopColor, print: printColorAdjust}];
    })), marks);
  };
  await onPage(page, url, {forcedColors: 'active'}, async page => {
    const shown = await open(page);
    const paper = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    for (const [name, mark] of Object.entries(shown)) {
      if (name === 'estimate') assert(mark.fill === paper && mark.edge !== paper, 'High contrast: an outline is an estimate');
      else assert.notEqual(mark.fill, paper, `High contrast: ${name}`);
    }
  });
  await onPage(page, url, {}, async page => {
    for (const [name, mark] of Object.entries(await open(page)).filter(([name]) => !['arrow', 'topics', 'menu'].includes(name))) assert.equal(mark.print, 'exact', `On paper: ${name}`);
  });
  await onPage(page, url, {javaScriptEnabled: false}, async page => {
    const placed = await page.locator('#deadlines-body .row-detail:has(.about-archival)').evaluateAll(panels => panels.map(panel => {
      const [facts, venue] = ['.detail-facts', '.about-archival'].map(part => panel.querySelector(part).getBoundingClientRect().left);
      const links = [...panel.querySelectorAll('.detail-links .evidence-line a')].map(link => link.getBoundingClientRect().top);
      return Math.abs(venue - facts) < 1 && new Set(links).size === links.length;
    }));
    assert(placed.length > 100 && placed.every(Boolean), 'Without scripts: the venue in the first column, one link per line');
  });
  console.log('Marks passed: high contrast, paper, and the panel without scripts.');
}
