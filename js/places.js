'use strict';
/* Map: a page with a pin for every place you've photographed (from each photo's Place field).
   - Pins show a thumbnail and how many photos were taken there. Tap one to see them.
   - Places are looked up on OpenStreetMap the first time the owner opens the map, and the
     spot is saved in your data, so visitors' maps load instantly and never look anything up.
   - If a pin lands in the wrong spot, the owner can drag it to the right one.
   - #pl-<place> pages show all photos from one place.
   Map tiles: © OpenStreetMap contributors, © CARTO (dark style to match the site). */

const MAP = (() => {
  const LEAFLET = 'https://unpkg.com/leaflet@1.9.4/dist/';
  let map = null, layer = null, markers = new Map(), geocoding = false, leafletP = null, seq = 0;

  /** Every place name in use: [{ name, slug, photos }] (most photos first). */
  function placesInUse() {
    const m = new Map();
    for (const p of S.photos) {
      const name = (p.place || '').trim(); if (!name) continue;
      const k = slug(name);
      if (!m.has(k)) m.set(k, { name, slug: k, photos: [] });
      m.get(k).photos.push(p);
    }
    return [...m.values()].sort((a, b) => b.photos.length - a.photos.length);
  }
  const saved = k => S.places.find(x => x.id === k);
  const photosAt = k => S.photos.filter(p => p.place && slug(p.place.trim()) === k).sort((a, b) => (a.taken || 0) - (b.taken || 0));
  const nameOf = k => placesInUse().find(x => x.slug === k)?.name || saved(k)?.name || k;

  /** Load the map library the first time it's needed. */
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    return leafletP || (leafletP = new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LEAFLET + 'leaflet.css'; document.head.append(css);
      const js = document.createElement('script'); js.src = LEAFLET + 'leaflet.js'; js.onload = () => res(window.L); js.onerror = () => { leafletP = null; rej(); }; document.head.append(js);
    }));
  }

  /** The page: the map, plus a list of places beside it (below it on phones). */
  function html() {
    const ps = placesInUse();
    return `<div class="mappage">
      <div class="map" id="map"><p class="msg maploading">Loading the map…</p></div>
      <aside class="mapside">
        <h1>Map</h1>
        <p class="msg" id="mapMsg">${ps.length ? `${plural(ps.length, 'place')} · tap one to find it on the map` : app.editor ? 'Add a Place to your photos (open a photo, fill in Place) and they’ll appear here.' : 'No places yet.'}</p>
        <ol class="plist" id="plist">${ps.map(pl => {
          const c = pl.photos[0];
          return `<li><button type="button" class="prow" data-place="${esc(pl.slug)}"><img src="${esc(src(c.thumb || c.full))}" alt="" loading="lazy"><span><b>${esc(pl.name)}</b><small class="cap mu">${plural(pl.photos.length)}</small></span></button></li>`;
        }).join('')}</ol>
        <div id="mapMissing"></div>
      </aside>
    </div>`;
  }

  /** Draw the map after the page is on screen. */
  async function start() {
    const mine = ++seq;   // if the page is redrawn while loading, only the newest start carries on
    let L;
    try { L = await loadLeaflet(); } catch { const m = document.querySelector('.maploading'); if (m) m.textContent = 'The map couldn’t load. Check your connection.'; return; }
    if (mine !== seq) return;
    const el = $('map'); if (!el) return;
    if (map) { map.remove(); map = null; }
    el.innerHTML = '';
    map = L.map(el, { zoomControl: true, attributionControl: true, worldCopyJump: true }).setView([30, -40], 2);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);
    layer = L.layerGroup().addTo(map);
    draw(true);
    if (app.editor) lookUpMissing();
  }

  /** Put a pin on every place that has a saved spot. */
  function draw(fit) {
    if (!map || !window.L) return;
    const L = window.L;
    layer.clearLayers(); markers.clear();
    const pts = [];
    for (const pl of placesInUse()) {
      const sp = saved(pl.slug); if (!sp || sp.lat == null) continue;
      const c = pl.photos[0];
      const icon = L.divIcon({ className: 'pin', iconSize: [52, 52], iconAnchor: [26, 26], popupAnchor: [0, -24],
        html: `<span class="pinimg" style="background-image:url('${esc(src(c.thumb || c.full))}')"></span><b>${pl.photos.length}</b>` });
      const mk = L.marker([sp.lat, sp.lng], { icon, draggable: app.editor, title: pl.name, riseOnHover: true }).addTo(layer);
      mk.bindPopup(() => popup(pl), { maxWidth: 300, minWidth: 240, className: 'ppop' });
      if (app.editor) mk.on('dragend', async () => {
        const { lat, lng } = mk.getLatLng();
        await app.db.doc('places/' + pl.slug).set({ name: pl.name, lat: +lat.toFixed(5), lng: +lng.toFixed(5), moved: true });
        toast(`Moved the pin for ${pl.name}`);
      });
      markers.set(pl.slug, mk); pts.push([sp.lat, sp.lng]);
    }
    if (fit && pts.length) pts.length === 1 ? map.setView(pts[0], 12) : map.fitBounds(pts, { padding: [60, 60], maxZoom: 13 });
    missing();
  }

  function popup(pl) {
    const ps = photosAt(pl.slug), href = '#pl-' + encodeURIComponent(pl.slug);
    return `<div class="ppin"><b>${esc(pl.name)}</b><small class="cap mu">${plural(ps.length)}</small>
      <div class="pstrip">${ps.slice(0, 6).map(p => `<a href="${href}" data-open="${esc(p.id)}" title="${esc(titleOf(p))}"><img src="${esc(src(p.thumb || p.full))}" alt=""></a>`).join('')}</div>
      <a class="chip g cap" href="${href}">See all</a>${app.editor ? '<p class="msg">Wrong spot? Drag the pin.</p>' : ''}</div>`;
  }

  /** Owner only: list places that couldn't be found, with a way to try again. */
  function missing() {
    const box = $('mapMissing'); if (!box) return;
    const miss = placesInUse().filter(pl => saved(pl.slug)?.missing);
    const near = placesInUse().filter(pl => saved(pl.slug)?.approx);
    const rows = list => list.map(pl => `<div class="mrowx"><span>${esc(pl.name)}</span><button type="button" class="chip g cap" data-retry="${esc(pl.slug)}">Try again</button></div>`).join('');
    box.innerHTML = !app.editor ? '' :
      (near.length ? `<div class="mapmiss"><p class="msg">${near.length === 1 ? 'This place wasn’t' : 'These places weren’t'} found exactly, so ${near.length === 1 ? 'its pin is' : 'their pins are'} in the middle of the town. Drag ${near.length === 1 ? 'it' : 'them'} to the right spot.</p>${rows(near)}</div>` : '') +
      (miss.length ? `<div class="mapmiss"><p class="msg">Couldn’t find ${miss.length === 1 ? 'this place' : 'these places'} on the map. Try a more specific name in the photo’s Place, like “Disneyland, Anaheim, CA”.</p>${rows(miss)}</div>` : '');
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function find(q) {
    const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q), { headers: { 'Accept-Language': 'en' } });
    if (!r.ok) throw new Error('lookup failed');
    return (await r.json())[0] || null;
  }

  /** Look up places that don't have a saved spot yet, one per second (OpenStreetMap's rule). */
  async function lookUpMissing() {
    if (geocoding) return;
    // also retry places the older version gave up on, now that it can fall back to the town
    const todo = placesInUse().filter(pl => { const s = saved(pl.slug); return !s || (s.missing && !s.v2); });
    if (!todo.length) return;
    geocoding = true;
    let n = 0;
    for (const pl of todo) {
      if (!$('map')) break;   // left the page
      $('mapMsg').textContent = `Finding places on the map… ${++n} of ${todo.length}`;
      try {
        // 1. the name as written  2. without "'s" and "&"  3. just the town after the first comma (pin marked approximate)
        const plain = pl.name.replace(/[’']s\b/g, '').replace(/&/g, 'and');
        const town = pl.name.includes(',') ? pl.name.slice(pl.name.indexOf(',') + 1).trim() : '';
        const tries = [[pl.name, false]];
        if (plain !== pl.name) tries.push([plain, false]);
        if (town) tries.push([town, true]);
        let doc = { name: pl.name, missing: true, v2: true };
        for (let i = 0; i < tries.length; i++) {
          if (i) await wait(1100);
          const hit = await find(tries[i][0]);
          if (hit) { doc = { name: pl.name, lat: +(+hit.lat).toFixed(5), lng: +(+hit.lon).toFixed(5), ...(tries[i][1] ? { approx: true } : {}) }; break; }
        }
        await app.db.doc('places/' + pl.slug).set(doc);
      } catch {}
      await wait(1100);
    }
    geocoding = false;
    if ($('mapMsg')) $('mapMsg').textContent = `${plural(placesInUse().length, 'place')} · tap one to find it on the map`;
    draw(true);
  }

  // Clicks on the list (fly to a pin), retry buttons, and photos inside a pin's popup.
  document.addEventListener('click', e => {
    const row = e.target.closest('.prow');
    if (row && map) {
      const mk = markers.get(row.dataset.place);
      if (mk) { map.flyTo(mk.getLatLng(), Math.max(map.getZoom(), 12), { duration: .8 }); setTimeout(() => mk.openPopup(), 850); }
      else { location.hash = 'pl-' + encodeURIComponent(row.dataset.place); }
      if (innerWidth < 900) $('map').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const retry = e.target.closest('[data-retry]');
    if (retry) { app.db.doc('places/' + retry.dataset.retry).delete().then(() => setTimeout(lookUpMissing, 300)); retry.disabled = true; return; }
    const a = e.target.closest('.ppin [data-open]');
    if (a) app.openAfter = a.dataset.open;
  });

  return { html, start, draw, photosAt, nameOf, stop: () => { seq++; map?.remove(); map = null; } };
})();

const mapHTML = MAP.html;
const startMap = MAP.start;
const redrawMap = MAP.draw;
const stopMap = MAP.stop;
const placePhotos = MAP.photosAt;
const placeName = MAP.nameOf;
