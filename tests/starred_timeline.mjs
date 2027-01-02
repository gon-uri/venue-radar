import assert from 'node:assert/strict';
import {reload} from './ui.mjs';

// Regressions for ADR-074: the starred venues on one timeline above the list.
export async function checkStarredTimeline(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const freeze = () => page.evaluate(() => { Date.now = () => Date.parse('2026-12-24T12:00:00Z'); applyFilters(); });
  const box = page.locator('#starred-timeline');
  const names = () => page.$$eval('.tl-name', links => links.map(link => link.textContent));
  const open = async (stars, width = 1440, height = 900) => {
    await page.setViewportSize({width, height});
    await page.goto(base);
    await page.evaluate(list => { localStorage.removeItem('venue-radar:timeline'); localStorage.setItem('venue-radar:starred', JSON.stringify(list)); }, stars);
    await reload(page);
    await freeze();
  };
  const star = slug => page.locator(`[data-deadline-group]:not([hidden]) [data-star="${slug}"]`).first();

  // It appears with the second star, and the clicked row does not move.
  await open([]);
  assert(await box.isHidden(), 'No stars, no timeline');
  await star('kdd').click();
  assert(await box.isHidden(), 'One venue has nothing to compare with');
  await star('icml').scrollIntoViewIfNeeded();
  await star('icml').hover();
  for (const shown of [true, false, true]) {
    const before = (await star('icml').boundingBox()).y;
    await star('icml').click();
    await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
    assert.equal(await box.isVisible(), shown);
    assert(Math.abs((await star('icml').boundingBox()).y - before) <= 2, `The row stays put (${shown})`);
  }

  // Marks follow the dates in the rows, in time order and on one shared scale.
  const facts = await page.evaluate(() => [...document.querySelectorAll('.tl-row')].map(row => ({
    id: row.querySelector('.tl-name').hash.slice(1), text: row.querySelector('.visually-hidden').textContent,
    marks: [...row.querySelectorAll('.tl-mark')].map(mark => {
      const data = JSON.parse(document.getElementById(`deadline-${row.querySelector('.tl-name').hash.slice(1)}`).dataset.deadlines);
      const types = {submission: 'full_paper', first: 'abstract', decision: 'notification'};
      return {kind: mark.dataset.kind, x: parseFloat(mark.style.left), time: Date.parse(data.find(item => item.type === types[mark.dataset.kind])?.at)};
    }),
  })));
  assert.deepEqual(facts.map(row => row.id).sort(), ['icml-2027', 'kdd-2027']);
  const dated = facts.flatMap(row => row.marks).filter(mark => mark.time).sort((a, b) => a.time - b.time);
  assert(dated.length >= 3);
  const scale = (dated.at(-1).x - dated[0].x) / (dated.at(-1).time - dated[0].time);
  dated.forEach(mark => assert(Math.abs(dated[0].x + (mark.time - dated[0].time) * scale - mark.x) < 1, 'One scale for every row'));
  for (const row of facts) assert.match(row.text, /^(First required step|Submission) .*Conference starts \w{3} \d+, 2027/, 'Screen readers get the dates as text');

  // Pointing at a mark names it and draws its date through every row.
  const decision = page.locator('.tl-row .tl-mark[data-kind="decision"]').first();
  await decision.hover();
  assert.match(await page.locator('#tip-bubble').innerText(), /^Decision \w{3} \d+, \d{4}/);
  const guide = await page.locator('.tl-guide').boundingBox();
  const dot = await decision.boundingBox();
  const tip = await page.locator('#tip-bubble').boundingBox();
  assert(tip.y + tip.height <= dot.y, 'The tip leaves the lines below free');
  assert(Math.abs(guide.x + guide.width / 2 - dot.x - dot.width / 2) <= 1.5, 'The guide passes through the mark');

  // It ignores filters, opens the row on click, and stays off the other tab.
  const both = await names();
  await page.locator('#search').fill('robotics');
  assert.deepEqual(await names(), both, 'Filters do not change it');
  await page.locator('.tl-name[href="#icml-2027"]').click();
  await page.waitForFunction(() => document.querySelector('#deadline-icml-2027').dataset.expanded === 'true');
  assert(await page.locator('#deadline-icml-2027').isVisible());
  await page.locator('#tab-conferences').click();
  assert(await box.isHidden());
  await page.setViewportSize({width: 1300, height: 900});
  await page.locator('#tab-deadlines').click();
  await page.waitForFunction(() => document.querySelector('.tl-axis .tl-track').clientWidth + 1 > Math.max(...[...document.querySelectorAll('.tl-row .tl-mark')].map(mark => parseFloat(mark.style.left))));

  // Folding is remembered.
  await box.locator('summary').click();
  await reload(page);
  await freeze();
  assert(await box.isVisible() && !(await box.evaluate(node => node.open)), 'A folded timeline stays folded');
  await box.locator('summary').click();
  await page.waitForSelector('.tl-row');

  // A sent paper keeps its line until the decision; estimates carry "~" and a ring.
  // The marks are those of the rows (ADR-080): a diamond is a decision, an outline our estimate.
  const shape = mark => mark.evaluate(node => {
    const style = getComputedStyle(node);
    return `${parseFloat(style.borderTopWidth) ? 'outlined' : 'filled'} ${style.transform !== 'none' ? 'diamond' : style.borderRadius === '50%' ? 'circle' : 'square'}`;
  });
  await open(['icassp', 'neurips']);
  const waiting = page.locator('.tl-row').filter({hasText: 'ICASSP 2027'});
  assert.match(await waiting.locator('.visually-hidden').textContent(), /^Submission closed .*\. Decision Jan \d+, 2027/);
  assert.equal(await waiting.locator('.tl-bar').evaluate(bar => bar.style.left), '0px');
  assert.equal(await waiting.locator('.tl-mark[data-kind="submission"]').count(), 0);
  assert.equal(await shape(waiting.locator('.tl-mark[data-kind="decision"]')), 'filled diamond');
  const estimated = page.locator('.tl-row').filter({hasText: 'NeurIPS'}).locator('.tl-mark[data-kind="submission"]');
  assert.match(await estimated.getAttribute('data-tip'), /\(estimated\)$/);
  assert.equal(await shape(estimated), 'outlined circle');
  assert.match(await page.locator('.tl-row').filter({hasText: 'NeurIPS'}).locator('.tl-label').first().innerText(), /^~/);
  assert.match(await page.locator('.tl-legend').innerText(), /~ Estimated/);

  // A closed first step is named on the deadline that depends on it.
  await page.evaluate(() => { Date.now = () => Date.parse('2027-01-20T12:00:00Z'); starred.add('icml'); applyFilters(); });
  assert.match(await page.locator('.tl-row').filter({hasText: 'ICML 2027'}).locator('.tl-mark[data-kind="submission"]').getAttribute('data-tip'),
    /^First required step closed Jan \d+, 2027\. Submission due Jan \d+, 2027$/);

  // Many stars: six rows, then all; labels never touch or leave the track.
  const many = ['aaai', 'icml', 'kdd', 'uai', 'ecml-pkdd', 'miccai', 'icassp', 'cvpr', 'neurips', 'pakdd'];
  for (const [width, height] of [[1440, 900], [1000, 800], [390, 844], [320, 700]]) {
    await open(many, width, height);
    if (width <= 760) {
      assert(!(await box.evaluate(node => node.open)), 'Folded at first on phones');
      await box.locator('summary').click();
      await page.waitForSelector('.tl-row');
    }
    assert.equal(await page.locator('.tl-row').count(), 6);
    await page.locator('.tl-foot button').click();
    assert((await page.locator('.tl-row').count()) >= many.length);
    assert.equal(await page.locator('.tl-foot button').innerText(), 'Show fewer');
    const problems = await page.evaluate(() => [...document.querySelectorAll('.starred-timeline .tl-track')].flatMap(track => {
      const area = track.getBoundingClientRect();
      const labels = [...track.querySelectorAll('.tl-label, .tl-tick, .tl-today')].filter(node => node.textContent).map(node => [node.textContent, node.getBoundingClientRect()]);
      return labels.flatMap(([text, a], i) => [
        ...(a.left < area.left - 1 || a.right > area.right + 1 ? [`${text} leaves the track`] : []),
        ...labels.slice(i + 1).filter(([, b]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5).map(([other]) => `${text} touches ${other}`)]);
    }));
    assert.deepEqual(problems, [], `Labels at ${width}px`);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `No overflow at ${width}px`);
  }
  await page.evaluate(() => { localStorage.removeItem('venue-radar:starred'); localStorage.removeItem('venue-radar:timeline'); });
  await page.setViewportSize({width: 1440, height: 1000});
  console.log('Starred timeline passed: appears from two stars without moving the row, one scale, guide, filters, folding, sent papers, estimates, four widths.');
}
