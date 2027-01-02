import assert from 'node:assert/strict';
import {clearFilters, onlyOpen, showClosed} from './ui.mjs';

// Regressions for ADR-039: cutoff clock and local time, mobile next step,
// stable focus across re-renders, normalized search, empty states, successor
// links, the calendar menu, the tablet table and the no-JS conference table.
export async function checkVenueFeatures(page, url) {
  await page.setViewportSize({width: 1440, height: 1000});
  await page.evaluate(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); });
  await page.locator('#tab-deadlines').click();
  await clearFilters(page);
  await showClosed(page, false);
  const row = id => page.locator(`[data-deadline-group][data-edition="${id}"]`);

  // Confirmed exact cutoffs show their recorded clock; estimates never do.
  const mlsysSummary = row('mlsys-2027').locator('.next-summary');  // ADR-068 collapsed summary
  // MLSys: CFP says 20:00 UTC, homepage 12:00 PDT; the earliest instant is stored with a note.
  assert.equal(await mlsysSummary.locator('[data-next-when]').innerText(), 'Fri, Oct 30 12:00 UTC-7*');
  assert.equal(await mlsysSummary.locator('.deadline-clock').innerText(), '12:00 UTC-7');
  assert.equal(await mlsysSummary.locator('.cutoff-note-mark').innerText(), '*');
  const [markBox, clockBox] = await Promise.all([mlsysSummary.locator('.cutoff-note-mark'), mlsysSummary.locator('.deadline-clock')]
    .map(locator => locator.boundingBox()));
  assert(Math.abs(markBox.y - clockBox.y) < 4 && markBox.x > clockBox.x, 'The asterisk stays on the clock line');
  // ADR-060: collapsed rows keep only the asterisk; the note shows once, below
  // all milestones, when the conference is opened.
  const notes = row('mlsys-2027').locator('.cutoff-notes');
  assert(!(await notes.isVisible()), 'The cutoff note waits until the row is opened');
  await row('mlsys-2027').locator('.deadline-toggle').click();
  assert.equal(await notes.locator('p').count(), 1);
  assert.match(await notes.innerText(), /^(Note:\s*)?\* .*Earliest instant stored\.$/);
  const lastMilestone = await row('mlsys-2027').locator('[data-deadline-row]:visible').last().boundingBox();
  assert((await notes.boundingBox()).y >= lastMilestone.y + lastMilestone.height - 1, 'The note sits below every milestone');
  await row('mlsys-2027').locator('.deadline-toggle').click();
  const ida = row('ida-2027');
  await ida.locator('.deadline-toggle').click();
  assert.equal(await ida.locator('.cutoff-notes p').count(), 1, 'A note shared by several milestones appears once');
  assert(await ida.locator('.cutoff-note-mark').count() > 1, 'Each affected date keeps its asterisk');
  await ida.locator('.deadline-toggle').click();
  // ADR-080: an estimate names the day we expect and the weeks it may fall in; a day without an hour says so.
  const when = id => row(id).locator('[data-next-when] > span').allInnerTexts();
  assert.deepEqual(await when('uai-2027'), ['Around Feb 25, 2027', 'Feb 4 – Mar 11']);
  assert.equal(await row('uai-2027').locator('.deadline-clock').count(), 0, 'Estimated rows have no clock');
  assert.deepEqual(await when('ifac-sysid-2027'), ['Sun, Oct 11', 'no hour given']);
  assert.equal(await row('ifac-sysid-2027').locator('.next-summary .deadline-clock').count(), 0,
    'Date-only cutoffs have no clock');
  assert.match(await row('aamas-2027').locator('.next-summary .deadline-clock').innerText(), /^23:59 AoE$/);

  // Re-rendering never detaches the focused control.
  const toggle = row('aamas-2027').locator('.deadline-toggle');
  await toggle.focus();
  await page.keyboard.press('Enter');
  assert(await toggle.evaluate(button => document.activeElement === button), 'Milestone toggle keeps focus');
  await page.evaluate(() => applyFilters());
  assert(await toggle.evaluate(button => document.activeElement === button), 'Minute refresh keeps focus');
  await page.keyboard.press('Enter');

  // Search folds accents, requires every word and matches short words at word starts.
  await clearFilters(page);
  const visibleIds = () => page.locator('[data-deadline-group]:visible').evaluateAll(rows => rows.map(r => r.dataset.edition));
  const search = async query => page.evaluate(q => { document.querySelector('#search').value = q; applyFilters(); }, query);
  await search('Montréal');
  const accented = await visibleIds();
  await search('montreal');
  assert.deepEqual(accented, await visibleIds());
  assert(accented.includes('aaai-2027'));
  await search('control lisbon');
  assert.deepEqual(await visibleIds(), await (async () => { await search('lisbon control'); return visibleIds(); })());
  assert(await page.evaluate(() => matchesSearch(' aies 2027 ', parseSearch('ai')) && !matchesSearch(' fairness ', parseSearch('ai'))));
  await search('');

  // An empty filtered view explains hidden closed rows and offers to show them.
  await showClosed(page, false);
  await search('iclr 2027');
  assert(await page.locator('#deadlines-empty').isVisible());
  assert.match(await page.locator('#deadlines-empty').innerText(), /1 matching conference is closed/);
  assert(await page.locator('#show-hidden').isVisible());
  await page.locator('#deadlines-empty').getByRole('button', {name: 'Show it'}).click();
  assert(!(await onlyOpen(page)));
  assert(await page.locator('#show-hidden').evaluate(input => document.activeElement === input), 'Focus stays on a stable control');
  assert(await row('iclr-2027').isVisible());
  assert(!(await page.locator('#deadlines-empty').isVisible()));
  const successor = row('iclr-2027').locator('[data-successor-link]');
  assert(await successor.isVisible(), 'Closed editions link their tracked successor');
  assert.equal(await successor.innerText(), 'Next: ICLR 2028 · around Sep 2027');
  assert.equal(await row('ieee-cdc-2026').locator('[data-successor-link]').textContent(), 'Next: IEEE CDC 2027 · Mar 2027', 'A published date needs no "around"');
  // The successor row is hidden by the "2027" search; following the link reveals it.
  assert(!(await row('iclr-2028').isVisible()));
  await successor.click();
  assert(await row('iclr-2028').isVisible(), 'Successor link reveals a filtered-out successor');
  assert(await row('iclr-2028').locator('td a').first().evaluate(link => document.activeElement === link));
  assert.equal(await row('iclr-2028').getAttribute('data-expanded'), 'true', 'The row opens, as after any link to an edition');
  await search('');
  await showClosed(page, false);

  // ADR-073: a closed row shows two topics, and a chosen topic is one of them.
  const firstTopics = () => row('icml-2027').locator('.tag').evaluateAll(tags => tags.slice(0, 2).map(tag => tag.dataset.topic));
  const topicsBefore = await firstTopics();
  const later = await row('icml-2027').locator('.tag').last().getAttribute('data-topic');
  assert(!topicsBefore.includes(later));
  await page.evaluate(topic => { document.querySelector(`[data-topic-family][value="${topic}"]`).checked = true; applyFilters(); }, later);
  assert((await firstTopics()).includes(later), 'The chosen topic moves into view');
  await clearFilters(page);
  await showClosed(page, false);
  assert.deepEqual(await firstTopics(), topicsBefore, 'Clearing restores the order');

  // Active filter badge counts restrictions inside the panel.
  if (!(await page.locator('#filter-details').evaluate(details => details.open))) {
    await page.locator('#filter-details > summary').click();
  }
  await page.locator('[data-filter-group="size"][value="xxl"]').check();
  assert.equal(await page.locator('#filter-count').innerText(), '1 active');
  await clearFilters(page);
  assert(await page.locator('#filter-count').isHidden());
  await showClosed(page, false);

  // Calendar menu: aggregate feeds, pickers and the per-row series shortcut.
  const menu = page.locator('#calendar-menu');
  await menu.locator('summary').click();
  assert(await menu.evaluate(details => details.open));
  const seriesActions = menu.locator('#feed-series').locator('xpath=..').locator('[data-feed-actions]');
  await menu.locator('#feed-series').selectOption('series/iclr.ics');
  assert.equal(await seriesActions.locator('[data-feed-webcal]').getAttribute('href'), 'webcal://gon-uri.github.io/venue-radar/series/iclr.ics');
  assert.equal(await seriesActions.locator('[data-feed-download]').getAttribute('href'), 'series/iclr.ics');
  await page.keyboard.press('Escape');
  assert(!(await menu.evaluate(details => details.open)));
  // Restored form state (back/forward) is re-applied to the links on pageshow.
  await page.evaluate(() => {
    document.querySelector('#feed-series').value = 'series/aistats.ics';
    window.dispatchEvent(new Event('pageshow'));
  });
  assert.equal(await seriesActions.locator('[data-feed-download]').getAttribute('href'), 'series/aistats.ics');
  // Keyboard focus leaving the open menu closes it; Escape works from anywhere.
  await menu.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert(await menu.evaluate(details => details.open));
  await page.locator('#search').focus();
  assert(!(await menu.evaluate(details => details.open)), 'Menu closes when focus leaves it');
  await menu.locator('summary').click();
  await page.evaluate(() => document.body.focus());
  await page.keyboard.press('Escape');
  assert(!(await menu.evaluate(details => details.open)), 'Escape closes the menu from outside');
  await page.locator('#tab-conferences').click();
  const seriesShortcut = page.locator('#upcoming-conferences-body [data-edition="neurips-2027"] [data-subscribe-series]');
  assert.match(await seriesShortcut.getAttribute('aria-label'), /^Series feed: /);
  await seriesShortcut.click();
  assert(await menu.evaluate(details => details.open));
  assert.equal(await menu.locator('#feed-series').inputValue(), 'series/neurips.ics');
  await page.keyboard.press('Escape');
  assert(await seriesShortcut.evaluate(link => document.activeElement === link), 'Escape returns focus to the row');
  assert.equal(await menu.locator('#feed-series option[value="series/lod.ics"]').textContent(), 'AIS (formerly LOD)');
  await page.locator('#tab-deadlines').click();

  // Mobile cards show the counted-down action under Time left.
  await page.setViewportSize({width: 390, height: 844});
  const nextStep = row('mlsys-2027').locator('.next-summary');
  assert(await nextStep.isVisible());
  assert.match(await nextStep.innerText(), /^Fri, Oct 30 12:00 UTC-7\*$/m);
  assert.match(await nextStep.innerText(), /^Research & industrial paper$/m);
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), 'Mobile next step fits');
  await showClosed(page, true);
  const milestoneCell = row('iclr-2027').locator('td[data-label="Next milestone"]');
  const summary = await milestoneCell.locator('.next-summary').boundingBox();
  const next = await milestoneCell.locator('[data-successor-link]').boundingBox();
  assert(Math.abs(next.x - summary.x) < 2 && next.y > summary.y, 'Mobile successor link sits under the milestone');
  await showClosed(page, false);
  await page.setViewportSize({width: 1440, height: 1000});

  // Tablet: headers, names, places, dates and notes wrap between words, never inside
  // them (an earlier build split "Size" and 78 cells at 768px).
  const texts = ['th:not(.toggle-col)', 'td[data-label="Conference"] a', '.where', '.own-clock', '.day', '.window', '.deadline-clock', '.no-hour', '.next-what', '.status-tag', '.papers-note', '.archival-tag'];
  for (const width of [768, 820, 900]) {
    await page.setViewportSize({width, height: 1024});
    const splits = await page.locator(texts.map(part => `#panel-deadlines ${part}:visible`).join()).evaluateAll(elements => elements.flatMap(element =>
      [...element.textContent.matchAll(/[^\s–/-]+[–/-]?/g)].filter(word => {
        const range = document.createRange();
        range.setStart(element.firstChild, word.index);
        range.setEnd(element.firstChild, word.index + word[0].length);
        return range.getClientRects().length > 1;
      }).map(word => `${word[0]} in ${element.textContent}`)));
    assert.deepEqual(splits, [], `No mid-word breaks at ${width}px`);
  }
  await page.setViewportSize({width: 1440, height: 1000});

  // Without JavaScript the conference table (dates and locations) is visible.
  const fallback = await page.context().browser().newPage({javaScriptEnabled: false, viewport: {width: 1440, height: 1000}});
  await fallback.goto(url);
  assert(await fallback.locator('#panel-conferences').isVisible());
  assert(await fallback.locator('#upcoming-conferences-body [data-edition="neurips-2026"] td[data-label="Dates"]').isVisible());
  assert(await fallback.locator('.noscript-note').isVisible());
  assert.equal(await fallback.locator(':is(.status-tag, .papers-note, .own-clock, .time-left):visible').count(), 0, 'No live tags, notes or countdowns without scripts');
  assert(await fallback.locator('[data-deadline-group][data-edition="icml-2027"] .tag').evaluateAll(tags =>
    tags.length === 4 && tags.every(tag => tag.getBoundingClientRect().width > 40)), 'Without scripts the row itself names every topic (ADR-080)');
  assert(!(await fallback.locator('#panel-deadlines th', {hasText: 'Time left'}).isVisible()), 'No empty live columns');
  await fallback.locator('#calendar-menu > summary').click();
  assert(await fallback.locator('[data-feed-download]').first().isVisible());
  assert.equal(await fallback.locator('[data-copy-feed]:visible').count(), 0, 'No inert Copy buttons without JS');
  await fallback.close();

  await clearFilters(page);
  await showClosed(page, false);
  await page.evaluate(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); applyFilters(); });
  console.log('Venue features passed: cutoff clocks, focus, search, empty states, successors, calendar menu, mobile, tablet and no-JS.');
}
