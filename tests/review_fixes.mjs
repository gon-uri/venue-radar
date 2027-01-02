import assert from 'node:assert/strict';
import {openMap} from './ui.mjs';

// Regressions for ADR-066 (design review fixes, 2026-11-25).
export async function checkReviewFixes(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const ida = page.locator('#deadlines-body [data-deadline-group][data-edition="ida-2027"]');

  // 1. The sticky rail ends with the tables; it never covers the community section.
  await page.setViewportSize({width: 1280, height: 900});
  await page.goto(base);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const rail = await page.locator('.controls').boundingBox();
  const community = await page.locator('#community').boundingBox();
  assert(rail.y + rail.height <= community.y + 1, 'The rail stops above the community section');

  // 2. Expanded rows read from the top.
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  await ida.locator('.deadline-toggle').click();
  const rowTop = (await ida.boundingBox()).y;
  assert((await ida.locator('td[data-label="Conference"] a').boundingBox()).y - rowTop < 24, 'The name sits at the top of an expanded row');
  assert.equal(await page.locator('.deadline-clock').first().evaluate(node => getComputedStyle(node, '::before').content), 'none');

  // 4. The rank pair stays on one line at 1200px.
  await page.setViewportSize({width: 1200, height: 900});
  const pair = await ida.locator('.rank-pair').boundingBox();
  assert(pair.height < 30, 'ICORE / CCF stays on one line');

  // 3. Small tablets: two topics, one per line (ADR-080), plus "+N", and the rate word is not split.
  await page.setViewportSize({width: 768, height: 1024});
  assert.equal(await ida.locator('.topic-tags').evaluate(node => getComputedStyle(node, '::after').content), '"+2"');
  const topics = await ida.locator('.tag').evaluateAll(tags => tags.map(tag => tag.getBoundingClientRect()).filter(box => box.width > 1).map(box => box.y));
  assert(topics.length === 2 && topics[1] > topics[0] + 10, 'Two topics below each other');
  const rate = ida.locator('td[data-label="Accept. rate"] strong');
  assert.equal(await rate.evaluate(node => { const r = document.createRange(); r.selectNodeContents(node); return r.getClientRects().length; }), 1, 'The rate word stays whole');

  // 8. Topic families: one chevron, no left marker.
  await page.setViewportSize({width: 1440, height: 900});
  assert(await page.locator('.topic-family > summary').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).display === 'flex')));

  // Community: four buttons, one primary; comments follow the page theme.
  assert.equal(await page.locator('.community-links .community-button').count(), 4);
  assert.equal(await page.locator('.community-links .community-button.is-primary').count(), 1);
  assert.equal(await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; return giscusTheme(); }), 'transparent_dark');
  assert.equal(await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; return giscusTheme(); }), 'light');
  await page.evaluate(() => { document.documentElement.dataset.theme = 'light'; });

  // 5. Phones: an open card shows the schedule once, without the inner toggle.
  await page.setViewportSize({width: 390, height: 844});
  await page.goto(base);
  await ida.locator('.mobile-info-toggle').click();
  assert.equal(await ida.locator('.deadline-toggle:visible').count(), 0);
  assert(!(await ida.locator('.next-summary').isVisible()));
  const chip = await ida.locator('td[data-label="Size"] .meta-pill').boundingBox();
  assert(chip.width < 60, 'The size chip keeps its own width');
  assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  console.log('Review fixes passed: rail/footer, top-aligned rows, ranks, tablet topics, topic chevrons, community buttons, giscus theme, phone cards.');

  // ADR-076: small finishes.
  // Clear filters is disabled until there is something to clear.
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  const clear = page.locator('#clear-filters');
  assert(await clear.isDisabled(), 'Nothing to clear on the default list');
  for (const act of [
    () => page.locator('#search').fill('vision'),
    () => page.locator('[data-within="90"]').click(),
    () => page.locator('[data-family-toggle="neuroscience"]').check(),
    () => page.locator('#show-hidden').click(),
    () => page.locator('#topic-match').selectOption('all'),
  ]) {
    await act();
    assert(await clear.isEnabled(), 'Any change can be cleared');
    await clear.click();
    assert(await clear.isDisabled(), 'Clearing returns to the default list');
  }
  // The empty view still clears.
  await page.locator('#search').fill('zzzz');
  await page.locator('#deadlines-empty button', {hasText: 'Clear filters'}).click();
  assert.equal(await page.locator('#search').inputValue(), '');

  // The count ends at the right edge, with or without "Show N closed".
  const rightGap = async (id) => {
    const bar = await page.locator('.tab-toolbar').boundingBox();
    const box = await page.locator(id).boundingBox();
    return Math.abs(bar.x + bar.width - box.x - box.width);
  };
  assert(await rightGap('#show-hidden') < 2);
  await page.locator('#search').fill('zzzz');
  assert(await rightGap('#result-count') < 2, 'No gap where the hidden button was');
  await clear.click();

  // One line holds both counts on Conferences & Map; Upcoming Deadlines has one.
  assert(await page.locator('#map-count').isHidden());
  await openMap(page);
  assert.match(await page.locator('#map-count').innerText(), /^\d+ confirmed on the map$/);
  assert(Math.abs((await page.locator('#map-count').boundingBox()).y - (await page.locator('#result-count').boundingBox()).y) < 2);
  await page.locator('#tab-deadlines').click();

  // Subscribe menu: nothing preselected, buttons appear with a choice.
  await page.locator('#calendar-menu > summary').click();
  for (const id of ['feed-family', 'feed-topic', 'feed-series']) {
    const select = page.locator(`#${id}`);
    const actions = select.locator('xpath=..').locator('[data-feed-actions]');
    assert.equal(await select.inputValue(), '');
    assert(await actions.isHidden(), `${id}: no buttons before a choice`);
    await select.selectOption({index: 2});
    assert(await actions.isVisible());
    assert.equal(await actions.locator('[data-feed-download]').getAttribute('href'), await select.inputValue());
    await select.selectOption('');
    assert(await actions.isHidden());
  }
  await page.keyboard.press('Escape');

  // Phone sheet: Clear filters beside "Show N conferences"; the sheet stays open.
  for (const width of [390, 320]) {
    await page.setViewportSize({width, height: 844});
    await page.goto(base);
    await page.locator('#filter-details > summary').click();
    const sheetClear = page.locator('[data-sheet-clear]');
    assert(await sheetClear.isDisabled());
    await page.locator('[data-filter-group="size"][value="l"]').check();
    const a = await sheetClear.boundingBox(), b = await page.locator('.sheet-apply').boundingBox();
    assert(a.x + a.width <= b.x && Math.abs(a.y - b.y) < 2 && a.height >= 44 && b.height < 52, `One line of actions at ${width}px`);
    await sheetClear.click();
    assert(!(await page.locator('[data-filter-group="size"][value="l"]').isChecked()));
    assert(await page.locator('#filter-details').evaluate(node => node.open), 'The sheet stays open');
    assert(await page.locator('.sheet-apply').evaluate(node => document.activeElement === node), 'Focus stays in the sheet');
    await page.keyboard.press('Tab');
    assert(await page.locator('.sheet-close').evaluate(node => document.activeElement === node), 'Tab wraps inside the sheet');
  }
}
