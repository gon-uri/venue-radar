// The conference map. build_site.py writes this file after Leaflet and the land
// shapes into docs/static/map.js; site.js loads it when the map is first opened
// (ADR-079).
let conferenceMap;
let cityMarkers;
let lastMapSignature;
// The start view crops the polar margins, which filled much of the map, most of all on phones (ADR-066).
const markerSize = isPhone() ? 9 : 10;  // smaller markers keep nearby cities apart
const worldMapPadding = isPhone() ? [4, 4] : [12, 12];
const worldMapBounds = [[-52, -170], [74, 180]];

function resetConferenceMap() {
  conferenceMap.closePopup();
  conferenceMap.fitBounds(worldMapBounds, {padding: worldMapPadding, animate: false});
}

function drawConferenceMap() {
  if (!conferenceMap) {
    const animate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    conferenceMap = L.map('conference-map', {
      crs: L.CRS.EPSG4326, minZoom: -1, maxZoom: 7, zoomSnap: .25,
      scrollWheelZoom: false, worldCopyJump: false,
      zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate,
      // Leave enough room for popup auto-pan at the full-world zoom.
      maxBounds: [[-180, -360], [180, 360]], maxBoundsViscosity: .8,
    }).fitBounds(worldMapBounds, {padding: worldMapPadding});
    // Land colours come from the CSS tokens, so the map follows the colour scheme (ADR-057).
    const landStyle = () => {
      const tokens = getComputedStyle(document.documentElement);
      return {color: tokens.getPropertyValue('--map-coast').trim(), weight: .7,
        fillColor: tokens.getPropertyValue('--map-land').trim(), fillOpacity: 1};
    };
    const land = L.geoJSON(VENUE_MAP_LAND, {interactive: false, style: landStyle}).addTo(conferenceMap);
    document.addEventListener('venue-radar:themechange', () => land.setStyle(landStyle()));
    conferenceMap.attributionControl.addAttribution('Land: <a href="https://www.naturalearthdata.com/">Natural Earth</a>');
    cityMarkers = L.layerGroup().addTo(conferenceMap);
    conferenceMap.on('resize', resetConferenceMap);
    const reset = L.control({position: 'topleft'});
    reset.onAdd = () => {
      const container = L.DomUtil.create('div', 'leaflet-bar leaflet-control-reset');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'leaflet-reset-world';
      button.title = 'Reset world view';
      button.setAttribute('aria-label', 'Reset world view');
      button.innerHTML = VENUE_MAP_RESET_ICON;
      button.addEventListener('click', resetConferenceMap);
      container.append(button);
      L.DomEvent.disableClickPropagation(container);
      return container;
    };
    reset.addTo(conferenceMap);
  }
  conferenceMap.invalidateSize();
  const now = Date.now();
  const visibleIds = new Set([...document.querySelectorAll('[data-conference-row]')]
    .filter((row) => !row.hidden).map((row) => row.dataset.edition));
  const events = venueMapEvents.filter((event) =>
    Date.parse(`${event.start}T00:00:00Z`) > now && visibleIds.has(event.id));
  const signature = events.map((event) => event.id).join('|');
  if (signature === lastMapSignature) return;
  lastMapSignature = signature;
  cityMarkers.clearLayers();
  const byCity = new Map();
  events.forEach((event) => {
    const group = byCity.get(event.city) || [];
    group.push(event);
    byCity.set(event.city, group);
  });
  const list = document.querySelector('#map-cities');
  list.replaceChildren();
  // ADR-061: the index beside the map groups cities by region, busiest first.
  const regionOrder = ['Europe', 'North America', 'Asia', 'South America', 'Oceania', 'Africa'];
  const regionLists = new Map();
  regionOrder.forEach((region) => {
    const section = document.createElement('div');
    section.className = 'city-group';
    section.setAttribute('role', 'group');
    const head = document.createElement('div');
    head.className = 'city-group-head';
    section.append(head);
    regionLists.set(region, section);
  });
  const ordered = [...byCity.values()].sort((left, right) =>
    right.length - left.length || left[0].label.localeCompare(right[0].label));
  ordered.forEach((group) => {
    const city = group[0];
    const popup = document.createElement('div');
    popup.className = 'city-popup';
    const heading = document.createElement('strong');
    heading.textContent = city.label;
    popup.append(heading);
    const entries = document.createElement('ul');
    group.forEach((event) => {
      const item = document.createElement('li');
      const link = document.createElement('a');
      link.href = event.url;
      link.textContent = event.title;
      const dates = document.createElement('time');
      dates.dateTime = event.start;
      const formatter = new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
      dates.textContent = `${formatter.format(new Date(event.start))} - ${formatter.format(new Date(event.end))}`;
      item.append(link, dates);
      entries.append(item);
    });
    popup.append(entries);
    const marker = L.marker([city.lat, city.lon], {keyboard: true,
      title: `${city.label}: ${group.map((event) => event.title).join(', ')}`,
      alt: `${city.label}, ${group.length} upcoming conference${group.length === 1 ? '' : 's'}`,
      icon: L.divIcon({className: 'city-marker', iconSize: [markerSize, markerSize], iconAnchor: [markerSize / 2, markerSize / 2]}),
    }).bindPopup(popup, {maxWidth: 290, maxHeight: 180, autoPanPadding: [12, 12]}).addTo(cityMarkers);
    marker.on('mouseover', () => marker.openPopup());
    marker.on('add', () => {
      marker.getElement().setAttribute('aria-label', marker.options.alt);
    });
    marker.getElement()?.setAttribute('aria-label', marker.options.alt);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'map-city-link';
    const parts = city.label.split(', ');
    const name = document.createElement('span');
    name.className = 'city-name';
    name.textContent = parts[0];
    const country = document.createElement('span');
    country.className = 'city-country';
    country.textContent = parts.length > 1 ? parts[parts.length - 1] : '';
    const count = document.createElement('span');
    count.className = 'city-count';
    count.textContent = String(group.length);
    button.append(name, country, count);
    button.setAttribute('aria-label', `${city.label}, ${group.length} upcoming conference${group.length === 1 ? '' : 's'}`);
    button.dataset.search = normalizeSearch(city.label);
    button.addEventListener('click', () => {
      conferenceMap.setView(marker.getLatLng(), Math.max(3, conferenceMap.getZoom()), {animate: false});
      marker.openPopup();
    });
    const highlight = (on) => marker.getElement()?.classList.toggle('is-hot', on);
    button.addEventListener('mouseenter', () => highlight(true));
    button.addEventListener('mouseleave', () => highlight(false));
    button.addEventListener('focus', () => highlight(true));
    button.addEventListener('blur', () => highlight(false));
    (regionLists.get(city.region) || regionLists.get('Europe')).append(button);
  });
  regionLists.forEach((section, region) => {
    const cities = section.querySelectorAll('.map-city-link').length;
    if (!cities) return;
    section.firstChild.textContent = region;
    const n = document.createElement('span');
    n.textContent = ` ${cities}`;
    section.firstChild.append(n);
    section.setAttribute('aria-label', `${region}, ${cities} cit${cities === 1 ? 'y' : 'ies'}`);
    list.append(section);
  });
  document.querySelector('#city-filter').placeholder = `Filter ${byCity.size} cit${byCity.size === 1 ? 'y' : 'ies'}`;
  document.querySelector('#city-index-label').dataset.count = String(byCity.size);
  filterCityIndex();
  syncCityIndexLabel();
  document.querySelector('#map-count').textContent = `${events.length} confirmed on the map`;
  document.querySelector('#map-empty').hidden = events.length > 0;
}
