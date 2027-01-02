import assert from 'node:assert/strict';

// Regressions for ADR-068 and ADR-080: rows open from anywhere into a full-width
// panel (a horizontal schedule above the venue facts; vertical on phones).
export async function checkRowTimeline(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const row = id => page.locator(`#deadlines-body [data-deadline-group][data-edition="${id}"]`);
  await page.setViewportSize({width: 1440, height: 1000});
  await page.goto(base);
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-11-20T12:00:00Z');
    applyFilters();
  });
  const ncm = row('ncm-2027');

  // The chevron leads the row, left of the name.
  const chevron = await ncm.locator('.deadline-toggle').boundingBox();
  const name = await ncm.locator('td[data-label="Conference"] a').boundingBox();
  assert(chevron.x + chevron.width <= name.x, 'The chevron sits before the conference name');
  assert.equal(await page.locator('#panel-deadlines th.toggle-col').textContent(), 'Details');

  // The collapsed milestone cell shows one milestone with a short label; its tooltip has the full one.
  const summary = ncm.locator('.next-summary');
  assert.equal(await summary.locator('[data-next-when]').innerText(), 'Thu, Dec 3 23:59 UTC-8');
  assert.equal(await summary.locator('[data-next-what]').innerText(), 'Individual oral abstracts');
  assert(!(await summary.innerText()).includes('members only'), 'Long qualifiers wait for the opened schedule');
  assert.match(await summary.locator('[data-next-what]').getAttribute('title'), /^Individual oral abstracts \(NCM members only;/);
  assert(!(await ncm.locator('.row-detail').isVisible()));
  assert.equal(await ncm.evaluate(tr => getComputedStyle(tr).cursor), 'pointer');

  // A click anywhere on the summary opens the row; links do not.
  await ncm.locator('td[data-label="Conference"] a').evaluate(link => link.addEventListener('click', event => event.preventDefault(), {once: true}));
  await ncm.locator('td[data-label="Conference"] a').click();
  assert.equal(await ncm.getAttribute('data-expanded'), 'false', 'The name link keeps its own behaviour');
  await ncm.locator('td[data-label="Accept. rate"]').click();
  assert.equal(await ncm.getAttribute('data-expanded'), 'true');
  assert.equal(await ncm.locator('.deadline-toggle').getAttribute('aria-expanded'), 'true');

  // The panel spans the row: the timeline across its full width, the facts below (ADR-080).
  const panel = await ncm.locator('.row-detail').boundingBox();
  const rowBox = await ncm.boundingBox();
  assert(Math.abs(panel.width - rowBox.width) < 2, 'The panel spans every column');
  const facts = await ncm.locator('.detail-facts').boundingBox();
  const schedule = await ncm.locator('.detail-schedule').boundingBox();
  assert(schedule.y + schedule.height <= facts.y, 'The facts sit below the timeline');
  assert(schedule.width > panel.width * .9 && Math.abs(schedule.width - facts.width) < 2, 'Both use the full width');
  const stops = ncm.locator('.row-detail [data-deadline-row]');
  assert.equal(await stops.count(), 4);
  const dots = await stops.evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    const dot = getComputedStyle(item, '::before');
    return {x: box.x, y: box.y, width: dot.width, order: dot.order};
  }));
  assert(dots.every(dot => Math.abs(dot.y - dots[0].y) < 1 && dot.width === '12px' && dot.order === '1'), 'Stops share one line');
  assert(dots.every((dot, index) => index === 0 || dot.x > dots[index - 1].x), 'Stops run left to right');
  assert.equal(await ncm.locator('.row-detail .is-next').count(), 1);
  assert.equal(await ncm.locator('.row-detail .is-next').getAttribute('data-deadline-type'), await ncm.locator('[data-summary]').getAttribute('data-deadline-type'));
  // ADR-080: a circle is a step of the author, a diamond a decision, a square the
  // meeting. Filled is published, an outline is our estimate.
  const shapes = item => item.locator('.row-detail [data-deadline-row]').evaluateAll(stops => stops.map(stop => {
    const mark = getComputedStyle(stop, '::before');
    const shape = mark.transform !== 'none' ? 'diamond' : mark.borderRadius === '50%' ? 'circle' : 'square';
    return `${mark.backgroundColor === mark.borderTopColor ? 'filled' : 'outlined'} ${shape}`;
  }));
  assert.deepEqual(await shapes(ncm), ['filled circle', 'filled diamond', 'filled circle', 'filled square']);
  await row('neurips-2027').locator('.deadline-toggle').click();
  assert.deepEqual(await shapes(row('neurips-2027')), ['outlined circle', 'outlined circle', 'outlined diamond', 'outlined square']);
  await row('neurips-2027').locator('.deadline-toggle').click();
  // Passed stops are grey; the next stop carries the accent.
  await page.evaluate(() => { Date.now = () => Date.parse('2026-12-10T12:00:00Z'); applyFilters(); });
  const past = ncm.locator('.row-detail .is-past').first();
  const token = name => page.evaluate(name => {
    const probe = document.createElement('i');
    probe.style.color = `var(${name})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, name);
  assert.equal(await past.locator('time').evaluate(node => getComputedStyle(node).color), await token('--muted'));
  assert.equal(await ncm.locator('.row-detail .is-next').evaluate(node => getComputedStyle(node, '::before').backgroundColor), await token('--accent'));
  // Clicks inside the open panel keep it open; the summary closes it.
  await ncm.locator('.row-detail').click({position: {x: 8, y: 8}});
  assert.equal(await ncm.getAttribute('data-expanded'), 'true');
  await ncm.locator('td[data-label="Topics"]').click();
  assert.equal(await ncm.getAttribute('data-expanded'), 'false');

  // Keyboard: the chevron stays the control.
  await ncm.locator('.deadline-toggle').focus();
  await page.keyboard.press('Enter');
  assert.equal(await ncm.getAttribute('data-expanded'), 'true');
  assert.match(await ncm.locator('.deadline-toggle').getAttribute('aria-label'), /^Hide schedule and sources for NCM/);
  await page.keyboard.press('Enter');
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));

  // Phones: the open card shows the schedule as a vertical line of dots.
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(base);
  await page.evaluate(() => {
    Date.now = () => Date.parse('2026-11-20T12:00:00Z');
    applyFilters();
  });
  await ncm.locator('td[data-label="Conference"]').click({position: {x: 220, y: 12}});
  assert.equal(await ncm.getAttribute('data-mobile-expanded'), 'true', 'A tap on the card opens it');
  const phoneDots = await ncm.locator('.row-detail [data-deadline-row]').evaluateAll(items => items.map(item => {
    const box = item.getBoundingClientRect();
    return {x: box.x, y: box.y, position: getComputedStyle(item, '::before').position};
  }));
  assert(phoneDots.every(dot => Math.abs(dot.x - phoneDots[0].x) < 1 && dot.position === 'absolute'), 'Stops stack in one column');
  assert(phoneDots.every((dot, index) => index === 0 || dot.y > phoneDots[index - 1].y));
  const [schedulePhone, topics] = await Promise.all([ncm.locator('.row-detail').boundingBox(), ncm.locator('td[data-label="Topics"]').boundingBox()]);
  assert(schedulePhone.y < topics.y, 'The schedule comes first in the open card');
  assert(!(await ncm.locator('.next-summary').isVisible()), 'An open card shows the step in its schedule only');
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  await page.setViewportSize({width: 1440, height: 1000});
  console.log('Row timeline passed: leading chevron, short summary, whole-row click, full-width panel, marks, horizontal and phone timelines, keyboard.');
}
