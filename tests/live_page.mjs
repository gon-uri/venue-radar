import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {openMap} from './ui.mjs';

// Checks the published page with today's data and clock (ADR-069). Nothing here
// names a conference, date or count, so a data update can only fail it by
// really breaking the page. browser_smoke.mjs covers behaviour in detail.
const url = process.argv[2] || pathToFileURL(path.resolve('docs/index.html')).href;
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {})});

async function check([width, height]) {
  const context = await browser.newContext({viewport: {width, height}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route(/giscus[.]app|goatcounter[.]com/, route => route.abort());
  await page.goto(url);
  const at = `at ${width}px`;
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  const rows = page.locator('[data-deadline-group]:visible');
  const count = await rows.count();
  assert(count > 0, `Open deadlines are listed ${at}`);
  // Venues listed for registered papers only are not counted as open; hidden text and a tooltip name them (ADR-080).
  const registered = await rows.locator('[data-papers-note]:visible').filter({hasText: /^Registered papers only$/}).count();
  const counter = [`${count - registered} open`, registered ? `, and ${registered} for registered papers only` : ''];
  assert.deepEqual(await page.locator('#result-count').evaluate(node => [node.firstChild.data, node.textContent, node.title]),
    [counter[0], counter.join(''), registered ? counter.join('') : ''], `The count matches the rows ${at}`);
  assert.deepEqual(await rows.evaluateAll(items => items.filter(row => !row.querySelector('[data-submission-status]').dataset.kind
    || ['[data-time-left]', '[data-time-left-sr]', '[data-next-when] .day', '[data-next-what]', '.where', '.when'].some(part => !row.querySelector(part)?.textContent.trim()))
    .map(row => row.dataset.edition)), [], `Every row has a status, time left, next step, place and dates ${at}`);
  assert(await fits(), `Deadlines fit ${at}`);
  // Next steps are in time order, a passed estimate at the end of its extra days (ADR-078).
  const times = await rows.evaluateAll(items => items.map(row => latestTime(stateByRow.get(row).milestone)));
  assert.deepEqual(times, [...times].sort((a, b) => a - b), `Rows are in deadline order ${at}`);
  // The first row opens; searching its name keeps it; clearing restores the list.
  const first = rows.first();
  const name = await first.locator('[data-label="Conference"] > a').innerText();
  await first.locator(width > 760 ? '.deadline-toggle' : '.mobile-info-toggle').click();
  assert(await first.locator('.row-detail').isVisible(), `A row opens ${at}`);
  assert(await fits(), `An open row fits ${at}`);
  await page.locator('#search').fill(name);
  assert(await rows.locator('[data-label="Conference"] > a').allInnerTexts().then(names => names.includes(name)), `Search finds ${name} ${at}`);
  await page.locator('#search').fill('');
  assert.equal(await rows.count(), count);
  await openMap(page);
  assert(await page.locator('[data-conference-row]:visible').count() > 0, `Conferences are listed ${at}`);
  assert(await page.locator('.city-marker').count() > 0, `The map has markers ${at}`);
  assert(await fits(), `Conferences fit ${at}`);
  assert.deepEqual(errors, [], `No script errors ${at}`);
  await context.close();
  return count;
}

try {
  const counts = await Promise.all([[1440, 900], [900, 1000], [390, 844]].map(check));
  console.log(`Live page passed: ${counts[0]} listed rows; order, search, open row, map and layout at 1440/900/390px.`);
} finally {
  await browser.close();
}
