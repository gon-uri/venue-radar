import assert from 'node:assert/strict';
import {readdirSync, existsSync} from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {checkVisits} from './visits.mjs';

// Checks every series page (ADR-070) with today's data and clock: no script
// errors, no sideways scrolling on narrow phones or desktop, one next step at
// most, and a complete page without JavaScript. Names no date or count.
// Usage: node series_pages.mjs <built site directory>
const root = path.resolve(process.argv[2]);
const slugs = readdirSync(path.join(root, 'series')).filter(name => existsSync(path.join(root, 'series', name, 'index.html')));
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {})});
const problems = [];
const queue = [...slugs];

async function worker() {
  const page = await browser.newPage();
  let current = '';
  page.on('pageerror', error => problems.push(`${current}: ${error.message}`));
  for (current = queue.shift(); current; current = queue.shift()) {
    await page.goto(pathToFileURL(path.join(root, 'series', current, 'index.html')).href);
    for (const width of [320, 1100]) {
      await page.setViewportSize({width, height: 800});
      const extra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (extra > 0) problems.push(`${current}: ${extra}px too wide at ${width}px`);
    }
    const state = await page.evaluate(() => {
      const featured = document.querySelector('.is-featured');
      // An estimated step counts as passed two weeks after its date (ADR-078), a meeting when it ends.
      const until = row => Date.parse(row.dataset.until) + ('estimated' in row.dataset && row.dataset.instant === row.dataset.until ? 14 * 864e5 : 0);
      const passed = [...document.querySelectorAll('.schedule tr[data-until]')]
        .filter(row => until(row) < Date.now() - 60000);
      return {next: document.querySelectorAll('.is-next').length,
        expected: featured && [...featured.querySelectorAll('tr[data-until]')].some(row => until(row) > Date.now() + 60000) ? 1 : 0,
        line: featured?.querySelector('.next')?.textContent || '',
        unmarked: passed.filter(row => row.querySelector('.state').textContent !== 'Passed').length};
    });
    if (state.next !== state.expected) problems.push(`${current}: ${state.next} next steps, expected ${state.expected}`);
    if (state.expected && !/: (now|any day now|~?[<\d].* left)$/.test(state.line)) problems.push(`${current}: next line reads "${state.line}"`);
    if (state.unmarked) problems.push(`${current}: ${state.unmarked} passed steps not marked`);
  }
  await page.close();
}

try {
  assert(slugs.length > 0, 'There are series pages');
  await Promise.all(Array.from({length: 4}, worker));
  const plain = await browser.newContext({javaScriptEnabled: false});
  const page = await plain.newPage();
  await page.goto(pathToFileURL(path.join(root, 'series', slugs[0], 'index.html')).href);
  assert(await page.locator('.schedule tbody tr').count() > 0 && await page.locator('.schedule tbody tr').first().isVisible());
  assert.deepEqual(problems, []);
  const changes = await browser.newPage();
  await changes.goto(pathToFileURL(path.join(root, 'changes', 'index.html')).href);
  assert(await changes.locator('.change').count() > 0, 'The changes page lists changes');
  for (const width of [320, 1100]) {
    await changes.setViewportSize({width, height: 800});
    assert(await changes.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `The changes page fits at ${width}px`);
  }
  await checkVisits(browser, root);
  console.log(`Series pages passed: ${slugs.length} pages at 320/1100px; next step, passed marks, no script errors, no-JS.`);
} finally {
  await browser.close();
}
