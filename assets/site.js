function initializeMobileCards() {
  // The filter panel's responsive default is set by an inline script right
  // after the panel, before first paint, to avoid a mobile layout shift.
  document.querySelectorAll('[data-filter-row]').forEach((row) => {
    const button = row.querySelector('.mobile-info-toggle');
    const view = row.hasAttribute('data-deadline-group') ? 'deadlines' : 'conferences';
    const detailIds = [...row.querySelectorAll('.mobile-detail')].map((cell, index) => {
      cell.id = cell.id || `${view}-${row.dataset.edition}-detail-${index}`;
      return cell.id;
    });
    row.dataset.mobileExpanded = 'false';
    button.setAttribute('aria-controls', detailIds.join(' '));
    button.addEventListener('click', (event) => {
      const expanded = row.dataset.mobileExpanded !== 'true';
      const { top } = button.getBoundingClientRect();
      row.dataset.mobileExpanded = String(expanded);
      // An open card shows the whole schedule, so the inner toggle follows it (ADR-066).
      const schedule = row.querySelector('.deadline-toggle');
      if (schedule && !schedule.hidden && (row.dataset.expanded === 'true') !== expanded) schedule.click();
      button.setAttribute('aria-expanded', String(expanded));
      const label = expanded ? 'Less info' : 'More info';
      button.querySelector('[data-mobile-info-label]').textContent = label;
      button.setAttribute('aria-label', `${label} for ${row.querySelector('a').textContent.trim()}`);
      // "Less info" stays under the thumb; a card closed from its head (a click passed on
      // by the row) keeps its head in place by itself (ADR-078).
      if (!expanded && event.isTrusted) scrollBy({ top: button.getBoundingClientRect().top - top, behavior: 'instant' });
    });
  });
  document.documentElement.classList.add('mobile-cards-ready');
}

// The box of each field with those of its topics. They never change, and every pass over
// the list asks for them.
const topicFields = [...document.querySelectorAll('[data-family-toggle]')].map((parent) =>
  [parent, [...document.querySelectorAll(`[data-topic-family="${parent.dataset.familyToggle}"]`)]]);
function syncTopicParents() {
  topicFields.forEach(([parent, children]) => {
    const selected = children.filter((child) => child.checked).length;
    parent.checked = selected === children.length;
    parent.indeterminate = selected > 0 && selected < children.length;
  });
}

// Selected families and leaves, read once per filter pass.
function topicFilterContext() {
  return {
    entries: topicFields.map(([parent, children]) => ({
      family: parent.dataset.familyToggle,
      leaves: children.filter((child) => child.checked).map((child) => child.value),
      whole: parent.checked,
      wide: wideField,
    })).filter((entry) => entry.leaves.length),
    all: document.querySelector('#topic-match').value === 'all',
  };
}

// Whole families match central identities; partial selections match the
// curated topic union (ADR-030), and so does a whole family once the reader
// asks for the wider set (ADR-081). `cache` holds the row's parsed sets.
function venueTopicMatch(row, context = topicFilterContext(), cache = null) {
  if (!context.entries.length) return true;
  const topics = cache ? cache.topics : new Set(row.dataset.topics.split(' '));
  const centralFamilies = cache ? cache.families : new Set((row.dataset.families || '').split(' '));
  const matches = context.entries.map(({family, leaves, whole, wide}) => (
    (whole && centralFamilies.has(family)) || ((!whole || wide) && leaves.some((topic) => topics.has(topic)))
  ));
  return context.all ? matches.every(Boolean) : matches.some(Boolean);
}

function feedUrls(path) {
  const base = document.querySelector('#calendar-menu')?.dataset.siteUrl || location.href;
  const https = new URL(path, base).href;
  const webcal = https.replace(/^https:/, 'webcal:');
  return {https, webcal, google: `https://calendar.google.com/calendar/render?cid=${webcal}`};
}

function setFeedActions(actions, path) {
  const urls = feedUrls(path);
  actions.querySelector('[data-feed-google]').href = urls.google;
  actions.querySelector('[data-feed-webcal]').href = urls.webcal;
  actions.querySelector('[data-feed-download]').setAttribute('href', path);
  actions.querySelector('[data-copy-feed]').dataset.copyFeed = urls.https;
}

async function copyFeedLink(button) {
  const url = button.dataset.copyFeed;
  const original = button.dataset.label || (button.dataset.label = button.textContent);
  try {
    await navigator.clipboard.writeText(url);
    button.textContent = 'Copied';
  } catch (error) {
    window.prompt('Copy this calendar address:', url);
  }
  setTimeout(() => { button.textContent = original; }, 2000);
}

function initializeCalendarMenu() {
  const menu = document.querySelector('#calendar-menu');
  if (!menu) return;
  let opener = null;
  const syncPickers = () => menu.querySelectorAll('[data-feed-select]').forEach((select) => {
    const actions = select.closest('.feed-row').querySelector('[data-feed-actions]');
    actions.hidden = !select.value;  // nothing to subscribe to until a choice is made (ADR-076)
    if (select.value) setFeedActions(actions, select.value);
  });
  menu.querySelectorAll('[data-feed-select]').forEach((select) => {
    select.addEventListener('change', syncPickers);
  });
  // Browsers restore <select> values after scripts run on back/forward
  // navigation; re-sync the links so they always match the visible choice.
  window.addEventListener('pageshow', syncPickers);
  menu.querySelectorAll('[data-copy-feed]').forEach((button) => {
    button.addEventListener('click', () => copyFeedLink(button));
  });
  const closeMenu = (returnFocus) => {
    menu.open = false;
    const target = opener && opener.isConnected ? opener : menu.querySelector('summary');
    opener = null;
    if (returnFocus) target.focus();
  };
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.open) closeMenu(menu.contains(document.activeElement));
  });
  // Close when keyboard focus leaves, so the panel never covers focused controls.
  menu.addEventListener('focusout', (event) => {
    if (menu.open && event.relatedTarget && !menu.contains(event.relatedTarget)) closeMenu(false);
  });
  menu.addEventListener('toggle', () => {
    if (!menu.open) opener = null;
  });
  document.addEventListener('click', (event) => {
    if (menu.open && !menu.contains(event.target)) closeMenu(false);
  });
  // A row's "Series" link opens the menu with that series selected; without
  // JavaScript it simply downloads the series feed.
  document.querySelectorAll('[data-subscribe-series]').forEach((link) => {
    link.addEventListener('click', (event) => {
      const select = menu.querySelector('#feed-series');
      const option = select.querySelector(`[data-series-slug="${link.dataset.subscribeSeries}"]`);
      if (!option) return;
      event.preventDefault();
      event.stopPropagation();
      select.value = option.value;
      select.dispatchEvent(new Event('change'));
      menu.open = true;
      opener = link;
      menu.scrollIntoView({block: 'nearest'});
      select.focus({preventScroll: true});
    });
  });
}

const isPhone = () => matchMedia('(max-width: 760px)').matches;

// Leaflet, the land shapes and the map code (assets/map.js) are about 80 KB
// that only the map needs, so they load when it is first opened (ADR-079).
let mapCode = null;  // null until asked for, then 'loading', 'ready' or 'failed'

function loadMapCode() {
  if (mapCode) return;
  mapCode = 'loading';
  const section = document.querySelector('.map-section');
  const style = Object.assign(document.createElement('link'), {rel: 'stylesheet', href: section.dataset.mapStyle});
  const script = Object.assign(document.createElement('script'), {src: section.dataset.mapScript});
  const loaded = [style, script].map((node) => new Promise((resolve, reject) => {
    node.addEventListener('load', resolve);
    node.addEventListener('error', reject);
  }));
  // Before the page's own styles, which adjust Leaflet's.
  document.head.prepend(style);
  document.head.append(script);
  Promise.all(loaded).then(() => { mapCode = 'ready'; updateConferenceMap(); }, showMapUnavailable);
}

function showMapUnavailable() {
  mapCode = 'failed';
  document.querySelector('#conference-map').hidden = true;
  const message = document.querySelector('#map-empty');
  message.textContent = 'The map could not load; the table below lists every conference.';
  message.hidden = false;
}

function updateConferenceMap() {
  if (document.querySelector('#panel-conferences').hidden) return;
  loadMapCode();
  if (mapCode !== 'ready') return;
  try {
    drawConferenceMap();
  } catch (error) {
    showMapUnavailable();
  }
}

// Pointing at the tab, or reaching it with the keyboard, already starts the load.
function initializeMapLoading() {
  const tab = document.querySelector('#tab-conferences');
  ['pointerenter', 'focus'].forEach((type) => tab.addEventListener(type, loadMapCode, {once: true}));
}

// Comments follow the page theme (ADR-066): giscus's built-in themes, a light
// one on the light page and a transparent dark one on the dark page.
function giscusTheme() {
  return document.documentElement.dataset.theme === 'dark' ? 'transparent_dark' : 'light';
}

function syncGiscusTheme() {
  const frame = document.querySelector('iframe.giscus-frame');
  frame?.contentWindow?.postMessage({giscus: {setConfig: {theme: giscusTheme()}}}, 'https://giscus.app');
}
document.addEventListener('venue-radar:themechange', syncGiscusTheme);

function loadCommunityComments() {
  if (document.querySelector('.giscus script')) return;
  const script = document.createElement('script');
  script.src = 'https://giscus.app/client.js';
  const settings = {
    repo: 'gon-uri/venue-radar', 'repo-id': 'R_kgDOTQKmZg',
    category: 'Announcements', 'category-id': 'DIC_kwDOTQKmZs4DHLTi',
    mapping: 'specific', term: 'Venue Radar community', strict: '1',
    'reactions-enabled': '1', 'emit-metadata': '0', 'input-position': 'top',
    theme: giscusTheme(), lang: 'en', loading: 'lazy',
  };
  Object.entries(settings).forEach(([key, value]) => script.setAttribute(`data-${key}`, value));
  script.crossOrigin = 'anonymous';
  script.async = true;
  const container = document.querySelector('.giscus');
  const fallback = () => {
    if (container.querySelector('iframe, .giscus-fallback')) return;
    const link = document.createElement('a');
    link.className = 'giscus-fallback';
    link.href = 'https://github.com/gon-uri/venue-radar/discussions';
    link.textContent = 'Comments could not load here; join the discussion on GitHub.';
    container.append(link);
  };
  script.addEventListener('error', fallback);
  setTimeout(fallback, 10000);
  container.append(script);
}

// Instant tooltips for [data-tip] (ADR-047): native `title` tips wait about a
// second, some embedded browsers never draw them, and phones have no hover.
// One shared bubble opens on hover, keyboard focus or tap, follows its target
// while the page scrolls, and closes on Escape, a tap elsewhere or leaving.
function initializeTips() {
  const bubble = document.createElement('div');
  bubble.className = 'tip-bubble';
  bubble.id = 'tip-bubble';
  bubble.setAttribute('role', 'tooltip');
  bubble.hidden = true;
  document.body.append(bubble);
  let owner = null;
  const hide = () => {
    if (!owner) return;
    owner.removeAttribute('aria-describedby');
    owner = null;
    bubble.hidden = true;
  };
  const place = () => {
    const margin = 8;
    const box = owner.getBoundingClientRect();
    if (box.bottom < 0 || box.top > window.innerHeight) { hide(); return; }
    const width = bubble.offsetWidth;
    const height = bubble.offsetHeight;
    const left = Math.min(Math.max(margin, box.left + box.width / 2 - width / 2), window.innerWidth - width - margin);
    const below = box.bottom + 6;
    const side = owner.dataset.tipSide;  // "above" the mark, or "over" the whole radar (ADR-083)
    const above = (side === 'over' ? owner.closest('.radar').getBoundingClientRect().top : box.top) - height - 6;
    const top = (side || below + height + margin > window.innerHeight) && above > margin ? above : below;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${top}px`;
  };
  // A mark of the radar brings its own text, in lines (ADR-083).
  const show = (target, text = target.dataset.tip) => {
    if (owner === target) return;
    hide();
    owner = target;
    bubble.textContent = text;
    bubble.classList.toggle('has-title', text !== target.dataset.tip);
    bubble.hidden = false;
    target.setAttribute('aria-describedby', bubble.id);
    place();
  };
  const tipFor = (event) => event.target.closest?.('[data-tip]');
  document.addEventListener('mouseover', (event) => { const target = tipFor(event); if (target) show(target); });
  document.addEventListener('mouseout', (event) => {
    const target = tipFor(event);
    if (target && target === owner && !target.contains(event.relatedTarget) && document.activeElement !== target) hide();
  });
  document.addEventListener('focusin', (event) => { const target = tipFor(event); if (target) show(target); });
  document.addEventListener('focusout', (event) => { if (tipFor(event) === owner) hide(); });
  document.addEventListener('click', (event) => { const target = tipFor(event); if (target) show(target); else hide(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') hide(); });
  window.addEventListener('scroll', () => { if (owner) place(); }, {passive: true, capture: true});
  window.addEventListener('resize', hide);
  return {show, hide};
}

// ADR-058: from 1200px the filters form a left rail. Its controls are the
// existing More filters panel, so the panel is opened (its summary is hidden
// by CSS); below 1200px the ADR-049 bar and collapsed panel are unchanged.
(() => {
  const rail = matchMedia('(min-width: 1200px)');
  const details = document.querySelector('#filter-details');
  if (!details) return;
  let openedByRail = false;
  const sync = () => {
    if (rail.matches && !details.open) { details.open = true; openedByRail = true; }
    else if (!rail.matches && openedByRail) { details.open = false; openedByRail = false; }
  };
  sync();
  rail.addEventListener('change', sync);
})();

// ADR-067: a two-way colour theme, light by default, remembered per browser.
// The head script applies a saved dark choice before the first paint.
(() => {
  const button = document.querySelector('#theme-toggle');
  if (!button) return;
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const current = () => (document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');
  const show = (choice) => {
    const next = choice === 'dark' ? 'light' : 'dark';
    button.dataset.themeChoice = choice;
    button.title = `Colour theme: ${choice}`;
    button.setAttribute('aria-label', `Colour theme: ${choice}. Switch to ${next}`);
    themeColor?.setAttribute('content', choice === 'dark' ? '#101c1f' : '#f7fbfb');
  };
  show(current());
  button.addEventListener('click', () => {
    const choice = current() === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    // Text changes at once, so nothing may fade behind it: for a moment the
    // rows would be dark on dark.
    root.classList.add('is-switching-theme');
    root.dataset.theme = choice;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('is-switching-theme')));
    try {
      if (choice === 'dark') localStorage.setItem('venue-radar:theme', 'dark');
      else localStorage.removeItem('venue-radar:theme');
    } catch (error) { /* private mode: the choice lasts for this page only */ }
    show(choice);
    document.dispatchEvent(new Event('venue-radar:themechange'));
  });
})();

// ADR-059: "/" jumps to search unless the reader is typing somewhere.
document.addEventListener('keydown', (event) => {
  if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
  const target = event.target;
  if (target.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
  const search = document.querySelector('#search');
  if (!search || !search.offsetParent) return;
  event.preventDefault();
  search.focus();
  search.select();
});

// ADR-059: the 1200px+ rail can collapse to a strip, remembered per browser.
// The strip shows how many filters are active.
(() => {
  const button = document.querySelector('#rail-toggle');
  const count = document.querySelector('#rail-count');
  if (!button) return;
  const setCollapsed = (collapsed, remember) => {
    document.body.classList.toggle('rail-collapsed', collapsed);
    button.setAttribute('aria-expanded', String(!collapsed));
    button.title = collapsed ? 'Show filters' : 'Hide filters';
    button.querySelector('.rail-toggle-label').textContent = collapsed ? 'Show filters' : 'Hide filters';
    window.updateRailCount();
    if (remember) try { localStorage.setItem('venue-radar:rail', collapsed ? 'collapsed' : 'open'); } catch (error) { /* not remembered */ }
  };
  const active = () => {
    const families = [...document.querySelectorAll('[data-family-toggle]:checked')].map((input) => input.dataset.familyToggle);
    const topics = [...document.querySelectorAll('[data-topic-family]:checked')].filter((input) => !families.includes(input.dataset.topicFamily));
    const others = document.querySelectorAll('[data-filter-group]:not([data-filter-group="topics"]):checked').length;
    return (document.querySelector('#search').value.trim() ? 1 : 0) + families.length + topics.length + others;
  };
  // core.js calls this after every change of the filters, also by a link or Back.
  window.updateRailCount = () => {
    const n = active();
    count.hidden = n === 0;
    count.textContent = String(n);
    button.setAttribute('aria-label', `${button.title}${n ? ` (${n} active)` : ''}`);
  };
  let saved = null;
  try { saved = localStorage.getItem('venue-radar:rail'); } catch (error) { /* default: open */ }
  setCollapsed(saved === 'collapsed', false);
  button.addEventListener('click', () => setCollapsed(!document.body.classList.contains('rail-collapsed'), true));
})();

// ADR-059: on phones, More filters opens as a full-screen sheet. Filters still
// apply at once; Close and "Show N conferences" just close the sheet.
(() => {
  const details = document.querySelector('#filter-details');
  const summary = details?.querySelector(':scope > summary');
  const sheet = details?.querySelector('.filter-content');
  const apply = details?.querySelector('.sheet-apply');
  const resultCount = document.querySelector('#result-count');
  if (!details || !sheet) return;
  const phone = matchMedia('(max-width: 760px)');
  const isSheet = () => phone.matches && details.open;
  const label = () => {
    const shown = resultCount?.dataset.listed;
    apply.textContent = shown ? `Show ${shown} conference${shown === '1' ? '' : 's'}` : 'Show results';
  };
  const sync = (focusInside) => {
    const open = isSheet();
    document.body.classList.toggle('sheet-open', open);
    if (open) {
      sheet.setAttribute('role', 'dialog');
      sheet.setAttribute('aria-modal', 'true');
      sheet.setAttribute('aria-label', 'More filters');
      label();
      if (focusInside) sheet.querySelector('.sheet-close').focus();
    } else {
      ['role', 'aria-modal', 'aria-label'].forEach((name) => sheet.removeAttribute(name));
    }
  };
  details.addEventListener('toggle', () => sync(document.activeElement === summary));
  phone.addEventListener('change', () => sync(false));
  sheet.querySelectorAll('[data-sheet-close]').forEach((button) => button.addEventListener('click', () => {
    details.open = false;
    summary.focus();
  }));
  sheet.querySelector('[data-sheet-clear]').addEventListener('click', () => {
    resetFilters();
    apply.focus();  // the sheet stays open; the cleared button is now disabled
  });
  document.addEventListener('keydown', (event) => {
    if (!isSheet()) return;
    if (event.key === 'Escape') { details.open = false; summary.focus(); return; }
    if (event.key !== 'Tab') return;
    const items = [...sheet.querySelectorAll('button, input, select, a[href], summary')].filter((item) => item.offsetParent !== null && !item.disabled);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  if (resultCount) new MutationObserver(() => { if (isSheet()) label(); }).observe(resultCount, {childList: true, characterData: true, subtree: true});
  sync(false);
})();

// ADR-059: an optional Agenda layout for Upcoming Deadlines. It reuses the
// same filtered, sorted rows; this only adds a date margin and "This week /
// Next 30 days / Later" headings. Table stays the default and the no-JS view.
(() => {
  const panel = document.querySelector('#panel-deadlines');
  const buttons = [...document.querySelectorAll('.view-switch [data-view]')];
  if (!panel || !buttons.length) return;
  const DAY = 24 * 60 * 60 * 1000;
  const groups = [['week', 'This week', 7 * DAY], ['month', 'Next 30 days', 30 * DAY], ['later', 'Later', Infinity]];
  const isAgenda = () => panel.classList.contains('agenda-view');
  window.renderAgenda = (now = Date.now()) => {
    const body = panel.querySelector('tbody');
    body.querySelectorAll('.agenda-group').forEach((row) => row.remove());
    // core.js runs after this script; until its first render there are no states.
    if (!isAgenda() || typeof stateByRow === 'undefined') return;
    const rows = [...body.querySelectorAll('[data-deadline-group]')];
    const seen = new Set();
    rows.forEach((row) => {
      if (row.hidden) return;
      // The date that sorts the row, so closed rows join the list by their next milestone.
      const { milestone } = stateByRow.get(row);
      const [month, day] = dayWords(listedDay(milestone), now).replace(',', '').split(' ');
      row.dataset.agendaDay = day;
      row.dataset.agendaMonth = month;
      const left = latestTime(milestone) - now;
      const [key, label] = groups.find(([, , limit]) => left < limit) || groups[groups.length - 1];
      if (seen.has(key)) return;
      seen.add(key);
      const heading = document.createElement('tr');
      heading.className = 'agenda-group';
      heading.innerHTML = '<th colspan="8" scope="colgroup"></th>';
      heading.firstChild.textContent = label;
      body.insertBefore(heading, row);
    });
  };
  const setView = (view, remember) => {
    panel.classList.toggle('agenda-view', view === 'agenda');
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
    const params = new URLSearchParams(location.search);
    if (view === 'agenda') params.set('view', 'agenda'); else params.delete('view');
    const text = params.toString().replace(/%2C/g, ',');
    const next = `${location.pathname}${text ? `?${text}` : ''}${location.hash}`;
    if (remember) setAddress(next);
    else try { history.replaceState(history.state, '', next); } catch (error) { /* file:// */ }
    if (remember) try { localStorage.setItem('venue-radar:view', view); } catch (error) { /* not remembered */ }
    window.renderAgenda();
    if (remember) showLongReasons();
  };
  let start = new URLSearchParams(location.search).get('view');
  if (!start) try { start = localStorage.getItem('venue-radar:view'); } catch (error) { /* table */ }
  setView(start === 'agenda' ? 'agenda' : 'table', false);
  // Back to an entry with the other layout (ADR-081).
  window.restoreView = () => setView(new URLSearchParams(location.search).get('view') === 'agenda' ? 'agenda' : 'table', false);
  buttons.forEach((button) => button.addEventListener('click', () => setView(button.dataset.view, true)));
})();

// ADR-061: filter box for the city index (local to the index; not a page filter).
function filterCityIndex() {
  const input = document.querySelector('#city-filter');
  if (!input) return;
  const tokens = normalizeSearch(input.value).split(' ').filter(Boolean);
  let shown = 0;
  document.querySelectorAll('#map-cities .city-group').forEach((section) => {
    let visible = 0;
    section.querySelectorAll('.map-city-link').forEach((button) => {
      const match = tokens.every((token) => button.dataset.search.includes(token));
      button.hidden = !match;
      if (match) visible += 1;
    });
    section.hidden = visible === 0;
    shown += visible;
  });
  document.querySelector('#city-index-empty').hidden = shown > 0 || !document.querySelector('#map-cities').childElementCount;
}
// Phones: the index starts collapsed under the map ("Show N host cities").
function syncCityIndexLabel() {
  const toggle = document.querySelector('#city-index-toggle');
  const label = document.querySelector('#city-index-label');
  if (!toggle || !label) return;
  const open = toggle.getAttribute('aria-expanded') === 'true';
  const n = label.dataset.count || '';
  label.textContent = open ? 'Hide host cities' : `Show ${n} host cit${n === '1' ? 'y' : 'ies'}`;
}
(() => {
  const input = document.querySelector('#city-filter');
  const toggle = document.querySelector('#city-index-toggle');
  if (!input || !toggle) return;
  input.addEventListener('input', filterCityIndex);
  toggle.addEventListener('click', () => {
    toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
    document.querySelector('#city-index').classList.toggle('is-open', toggle.getAttribute('aria-expanded') === 'true');
    syncCityIndexLabel();
  });
  syncCityIndexLabel();
})();
