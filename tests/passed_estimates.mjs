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

  // RecSys 2027: abstract estimated for April 14, paper for April 21.
  await day('2027-04-13');
  assert.match(await text('[data-time-left]'), /^~\d/);
  assert.equal(await text('[data-next-when]'), 'April 14, 2027');
  await day('2027-04-20');
  assert.equal(await text('[data-time-left]'), 'any day');
  assert.equal(await text('[data-next-when]'), 'Expected by April 28, 2027');
  assert.equal(await text('[data-submission-status]'), 'Estimated');
  assert.equal(await row.locator('[data-time-left-sr]').textContent(), 'Any day now, estimated');
  assert.match(await row.locator('[data-submission-status]').getAttribute('data-tip'), /^Our estimated date has passed/);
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

  // The same words on the starred timeline and on the venue's own page.
  await page.evaluate(() => localStorage.setItem('venue-radar:starred', JSON.stringify(['recsys', 'kdd'])));
  await reload(page);
  await day('2027-04-20');
  const line = page.locator('.tl-row').filter({hasText: 'RecSys'});
  assert.match(await line.locator('.visually-hidden').textContent(), /First required step any day now, estimated for Apr 14, 2027/);
  // The paper is estimated for April 21: "any day" too, until its abstract is over.
  await day('2027-04-22');
  assert.equal(await line.locator('.tl-label').first().textContent(), 'any day');
  await day('2027-04-30');
  assert.match(await line.locator('.visually-hidden').textContent(), /Submission closed Apr 21, 2027 \(estimated\)/);
  assert(!(await line.locator('.tl-label').allTextContents()).includes('any day'));
  assert.deepEqual(await page.locator('[data-deadline-group][data-edition="recsys-2027"] [data-deadline-type="full_paper"] [data-deadline-passed]').allTextContents(), ['Passed'],
    'The opened schedule agrees with the closed row');
  await day('2027-04-20');
  await page.evaluate(() => localStorage.removeItem('venue-radar:starred'));
  const folder = base.endsWith('/') ? base : base.replace(/[^/]*$/, '');
  const venueLine = async (series, text) => {
    const own = await page.context().browser().newPage();
    await own.addInitScript((text) => { Date.now = () => Date.parse(`${text}T12:00:00Z`); }, text);
    await own.goto(new URL(`series/${series}/index.html`, folder).href);
    const line = await own.locator('.is-featured .next').textContent();
    await own.close();
    return line;
  };
  assert.match(await venueLine('recsys', '2027-04-20'), /: any day now$/);
  // As in the list, a passed estimate gives way to a track that is due sooner.
  assert.match(await venueLine('mtns', '2028-02-10'), /^Extended abstract submission.*: ~4 days left$/);
  // Once the required first step is over, its paper is no longer expected any day.
  assert.match(await venueLine('recsys', '2027-04-30'), /^Main-track paper notification: .* left$/);
  // Only submission steps get extra days: not a decision, and never into the meeting.
  assert.match(await venueLine('icdl', '2027-05-25'), /^Late-breaking result.* left$/, 'Its estimated decision was May 21');
  await day('2027-10-02');
  const late = page.locator('[data-deadline-group][data-edition="discovery-science-2027"]');
  assert.equal(await late.locator('[data-next-when]').innerText(), 'Expected by October 4, 2027', 'The day before the meeting');
  await late.locator('.deadline-toggle').click();
  assert.equal(await late.locator('[data-deadline-type="notification"] [data-deadline-passed]').textContent(), 'Passed');
  assert.match(await venueLine('aaltd', '2027-08-31'), /^Conference: .* left$/);
  assert.equal(await venueLine('aaltd', '2027-09-07'), '');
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
  console.log('Passed estimates passed: any day for two weeks, list order, schedule, ranges, agenda, starred timeline and venue page.');
}
