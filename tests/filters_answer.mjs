import assert from 'node:assert/strict';
import {clearFilters, showClosed} from './ui.mjs';

// Regressions for ADR-081: every option says how many venues it lists, a listed row
// shows why it is there, a whole field offers the venues with one of its topics, and
// Back returns to the view before each choice.
export async function checkFiltersAnswer(page, url) {
  const base = url.split('#')[0].split('?')[0];
  const note = page.locator('#field-note');
  const field = (id) => page.locator(`[data-family-toggle="${id}"]`);
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);

  // ---- The file already holds the list in the order the page shows (the fixture is
  // built for the day of this suite's clock), with the step that is next.
  const bare = await page.context().browser().newPage({javaScriptEnabled: false});
  await bare.goto(base);
  const written = await bare.locator('#deadlines-body > tr').evaluateAll(rows => rows.map(row =>
    [row.dataset.edition, row.classList.contains('starts-closed'), row.querySelector('[data-next-what]').textContent]));
  await bare.close();
  const listed = await page.locator('#deadlines-body > tr').evaluateAll(rows => rows.filter(row => !row.hidden && stateByRow.get(row).kind !== 'registered')
    .map(row => [row.dataset.edition, false, row.querySelector('[data-next-what]').textContent]));
  assert.deepEqual(written.filter(([, closed]) => !closed), listed, 'Nothing moves when the script starts');
  assert(written.slice(listed.length).every(([, closed]) => closed), 'What is closed comes last');

  // ---- Every number is what the list holds after one click on the option.
  const wrongNumbers = (own = '') => page.evaluate((own) => {
    const count = () => Number(document.querySelector('#result-count').textContent.match(/\d+/)[0]);
    // Browsers ignore more than 200 address changes in ten seconds.
    history.pushState = history.replaceState = () => {};
    const wrong = [...document.querySelectorAll('[data-family-toggle], [data-filter-group]')].filter(input => input.matches(own || '*') && !input.checked && !input.indeterminate).flatMap(input => {
      const label = input.closest('label');
      const promised = Number(label.querySelector('.facet-n').firstChild.data);
      const dimmed = label.classList.contains('is-zero');
      input.click();
      const real = count();
      input.click();
      return real === promised && dimmed === !promised ? [] : [[label.textContent, promised, real]];
    });
    delete history.pushState;
    delete history.replaceState;
    return wrong;
  }, own);
  assert.deepEqual(await wrongNumbers(), [], 'Alone, each option lists what its number says');
  const number = (selector) => page.locator(selector).locator('xpath=ancestor::label').locator('.facet-n').evaluate(node => Number(node.firstChild.data));
  // What the counter says: venues for registered papers only are listed, not counted (ADR-080).
  const rows = () => page.locator('#result-count').evaluate(node => Number(node.textContent.match(/\d+/)[0]));
  // They follow the other filters: a search, a range, and another group.
  const before = await number('[data-family-toggle="ml-ai"]');
  await page.evaluate(() => { search.value = 'learning'; setWithin(180); applyFilters(); document.querySelector('[data-filter-group="icore"][value="A*"]').click(); });
  const after = await number('[data-family-toggle="ml-ai"]');
  assert(after > 0 && after < before, `${after} of ${before}`);
  // Options of one group add up: the chosen A* does not change what A, B and C say.
  assert.deepEqual(await wrongNumbers('[data-family-toggle], [data-filter-group="size"], [data-filter-group="acceptance"]'), []);
  const ranks = await number('[data-filter-group="icore"][value="A"]');
  const starred = await rows();
  await page.evaluate(() => document.querySelector('[data-filter-group="icore"][value="A"]').click());
  assert.equal(await rows(), starred + ranks, 'A second rank adds its own venues');
  await clearFilters(page);
  await showClosed(page, false);
  // "All selected families" narrows, so a second field counts on top of the first.
  await page.evaluate(() => { document.querySelector('#topic-match').value = 'all'; document.querySelector('[data-family-toggle="ml-ai"]').click(); });
  assert.deepEqual(await wrongNumbers('[data-family-toggle]'), []);
  await clearFilters(page);
  await showClosed(page, false);
  // The other tab counts its own list.
  await page.locator('#tab-conferences').click();
  assert.deepEqual(await wrongNumbers('[data-family-toggle], [data-filter-group="size"]'), []);
  await page.locator('#tab-deadlines').click();
  assert.equal(await number('[data-family-toggle="ml-ai"]'), before);
  // Listeners hear a number with its unit, and the chips of the bar say the same.
  assert.match(await field('ml-ai').locator('xpath=ancestor::label').textContent(), /^ML & Data Science\d+ venues$/);
  assert.equal(await page.locator('[data-chip-family="ml-ai"] .chip-n').textContent(), `${before} venues`);

  // ---- A whole field lists the venues centred on it and offers the others.
  await field('responsible-ai').check();
  const centred = await rows();
  const text = await note.innerText();
  const [, first, more] = text.match(/^(\d+) venues centred on Responsible & Trustworthy AI\. (\d+) more take papers in one of its topics\. Show them too$/);
  assert.equal(Number(first), centred);
  await note.locator('button').click();
  assert.equal(await rows(), centred + Number(more));
  assert.match(page.url(), /[?&]families=responsible-ai&wide=1$/);
  assert.equal(await note.innerText(), `All ${centred + Number(more)} venues that take papers in a topic of Responsible & Trustworthy AI. Only the ${centred} centred on it`);
  assert(await note.locator('button').evaluate(button => document.activeElement === button), 'The focus stays on the line');
  assert.equal(await number('[data-family-toggle="responsible-ai"]'), centred + Number(more), 'The number beside the field follows');
  await page.reload();
  assert.equal(await rows(), centred + Number(more), 'A shared link keeps the wider set');
  await field('responsible-ai').uncheck();
  assert(await note.isHidden());
  assert.doesNotMatch(page.url(), /wide/, 'It ends with the field');
  await field('ml-ai').check();
  assert.match(await note.innerText(), /^\d+ venues centred on ML & Data Science\./, 'A new field starts with its own venues');
  await field('neuroscience').check();
  assert.match(await note.innerText(), /^\d+ venues centred on the chosen fields\. \d+ more take papers in one of their topics\./);
  // In small lists the words fit one venue and none, each button does what it says, and
  // the number on it is never an old one. A topic of another field lists venues of its own.
  const lines = await page.evaluate(() => {
    history.pushState = history.replaceState = () => {};
    const count = () => Number(resultCount.textContent.match(/\d+/)[0]);
    const expected = (n, one, many) => (n === 1 ? one : many.replace('#', n));
    const wrong = [], forms = new Set();
    const look = (state) => {
      if (fieldNote.hidden) return;
      const wide = wideField, before = count(), [text, action] = [fieldNote.firstChild.data.trim(), fieldNote.lastChild.textContent];
      const [centred, all] = fieldCounts(filterContext());
      const name = text.match(/(?:centred on|in a topic of) (.+?)\. ?/)[1], further = all - centred;
      const says = wide ? `${expected(all, '1 venue that takes', 'All # venues that take')} papers in a topic of ${name}.`
        : `${centred ? expected(centred, '1 venue', '# venues') : 'No venue'} centred on ${name}. ${further} ${centred ? 'more ' : ''}${further === 1 ? 'takes' : 'take'} papers in one of ${name === 'the chosen fields' ? 'their' : 'its'} topics.`;
      const does = !wide ? `Show ${further === 1 ? 'it' : 'them'}${centred ? ' too' : ''}` : centred ? `Only the ${centred} centred on ${name === 'the chosen fields' ? 'them' : 'it'}` : `Hide ${all === 1 ? 'it' : 'them'} again`;
      if (text !== says || action !== does) wrong.push([state, text, action, says, does]);
      forms.add(action.replace(/\d+/, 'N'));
      fieldNote.lastChild.focus();
      fieldNote.lastChild.click();
      if (wide ? count() >= before : count() <= before) wrong.push([state, action, before, count()]);
      if (document.activeElement === document.body) wrong.push([state, action, 'lost the focus']);
      setWideField(wide);
    };
    const press = (selector) => document.querySelector(selector).click();
    for (const family of fieldNames.keys()) for (const other of ['', '[value="biomedical-imaging"]', '[value="time-series"]', '[data-filter-group="size"][value="xxl"]', '[data-filter-group="icore"][value="A*"]', '[data-filter-group="acceptance"][value="high"]']) for (const wide of [false, true]) {
      resetFilters();
      press(`[data-family-toggle="${family}"]`);
      const input = other && document.querySelector(other);
      if (input && !input.checked) input.click();
      if (wide) setWideField(true);
      look(`${family} ${other} ${wide}`);
    }
    resetFilters();
    for (const family of [...fieldNames.keys()].slice(0, 4)) { press(`[data-family-toggle="${family}"]`); setWideField(true); look(`and ${family}`); }
    resetFilters();
    // From one option to another at once: the sentence stays the same, the number on the button does not.
    let changed = 0;
    for (const family of fieldNames.keys()) {
      press(`[data-family-toggle="${family}"]`);
      setWideField(true);
      const only = (input) => { filters.forEach(item => { if (item.dataset.filterGroup !== 'topics') item.checked = item === input; }); applyFilters(); return fieldCounts(filterContext()); };
      const options = filters.filter(item => item.dataset.filterGroup !== 'topics').map(input => [input, ...only(input)]).filter(([, centred, all]) => centred && all > centred);
      options.forEach(([one, centred, all]) => {
        const other = options.find(([, c, a]) => a === all && c !== centred);
        if (!other) return;
        only(one);
        only(other[0]);
        changed += 1;
        if (!fieldNote.lastChild.textContent.startsWith(`Only the ${other[1]} `)) wrong.push([family, one.value, other[0].value, fieldNote.textContent]);
      });
      resetFilters();
    }
    if (!changed) wrong.push('no pair of options to compare');
    delete history.pushState;
    delete history.replaceState;
    return [wrong, [...forms]];
  });
  assert.deepEqual(lines[0], []);
  assert(lines[1].includes('Only the N centred on them') && lines[1].some(form => /^Hide/.test(form)) && lines[1].includes('Show it too'), lines[1].join());
  // A field with a topic of another one: the line speaks of the field alone.
  await field('responsible-ai').check();
  await page.evaluate(() => document.querySelector('[data-topic-family][value="biomedical-imaging"]').click());
  assert((await note.innerText()).startsWith(`${centred} venue`), await note.innerText());
  await clearFilters(page);
  await showClosed(page, false);
  // A number of one is one venue, and what finds nothing is muted in the bar as well.
  await page.locator('#search').fill('interspeech');
  const few = await page.evaluate(() => [...document.querySelectorAll('.facet-n, .chip-n')].map(node => [Number(node.firstChild.data), node.textContent.replace(/^\d+/, ''),
    node.closest('.check-option, .chip').classList.contains('is-zero')]));
  assert(few.some(([count]) => count === 1) && few.every(([count, unit, muted]) => unit === (count === 1 ? ' venue' : ' venues') && muted === !count), JSON.stringify(few.slice(0, 5)));
  const pale = await page.evaluate(() => ['.chip.is-zero', '.chip:not(.is-zero)'].map(selector => getComputedStyle(document.querySelector(selector)).color));
  assert.notEqual(pale[0], pale[1]);
  await clearFilters(page);
  await showClosed(page, false);

  // ---- A row shows why it is listed: the chosen topic first, or what the search found.
  const inSight = (row) => `${row.querySelector('td a').textContent} ${row.querySelector('.where').textContent} ${row.querySelector('[data-next-what]').textContent} ${[...row.querySelectorAll('.topic-tags .tag')].slice(0, 2).map(tag => tag.textContent).join(' ')}`;
  const unexplained = (words) => page.evaluate(([source, words]) => {
    const inSight = eval(source);
    return [...document.querySelectorAll('#deadlines-body > tr')].filter(row => !row.hidden).filter(row => !new RegExp(words, 'i').test(inSight(row))).map(row => `${row.dataset.edition}: ${inSight(row)}`);
  }, [`(${inSight})`, words]);
  await page.evaluate(() => document.querySelector('[data-topic-family][value="explainability-interpretability"]').click());
  assert(await rows() > 5);
  assert.deepEqual(await unexplained('Explainability'), []);
  const styles = await page.locator('#deadlines-body > tr:visible .topic-tags').first().evaluate(box => [...box.children].map(tag => [tag.classList.contains('is-match'), getComputedStyle(tag).fontWeight]));
  assert.deepEqual(styles[0], [true, '600'], 'The chosen topic stands first and stands out');
  assert(styles.slice(1).every(([match, weight]) => !match && Number(weight) < 600));
  await clearFilters(page);
  await showClosed(page, false);
  for (const [query, words] of [['imaging', 'imaging'], ['europe', 'europe'], ['time series', 'time series'], ['interpretability', 'interpretab'], ['computer vision', 'vision']]) {
    await page.locator('#search').fill(query);
    assert(await rows() > 5, query);
    assert.deepEqual(await unexplained(words), [], query);
  }
  // A topic and a word, and two topics under "All selected families": each has its reason.
  await page.locator('#search').fill('europe');
  await page.evaluate(() => document.querySelector('[data-topic-family][value="explainability-interpretability"]').click());
  assert(await rows() > 1);
  assert.deepEqual(await unexplained('Explainability.*europe|europe.*Explainability'), []);
  await page.evaluate(() => { search.value = ''; document.querySelector('#topic-match').value = 'all'; document.querySelector('[data-topic-family][value="machine-learning"]').click(); });
  assert(await rows() > 5);
  assert.deepEqual(await unexplained('Explainability.*Machine learning|Machine learning.*Explainability'), []);
  await clearFilters(page);
  await showClosed(page, false);
  // "in Asia" is where a venue meets, never a part of its name; a quoted word is the venue's own.
  const untrue = () => page.evaluate(() => [...document.querySelectorAll('tr[data-filter-row]:not([hidden]) .tag.is-word')].filter(tag => tag.offsetParent).flatMap(tag => {
    const row = tag.closest('tr');
    const region = tag.textContent.match(/^in\u00a0(.+)$/)?.[1];
    const quoted = [...tag.textContent.matchAll(/“(.+?)”/g)].map(([, word]) => word);
    const field = [...fieldNames.values()].includes(tag.textContent);
    const right = region ? region === row.dataset.region && region.toLowerCase() === search.value : field ? [...rowCache.get(row).families].some(family => fieldNames.get(family) === tag.textContent)
      : quoted.length && quoted.every(word => rowCache.get(row).haystack.includes(` ${word} `));
    return right ? [] : [`${row.dataset.edition}: ${tag.textContent}`];
  }));
  for (const query of ['asia', 'europe', 'robots', 'vision', 'time series', 'large language models', 'causal inference']) {
    await page.locator('#search').fill(query);
    assert.deepEqual(await untrue(), [], query);
  }
  await page.locator('#tab-conferences').click();
  for (const query of ['asia', 'causal']) {
    await page.locator('#search').fill(query);
    assert(await page.locator('#panel-conferences tr:visible .tag.is-reason').count() > 0, `Conferences & Map explains its rows too: ${query}`);
    assert.deepEqual(await untrue(), [], query);
  }
  await page.locator('#tab-deadlines').click();
  // The word is never behind the "…" of a long name, also in a narrow column.
  await page.setViewportSize({width: 1280, height: 900});
  for (const query of ['networks', 'sensing', 'retrieval', 'science']) {
    await page.locator('#search').fill(query);
    const hidden = await page.evaluate(() => [...document.querySelectorAll('#deadlines-body > tr')].filter(row => !row.hidden).filter(row => {
      const ranges = [...CSS.highlights.get('found')].filter(range => row.contains(range.startContainer) && !range.startContainer.parentElement.closest('.row-detail'));
      return !ranges.some(mark => {
        const range = document.createRange();
        range.setStart(mark.startContainer, mark.startOffset);
        range.setEnd(mark.endContainer, mark.endOffset);
        const word = range.getBoundingClientRect(), box = mark.startContainer.parentElement.getBoundingClientRect();
        return box.width > 2 && word.right <= box.right + 1;
      });
    }).map(row => row.dataset.edition));
    assert.deepEqual(hidden, [], `${query} at 1280px`);
  }
  await page.setViewportSize({width: 1440, height: 900});
  await page.locator('#search').fill('imaging');
  const word = page.locator('#deadlines-body > tr:visible .tag.is-word').first();
  assert.equal(await word.textContent(), 'mentions “imaging”');
  assert.match(await word.getAttribute('title'), /^“imaging”: in this venue's full name, format, scope or schedule$/);
  // The word itself is marked wherever it shows.
  const marked = () => page.evaluate(() => [...CSS.highlights.get('found')].map(range => range.startContainer.data.slice(range.startOffset, range.endOffset).toLowerCase()));
  const words = await marked();
  assert(words.length >= await rows() && words.every(found => found === 'imaging'), words.slice(0, 5).join());
  // In the opened row too, which also names the topics that only filters and search know.
  await word.locator('xpath=ancestor::tr').locator('.deadline-toggle').click();
  const opened = page.locator('#deadlines-body > tr.is-expanded');
  assert(await opened.evaluate(row => [...CSS.highlights.get('found')].some(range => row.querySelector('.row-detail').contains(range.startContainer))), 'The mentioned word is marked where it stands');
  assert(await opened.evaluate(row => [...rowCache.get(row).topics].every(topic => row.querySelector('[data-topics-fact]').textContent.includes(topicNames.get(topic)))));
  await opened.locator('.deadline-toggle').click();
  await clearFilters(page);
  await showClosed(page, false);
  assert.equal((await marked()).length, 0);
  assert.equal(await page.locator('#panel-deadlines .topic-tags :is(.is-word, .is-match, .is-reason)').count(), 0, 'Without a filter the tags are as written');
  assert.deepEqual(await page.evaluate(() => deadlineGroups.filter(row => [...row.querySelectorAll('.topic-tags .tag')].some((tag, index) => tag !== ownTopics(row)[index])).length), 0);

  // ---- An empty range names the first venue after it.
  await page.evaluate(() => { search.value = 'interspeech'; setWithin(30); applyFilters(); });
  const empty = page.locator('#deadlines-empty');
  assert.match(await empty.locator('p').first().textContent(), /^No conferences match these filters\. The nearest is INTERSPEECH 2027, (due|around) /i);
  await empty.getByRole('button', {name: /^Show INTERSPEECH 2027$/i}).click();
  assert.equal(await rows(), 1);
  assert(await page.evaluate(() => /interspeech/i.test(document.activeElement.textContent)), 'The focus goes to the venue');
  await clearFilters(page);
  await showClosed(page, false);
  // It is the first row of the same list without the range.
  const nearest = await page.evaluate(() => {
    history.pushState = history.replaceState = () => {};
    const named = [...document.querySelectorAll('[data-topic-family]')].map(input => {
      resetFilters();
      openOnly = true;
      input.click();
      const list = deadlineGroups.filter(row => !row.hidden);
      const first = [...document.querySelectorAll('#deadlines-body > tr')].find(row => !row.hidden)?.querySelector('td a').textContent.trim();
      setWithin(30);
      applyFilters();
      const text = document.querySelector('#deadlines-empty');
      return list.length > 1 && !text.hidden ? text.querySelector('p').textContent.includes(`The nearest is ${first},`) : null;
    }).filter(value => value !== null);
    resetFilters();
    delete history.pushState;
    delete history.replaceState;
    return named;
  });
  assert(nearest.length > 1 && nearest.every(Boolean), nearest.join());
  await clearFilters(page);
  await showClosed(page, false);

  // ---- Back undoes one choice at a time; a search is one choice however long it is typed.
  const tab = await page.context().browser().newPage({viewport: {width: 1440, height: 900}});
  await tab.addInitScript(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); });
  await tab.goto(base);
  const look = () => tab.evaluate(() => [location.search, document.querySelector('#result-count').textContent, search.value, document.querySelector('#panel-deadlines').classList.contains('agenda-view')]);
  const entries = () => tab.evaluate(() => history.length);
  const steps = [await look()];
  const start = await entries();
  const choose = async (act) => { await act(); steps.push(await look()); };
  await choose(() => tab.locator('[data-family-toggle="healthcare"]').check());
  await choose(() => tab.locator('#field-note button').click());
  await choose(() => tab.locator('[data-within="180"]').click());
  await choose(() => tab.locator('#search').pressSequentially('imaging'));
  await choose(() => tab.locator('.view-switch [data-view="agenda"]').click());
  assert.equal(await entries(), start + 5);
  await tab.evaluate(() => new Promise(done => setTimeout(done)).then(() => applyFilters()));  // the refresh each minute adds nothing
  assert.equal(await entries(), start + 5);
  for (let index = steps.length - 2; index >= 0; index -= 1) {
    await tab.goBack({waitUntil: 'commit'});
    await tab.waitForFunction((search) => location.search === search, steps[index][0]);
    assert.deepEqual(await look(), steps[index], `Back to view ${index}`);
  }
  await tab.goForward({waitUntil: 'commit'});
  await tab.waitForFunction((search) => location.search === search, steps[1][0]);
  assert.deepEqual(await look(), steps[1], 'Forward again');
  // A link to a venue that a filter hides is one step as well: clearing the filter belongs to it.
  await tab.evaluate(() => localStorage.clear());  // the chosen layout is remembered
  await tab.goto(`${base}?families=neuroscience`);
  const hiddenRow = await tab.evaluate(() => deadlineGroups.find(row => row.hidden && stateByRow.get(row).kind === 'opportunity').dataset.edition);
  const before2 = await entries();
  await tab.evaluate((id) => { const link = document.body.appendChild(document.createElement('a')); link.href = `#${id}`; link.textContent = id; link.id = 'to-venue'; }, hiddenRow);
  await tab.locator('#to-venue').click();
  await tab.waitForFunction((id) => document.querySelector(`#deadline-${id}`).offsetParent, hiddenRow);
  assert.equal(await entries(), before2 + 1);
  await tab.goBack({waitUntil: 'commit'});
  await tab.waitForFunction(() => location.search === '?families=neuroscience' && !location.hash);
  // The number on the folded filter column follows Back.
  await tab.goto(base);
  await tab.locator('[data-filter-group="size"][value="m"]').check();
  await tab.locator('[data-filter-group="icore"][value="A"]').check();
  await tab.locator('.rail-toggle').click();
  const badge = () => tab.locator('.rail-toggle').evaluate(button => button.getAttribute('aria-label'));
  assert.match(await badge(), /\(2 active\)$/);
  await tab.goBack({waitUntil: 'commit'});
  await tab.waitForFunction(() => location.search === '?size=m');
  assert.match(await badge(), /\(1 active\)$/);
  await tab.goto(`${base}?size=m&icore=A`);
  assert.match(await badge(), /^Show filters \(2 active\)$/, 'A shared link too');
  assert(await tab.locator('#rail-count').isVisible());
  await tab.locator('.rail-toggle').click();
  await tab.close();

  // ---- On a phone Back shows the list, not the filters, and a closed card gives its reason.
  const phone = await page.context().browser().newPage({viewport: {width: 390, height: 844}});
  await phone.addInitScript(() => { Date.now = () => Date.parse('2026-10-06T12:00:00Z'); });
  await phone.goto(base);
  await phone.evaluate(() => document.querySelector('[data-filter-group="size"][value="m"]').click());
  await phone.locator('[data-within="90"]').click();
  await phone.goBack({waitUntil: 'commit'});
  await phone.waitForFunction(() => location.search === '?size=m');
  assert.equal(await phone.evaluate(() => document.querySelector('#filter-details').open), false, 'Back leaves the filters closed');
  await phone.goto(base);
  const height = () => phone.locator('#deadlines-body > tr:visible').first().evaluate(row => row.offsetHeight);
  assert.equal(await phone.locator('#deadlines-body > tr:visible').first().locator('td[data-label="Topics"]').isVisible(), false);
  assert(await height() > 0);
  await phone.evaluate(() => { search.value = 'europe'; applyFilters(); document.querySelector('[data-topic-family][value="explainability-interpretability"]').click(); });
  const cards = await phone.evaluate(() => [...document.querySelectorAll('#deadlines-body > tr')].filter(row => !row.hidden).map(row =>
    [...row.querySelectorAll('.topic-tags .tag')].filter(tag => tag.offsetParent).map(tag => tag.textContent.replace('\u00a0', ' '))));
  assert(cards.length > 1 && cards.every(tags => tags.length && tags.length <= 2 && tags[0] === 'Explainability'), JSON.stringify(cards));
  assert(!(await phone.evaluate(() => document.documentElement.scrollWidth > innerWidth)));
  await phone.close();

  // ---- The chips have their width before the script gives them a number.
  await page.setViewportSize({width: 1024, height: 844});
  await page.goto(base);
  const grown = await page.evaluate(() => [...document.querySelectorAll('.chip')].map(chip => {
    const own = chip.getBoundingClientRect().width;
    const number = chip.querySelector('.chip-n');
    const space = number.previousSibling;
    number.remove();
    space.remove();
    const early = chip.getBoundingClientRect().width;
    chip.append(space, number);
    return Math.abs(own - early);
  }));
  assert.equal(grown.length, 9);
  assert(Math.max(...grown) < 8, `${grown}`);

  // ---- Every width: the numbers fit, and nothing scrolls sideways.
  for (const width of [1440, 1200, 1100, 800, 390, 320]) {
    await page.setViewportSize({width, height: 844});
    await page.goto(`${base}?families=responsible-ai&wide=1`);
    assert(await note.isVisible());
    await page.evaluate(() => { const details = document.querySelector('#filter-details'); if (!details.open) details.querySelector('summary').click(); });
    const cut = await page.evaluate(() => [...document.querySelectorAll('.facet-n')].filter(node => node.offsetParent).filter(node => {
      const box = node.getBoundingClientRect();
      const group = (node.closest('fieldset') || node.closest('.controls')).getBoundingClientRect();
      const next = node.closest('label').nextElementSibling?.getBoundingClientRect();
      return box.right > group.right + 1 || (next && Math.abs(next.top - box.top) < 8 && next.left > box.left && next.left < box.right);
    }).map(node => node.closest('label').textContent));
    assert.deepEqual(cut, [], `Numbers fit at ${width}px`);
    assert(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `No sideways scrolling at ${width}px`);
  }
  await page.setViewportSize({width: 1440, height: 900});
  await page.goto(base);
  console.log('Filters answer: list order in the file, every number, the line above the list, reasons, marked words, nearest venue, Back, phone cards, six widths.');
}
