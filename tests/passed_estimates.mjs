import assert from 'node:assert/strict';
import {reload} from './ui.mjs';

// Regressions for ADR-078: when our own estimate passes and the organizers have
// published nothing, the step is "any day" for two weeks instead of closed.
export async function checkPassedEstimates(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const day = (text) => page.evaluate((text) => { Date.now = () => Date.parse(`${text}T12:00:00Z`); applyFilters(); }, text);
  const row = page.locator('[data-deadline-group][data-edition="recsys-2027"]');
  const text = (selector) => row.locator(selector).innerText();
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);

  // RecSys 2027: abstract estimated for April 14, paper for April 21. The row names the
  // day we expect and the weeks it may fall in: 21 days before to 14 after, never in the
  // past (ADR-080). In the last week before it, a number of days would say too much.
  const when = () => row.locator('[data-next-when] > span').allInnerTexts();
  for (const [date, left, weeks] of [['2027-03-20', '~4 weeks', 'Mar 24 – Apr 28'], ['2027-04-07', '~7 days', 'Apr 7 – 28'], ['2027-04-08', 'any day', 'Apr 8 – 28']]) {
    await day(date);
    assert.equal(await text('[data-time-left]'), left, date);
    assert.deepEqual(await when(), ['Around Apr 14', weeks], date);
  }
  await day('2027-04-20');
  assert.equal(await text('[data-time-left]'), 'any day');
  assert.deepEqual(await when(), ['Expected by Apr 28']);
  assert.equal(await row.locator('[data-time-left-sr]').textContent(), 'Any day now, estimated');
  await row.locator('[data-next-when] .day').focus();
  assert.match(await page.locator('#tip-bubble').innerText(), /^Our estimated date has passed/);
  assert(await row.locator('[data-submission-status]').isHidden(), 'The date says that it is an estimate, so there is no tag');
  // The list stays in the order of the dates it shows.
  const order = () => page.evaluate(() => [...document.querySelectorAll('#deadlines-body > [data-deadline-group]')].filter(item => !item.hidden)
    .map(item => latestTime(stateByRow.get(item).milestone)));
  const times = await order();
  assert.deepEqual(times, [...times].sort((a, b) => a - b));
  // The opened schedule does not call the step passed, and marks it as the next one.
  await row.locator('.deadline-toggle').click();
  const step = row.locator('[data-deadline-row][data-deadline-type="abstract"]');
  assert.equal(await step.locator('[data-deadline-passed]').textContent(), '');
  assert.match(await step.getAttribute('class'), /is-next/);
  assert.match(await step.innerText(), /^April 14, 2027/, 'The schedule keeps the estimate itself');
  // Time ranges and the agenda use the date shown.
  await page.evaluate(() => { setWithin(30); applyFilters(); });
  assert(await row.isVisible());
  await page.evaluate(() => { setWithin(0); applyFilters(); });
  await page.locator('.view-switch [data-view="agenda"]').click();
  assert.deepEqual(await page.locator('.agenda-group th').allTextContents(), ['This week', 'Next 30 days', 'Later']);
  assert.deepEqual(await row.evaluate(item => [item.dataset.agendaDay, item.dataset.agendaMonth]), ['28', 'Apr'], 'The margin holds a date');
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('#deadlines-body > [data-deadline-group]:not([hidden])')]
    .filter(item => !/^\d+$/.test(item.dataset.agendaDay)).map(item => item.dataset.edition)), []);
  await page.locator('.view-switch [data-view="table"]').click();
  // Two weeks on, the venue counts as closed; a published deadline closes at once.
  await day('2027-04-29');
  assert(await row.isHidden());
  const published = page.locator('[data-deadline-group][data-edition="iccp-2027"]');
  await day('2027-03-10');
  assert(await published.isVisible());
  await day('2027-03-20');
  assert(await published.isHidden(), 'ICCP closes on its confirmed date');

  // The same words on the radar's path of a starred venue and on the venue's own page.
  await page.evaluate(() => localStorage.setItem('venue-radar:starred', JSON.stringify(['recsys', 'kdd'])));
  await reload(page);
  await day('2027-04-20');
  await page.evaluate(() => { starredOnly.checked = true; applyFilters(); });
  const line = page.locator('[data-radar-rows] [data-row="recsys-2027"]');
  const labels = () => page.evaluate(() => [...radarLayers.names.nodes].filter(([key]) => key.startsWith('recsys-2027|')).map(([, node]) => node.textContent));
  assert.match(await line.getAttribute('aria-label'), /First required step any day now, estimated for Apr 14, 2027/);
  // The paper is estimated for April 21: "any day" too, until its abstract is over.
  await day('2027-04-22');
  assert.equal((await labels())[0], 'any day');
  await day('2027-04-30');
  assert.match(await line.getAttribute('aria-label'), /Submission closed Apr 21, 2027 \(estimated\)/);
  assert(!(await labels()).some((text) => text.includes('any day')));
  assert.deepEqual(await page.locator('[data-deadline-group][data-edition="recsys-2027"] [data-deadline-type="full_paper"] [data-deadline-passed]').allTextContents(), ['Passed'],
    'The opened schedule agrees with the closed row');
  await day('2027-04-20');
  await page.evaluate(() => { starredOnly.checked = false; localStorage.removeItem('venue-radar:starred'); });
  const folder = base.endsWith('/') ? base : base.replace(/[^/]*$/, '');
  const venueLine = async (series, text, change = '') => {
    const own = await page.context().browser().newPage();
    await own.addInitScript(([text, change]) => {
      Date.now = () => Date.parse(`${text}T12:00:00Z`);
      // Other data for a row, before the page's own script reads it.
      if (change) new MutationObserver(() => document.querySelectorAll('tr[data-instant]').forEach((0, eval)(change))).observe(document, {childList: true, subtree: true});
    }, [text, String(change)]);
    await own.goto(new URL(`series/${series}/index.html`, folder).href);
    const line = await own.locator('.is-featured .next').textContent();
    await own.close();
    return line;
  };
  assert.match(await venueLine('recsys', '2027-04-20'), /: any day now$/);
  // As in the list, a passed estimate gives way to a track that is due sooner.
  assert.match(await venueLine('mtns', '2028-02-10'), /^Extended abstract submission.*: any day now$/);
  // Once the required first step is over, its paper is no longer expected any day.
  assert.match(await venueLine('recsys', '2027-04-30'), /^Main-track paper notification: .* left$/);
  // Our estimate of a first step closes the venue, so its page no longer waits for a paper
  // that is weeks away: here with the abstract two weeks earlier than in the data.
  assert.match(await venueLine('recsys', '2027-04-16', (row) => {
    if (row.dataset.type === 'abstract') Object.assign(row.dataset, {instant: '2027-04-01T12:00:00Z', until: '2027-04-01T12:00:00Z'});
  }), /^Main-track paper notification: .* left$/);
  // A published one leaves the paper to those who took it (ADR-080).
  assert.match(await venueLine('ijcai', '2027-01-06'), /^Full paper submission.* \(registered papers only\): .* left$/);
  // The last day before an estimated date is a day, not zero.
  assert.match(await venueLine('recsys', '2027-07-09'), /^Main-track paper notification: ~1 day left$/);
  // Only submission steps get extra days: not a decision, and never into the meeting.
  assert.match(await venueLine('icdl', '2027-05-25'), /^Late-breaking result.* left$/, 'Its estimated decision was May 21');
  await day('2027-10-02');
  const late = page.locator('[data-deadline-group][data-edition="discovery-science-2027"]');
  assert.equal(await late.locator('[data-next-when]').innerText(), 'Expected by Oct 4', 'The day before the meeting');
  await late.locator('.deadline-toggle').click();
  assert.equal(await late.locator('[data-deadline-type="notification"] [data-deadline-passed]').textContent(), 'Passed');
  assert.equal(await venueLine('aaltd', '2027-09-04'), '', 'The meeting, estimated for September 3, gets no extra days');
  assert.match(await venueLine('aaltd', '2027-08-31'), /^Conference: .* left$/, 'Only a submission step is due any day, not a meeting (ADR-078)');
  // A venue that closes above the reader does not move the rows in view.
  for (const width of [390, 1440]) {
    await page.setViewportSize({width, height: 844});
    await page.goto(base);
    await day('2027-03-10');
    const next = page.locator('[data-deadline-group][data-edition="iccp-2027"] ~ [data-deadline-group]:not([hidden])').first();
    const edition = await next.getAttribute('data-edition');
    const top = () => page.locator(`[data-deadline-group][data-edition="${edition}"]`).evaluate(item => Math.round(item.getBoundingClientRect().top));
    await next.evaluate(item => scrollBy({top: item.getBoundingClientRect().top - 120, behavior: 'instant'}));
    const at = (seconds) => page.evaluate((seconds) => {
      const {time} = stateByRow.get(document.querySelector('[data-deadline-group][data-edition="iccp-2027"]')).milestone;
      Date.now = () => time + seconds * 1000;
      refreshInPlace();
    }, seconds);
    await at(-30);
    const before = await top();
    await at(30);
    assert(await published.isHidden());
    assert(Math.abs(await top() - before) <= 1, `${edition} stays in place at ${width}px when ICCP closes`);
  }
  await page.goto(base);
  console.log('Passed estimates passed: likely weeks, any day until two weeks after, list order, schedule, ranges, agenda, starred paths and venue page.');
}
