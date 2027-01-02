// Helpers shared by the browser suites.

// Rows without a submission option are hidden until "Show N closed" (ADR-073).
export const showClosed = (page, on) => page.evaluate((value) => { openOnly = !value; applyFilters(); }, on);
export const onlyOpen = (page) => page.evaluate(() => openOnly);

// Clear every filter, then list closed editions too: most suites check both.
export async function clearFilters(page) {
  // The button is disabled while there is nothing to clear (ADR-076).
  if (await page.locator('#clear-filters').isEnabled()) await page.locator('#clear-filters').click();
  await showClosed(page, true);
}

// The map code loads when the tab is first opened (ADR-079).
export async function openMap(page) {
  await page.locator('#tab-conferences').click();
  await page.waitForFunction(() => mapCode === 'ready');
}

// Resolve a theme token to the computed colour, so checks follow the tokens (ADR-057).
export async function tokenColor(page, name) {
  return page.evaluate(token => {
    const probe = document.createElement('i');
    probe.style.color = `var(${token})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  }, name);
}
