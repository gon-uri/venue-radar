import assert from 'node:assert/strict';
import {reload} from './ui.mjs';

// Regressions for ADR-059 (identity v2, phase 3): horizon bars, "/" search,
// theme toggle, rail collapse, phone filter sheet and the Agenda layout.
export async function checkPhase3(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const freeze = () => page.evaluate(() => { Date.now = () => Date.parse('2026-11-14T12:00:00Z'); applyFilters(); });
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  await page.evaluate(() => { try { localStorage.clear(); } catch (error) {} });
  await page.goto(base);
  await freeze();

  // Horizon bars: every open row carries a 0..1 share and the bar is drawn.
  const horizons = await page.locator('[data-deadline-group]:visible .time-left-cell').evaluateAll(cells =>
    cells.map(cell => [cell.dataset.horizon, getComputedStyle(cell, '::after').content]));
  assert(horizons.length > 0 && horizons.every(([value, content]) => Number(value) >= 0 && Number(value) <= 1 && content === '""'));
  // Estimates are hatched, and the hatching still shows the share left (ADR-078).
  const hatched = await page.locator('[data-deadline-group]:visible .time-left-cell').evaluateAll(cells => cells.map(cell =>
    [cell.dataset.horizonEstimated === 'true', getComputedStyle(cell, '::after').backgroundImage]));
  assert(hatched.some(([estimated]) => estimated) && hatched.every(([estimated, image]) => estimated === image.includes('repeating-linear-gradient')));
  assert(hatched.every(([, image]) => image.startsWith('linear-gradient(90deg')));
  // The filter column ends above the foot of the window once the page has scrolled.
  await page.evaluate(() => scrollTo(0, 2000));
  const column = await page.locator('.app-body > .controls').boundingBox();
  assert(column.y >= 0 && column.y + column.height <= 900, `The filter column fits the window (${column.y} to ${column.y + column.height})`);
  await page.evaluate(() => scrollTo(0, 0));

  // "/" focuses search unless the reader is typing.
  await page.locator('body').click({position: {x: 5, y: 5}});
  await page.keyboard.press('/');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'search');
  await page.keyboard.type('icml');
  await page.keyboard.press('/');
  assert.equal(await page.locator('#search').inputValue(), 'icml/', 'Typing "/" inside search stays text');
  await page.locator('#search').fill('');
  await page.locator('#search').dispatchEvent('input');

  // Theme toggle (ADR-067): light by default whatever the OS says; light <-> dark, remembered.
  const toggle = page.locator('#theme-toggle');
  const body = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  await page.emulateMedia({colorScheme: 'dark'});
  assert.equal(await theme(), 'light');
  assert.equal(await body(), 'rgb(247, 251, 251)', 'A dark OS setting does not change the default');
  assert.equal(await toggle.getAttribute('aria-label'), 'Colour theme: light. Switch to dark');
  assert.equal(await page.locator('#theme-toggle .theme-icon').count(), 2, 'No system option');
  // Text and row backgrounds change together, never dark on dark (ADR-078).
  assert.deepEqual(await page.evaluate(() => {
    const row = document.querySelector('[data-deadline-group]:not([hidden])');
    const before = getComputedStyle(row).backgroundColor;
    document.querySelector('#theme-toggle').click();
    const after = getComputedStyle(row).backgroundColor;
    return [before, after === before, row.getAnimations().length];
  }), ['rgb(255, 255, 255)', false, 0]);
  await page.waitForFunction(() => !document.documentElement.classList.contains('is-switching-theme'));
  assert.equal(await theme(), 'dark');
  assert.equal(await body(), 'rgb(16, 28, 31)');
  assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'), '#101c1f');
  await reload(page);
  assert.equal(await theme(), 'dark', 'The choice survives a reload');
  assert.equal(await toggle.getAttribute('aria-label'), 'Colour theme: dark. Switch to light');
  await toggle.click();
  assert.equal(await theme(), 'light');
  assert.equal(await body(), 'rgb(247, 251, 251)');
  assert.equal(await page.evaluate(() => localStorage.getItem('venue-radar:theme')), null);
  await page.emulateMedia({colorScheme: 'light'});

  // Rail collapse (1200px+): strip, count, remembered.
  await page.goto(`${base}?families=neuroscience`);
  await freeze();
  const rail = page.locator('#rail-toggle');
  assert.equal(await rail.getAttribute('aria-expanded'), 'true');
  await rail.click();
  assert.equal(await rail.getAttribute('aria-expanded'), 'false');
  assert(await page.locator('#search').isHidden(), 'A collapsed rail hides its controls');
  assert.equal(await page.locator('#rail-count').innerText(), '1');
  const strip = await page.locator('.controls').boundingBox();
  assert(strip.width <= 60, 'The collapsed rail is a thin strip');
  await reload(page);
  assert.equal(await rail.getAttribute('aria-expanded'), 'false', 'Collapse is remembered');
  await rail.click();
  assert(await page.locator('#search').isVisible());
  await page.setViewportSize({width: 1100, height: 900});
  assert(await rail.isHidden(), 'No collapse button below the rail width');

  // Phone filter sheet: dialog, focus, live count, Escape and Close.
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(base);
  await freeze();
  const summary = page.locator('#filter-details > summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  const sheet = page.locator('#filter-details > .filter-content');
  await page.waitForFunction(() => document.querySelector('#filter-details > .filter-content').getAttribute('role') === 'dialog');  // toggle fires async
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('sheet-close')), true);
  const box = await sheet.boundingBox();
  assert(box.x <= 0 && box.width >= 389 && box.height >= 843, 'The sheet covers the screen');
  assert.match(await page.locator('.sheet-apply').innerText(), /^Show \d+ conferences?$/);
  const before = await page.locator('.sheet-apply').innerText();
  await page.locator('[data-family-toggle="neuroscience"]').check();
  await page.waitForFunction(text => document.querySelector('.sheet-apply').textContent !== text, before);
  await page.keyboard.press('Escape');
  assert(!(await page.locator('#filter-details').evaluate(element => element.open)));
  assert.equal(await page.evaluate(() => document.activeElement.parentElement.id), 'filter-details', 'Focus returns to More filters');
  await summary.click();
  await page.locator('.sheet-apply').click();
  assert(!(await page.locator('#filter-details').evaluate(element => element.open)));
  await page.waitForFunction(() => !document.body.classList.contains('sheet-open'));  // the toggle event fires async

  // Agenda: switch, link, headings in time order, remembered, no overflow.
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    await page.setViewportSize({width, height});
    await page.goto(base);
    await freeze();
    await page.locator('.view-switch [data-view="agenda"]').click();
    await page.waitForFunction(() => location.search.includes('view=agenda'));
    const headings = await page.locator('.agenda-group th').allTextContents();
    assert.deepEqual(headings, ['This week', 'Next 30 days', 'Later'], `Agenda headings at ${width}px`);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `Agenda overflow at ${width}px`);
    if (width > 760) {
      const first = page.locator('[data-deadline-group]:visible').first();
      assert.match(await first.evaluate(row => getComputedStyle(row, '::before').content), /^"\d{1,2}\\a ?[A-Z][a-z]{2}"$/i);
    }
    await reload(page);
    assert.equal(await page.locator('.agenda-group').count(), 3, 'The agenda view survives a reload');
    // Closed venues join by their next milestone; the headings stay in order (ADR-078).
    await page.evaluate(() => setOpenOnly(false));
    assert.deepEqual(await page.locator('.agenda-group th').allTextContents(), ['This week', 'Next 30 days', 'Later']);
    assert(await page.locator('[data-deadline-group]:visible [data-time-left]').evaluateAll(cells => cells.some(cell => cell.textContent === 'Closed')));
    await page.evaluate(() => setOpenOnly(true));
    await page.locator('.view-switch [data-view="table"]').click();
    assert.equal(await page.locator('.agenda-group').count(), 0);
  }
  await page.evaluate(() => { try { localStorage.clear(); } catch (error) {} });
  await page.setViewportSize({width: 1440, height: 1000});
  console.log('Phase 3 passed: horizon bars, "/" search, theme toggle, rail collapse, phone sheet and agenda (1440/390px).');
}
