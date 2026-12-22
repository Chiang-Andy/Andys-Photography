'use strict';
/* Map: a page with a pin for every place you've photographed (from each photo's Place field).
   - Zoomed out, the map is a 3D globe; zoom in and it flattens into a street map.
     The Globe button flies out to the globe and spins it slowly until you touch it.
   - Pins show a thumbnail and how many photos were taken there. Tap one to see them.
   - Places are looked up on OpenStreetMap the first time the owner opens the map, and the
     spot is saved in your data, so visitors' maps load instantly and never look anything up.
   - If a pin lands in the wrong spot, the owner can drag it to the right one.
   - #pl-<place> pages show all photos from one place.
   Map: MapLibre GL (loaded only on this page) with OpenFreeMap's free dark style.
   Map data © OpenStreetMap contributors. Nothing here is stored in your repo. */

const MAP = (() => {
  const LIB = 'https://unpkg.com/maplibre-gl@5.24.2/dist/';
  const STYLES = { dark: 'https://tiles.openfreemap.org/styles/dark', color: 'https://tiles.openfreemap.org/styles/liberty' };
  const COLOR_KEY = 'photo-site-map-color';
  const wantColor = () => { try { return localStorage.getItem(COLOR_KEY) !== '0'; } catch { return true; } };   // color unless the visitor chose dark
  let map = null, markers = new Map(), geocoding = false, moving = false, libP = null, seq = 0, spinning = false, introDone = false;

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
  function loadLib() {
    if (window.maplibregl) return Promise.resolve(window.maplibregl);
    return libP || (libP = new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = LIB + 'maplibre-gl.css'; document.head.append(css);
      const js = document.createElement('script'); js.src = LIB + 'maplibre-gl.js'; js.onload = () => res(window.maplibregl); js.onerror = () => { libP = null; rej(); }; document.head.append(js);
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
    let ml;
    try { ml = await loadLib(); } catch { const m = document.querySelector('.maploading'); if (m) m.textContent = 'The map couldn’t load. Check your connection.'; return; }
    if (mine !== seq) return;
    const el = $('map'); if (!el) return;
    if (map) { map.remove(); map = null; }
    el.innerHTML = '';
    const pts = spots();
    const mid = pts.length ? [pts.reduce((t, p) => t + p[0], 0) / pts.length, 25] : [-40, 25];
    try {
      map = new ml.Map({ container: el, style: wantColor() ? STYLES.color : STYLES.dark, center: mid, zoom: 1.3, attributionControl: { compact: true }, maxPitch: 60 });
    } catch { el.innerHTML = '<p class="msg maploading">This browser can’t show the map.</p>'; return; }
    map.addControl(new ml.NavigationControl({ showCompass: false }), 'top-left');
    map.addControl(globeButton(), 'top-left');
    map.addControl(colorButton(), 'top-left');
    if (app.editor) map.addControl(moveButton(), 'top-left');
    map.on('style.load', () => {
      try { map.setProjection({ type: 'globe' }); } catch {}
      // a soft glow around the globe that fades as you zoom in
      try { map.setSky({ 'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0] }); } catch {}
    });
    for (const ev of ['mousedown', 'touchstart', 'wheel', 'dragstart']) map.on(ev, () => { spinning = false; });
    map.once('load', () => {
      draw(false);
      // the first time: start on the globe, then glide down to your places
      if (!introDone && pts.length) { introDone = true; setTimeout(() => map && fit(2600), 700); }
      else fit(0);
    });
    if (app.editor) lookUpMissing();
  }

  /** [lng, lat] of every place that has a saved spot */
  function spots() {
    return placesInUse().map(pl => saved(pl.slug)).filter(sp => sp && sp.lat != null).map(sp => [sp.lng, sp.lat]);
  }

  /** Zoom to show every pin (duration 0 = jump). */
  function fit(duration) {
    const pts = spots(); if (!map || !pts.length) return;
    spinning = false;
    if (pts.length === 1) return map.flyTo({ center: pts[0], zoom: 12, duration });
    const b = new window.maplibregl.LngLatBounds(pts[0], pts[0]);
    pts.forEach(p => b.extend(p));
    map.fitBounds(b, { padding: 70, maxZoom: 13, duration });
  }

  /** The Globe button: fly out to the whole earth and let it turn slowly. */
  function globeButton() {
    return {
      onAdd() {
        const box = document.createElement('div');
        box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        box.innerHTML = '<button type="button" class="globebtn" title="Globe" aria-label="Show the globe"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18M5 7h14M5 17h14"/></svg></button>';
        box.firstChild.onclick = () => {
          if (spinning) { spinning = false; return fit(2200); }   // second tap: back to your places
          map.flyTo({ center: map.getCenter(), zoom: 1.3, pitch: 0, bearing: 0, duration: 2200 });
          map.once('moveend', () => { spinning = true; spin(); });
        };
        return box;
      },
      onRemove() {},
    };
  }
  /** The color button: switch between the dark map and a full-color one (remembered on this device). */
  function colorButton() {
    return {
      onAdd() {
        const box = document.createElement('div');
        box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        box.innerHTML = '<button type="button" class="colorbtn" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor"/></svg></button>';
        const b = box.firstChild;
        const show = on => { b.setAttribute('aria-pressed', on); b.title = on ? 'Dark map' : 'Color map'; b.setAttribute('aria-label', b.title); b.classList.toggle('on', on); };
        show(wantColor());
        b.onclick = () => {
          const on = !wantColor();
          try { localStorage.setItem(COLOR_KEY, on ? '1' : '0'); } catch {}
          show(on);
          map.setStyle(on ? STYLES.color : STYLES.dark);   // the globe and glow come back on 'style.load'
        };
        return box;
      },
      onRemove() {},
    };
  }
  /** Owner only: pins are locked so a stray drag can't move them. This button unlocks them. */
  function moveButton() {
    return {
      onAdd() {
        const box = document.createElement('div');
        box.className = 'maplibregl-ctrl maplibregl-ctrl-group';
        box.innerHTML = '<button type="button" class="movebtn" title="Move pins" aria-label="Move pins" aria-pressed="false"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg></button>';
        box.firstChild.onclick = () => setMoving(!moving);
        return box;
      },
      onRemove() {},
    };
  }
  function setMoving(on) {
    moving = on;
    for (const mk of markers.values()) { mk.setDraggable(on); mk.getElement().classList.toggle('movable', on); }
    const b = document.querySelector('.movebtn');
    if (b) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.title = on ? 'Done moving pins' : 'Move pins'; }
    toast(on ? 'Pins unlocked: drag one to fix its spot. Tap the button again when you’re done.' : 'Pins locked');
  }

  /** Put pins back where the map search found them. Uses the saved original spot, or looks the place up again. */
  async function putBack(slugs) {
    let lookup = false;
    for (const k of slugs) {
      const sp = saved(k); if (!sp) continue;
      if (sp.orig) await app.db.doc('places/' + k).set({ name: sp.name, lat: sp.orig.lat, lng: sp.orig.lng, ...(sp.orig.approx ? { approx: true } : {}) });
      else { await app.db.doc('places/' + k).delete(); lookup = true; }
    }
    if (lookup) setTimeout(lookUpMissing, 300);
    toast(slugs.length === 1 ? 'Pin put back' : `Put ${slugs.length} pins back`);
  }

  function spin() {
    if (!spinning || !map || map.getZoom() > 3) { spinning = false; return; }
    const c = map.getCenter();
    map.easeTo({ center: [c.lng - 12, c.lat], duration: 2000, easing: t => t });
    map.once('moveend', spin);
  }

  /** Put a pin on every place that has a saved spot. */
  function draw(refit) {
    if (!map || !window.maplibregl) return;
    const ml = window.maplibregl;
    for (const mk of markers.values()) mk.remove();
    markers.clear();
    for (const pl of placesInUse()) {
      const sp = saved(pl.slug); if (!sp || sp.lat == null) continue;
      const c = pl.photos[0];
      const el = document.createElement('div');
      el.className = 'pin' + (app.editor && moving ? ' movable' : ''); el.title = pl.name;
      el.innerHTML = `<span class="pinimg" style="background-image:url('${esc(src(c.thumb || c.full))}')"></span><b>${pl.photos.length}</b>`;
      const mk = new ml.Marker({ element: el, draggable: app.editor && moving, anchor: 'center' })
        .setLngLat([sp.lng, sp.lat])
        .setPopup(new ml.Popup({ offset: 30, maxWidth: '300px', className: 'ppop', focusAfterOpen: false }).setHTML(popup(pl)))
        .addTo(map);
      if (app.editor) mk.on('dragend', async () => {
        const { lat, lng } = mk.getLngLat();
        const was = saved(pl.slug) || {};
        // remember where the search put it, so "Put back" can undo this
        const orig = was.orig || (was.moved ? null : { lat: was.lat, lng: was.lng, ...(was.approx ? { approx: true } : {}) });
        await app.db.doc('places/' + pl.slug).set({ name: pl.name, lat: +lat.toFixed(5), lng: +lng.toFixed(5), moved: true, ...(orig ? { orig } : {}) });
        toast(`Moved the pin for ${pl.name}`);
      });
      markers.set(pl.slug, mk);
    }
    if (refit) fit(1200);
    missing();
  }

  function popup(pl) {
    const ps = photosAt(pl.slug), href = '#pl-' + encodeURIComponent(pl.slug);
    return `<div class="ppin"><b>${esc(pl.name)}</b><small class="cap mu">${plural(ps.length)}</small>
      <div class="pstrip">${ps.slice(0, 6).map(p => `<a href="${href}" data-open="${esc(p.id)}" title="${esc(titleOf(p))}"><img src="${esc(src(p.thumb || p.full))}" alt=""></a>`).join('')}</div>
      <a class="chip g cap" href="${href}">See all</a>${!app.editor ? '' : saved(pl.slug)?.moved
        ? `<p class="msg">You moved this pin.</p><button type="button" class="chip g cap" data-putback="${esc(pl.slug)}">Put back</button>`
        : '<p class="msg">Wrong spot? Tap the move button on the map, then drag the pin.</p>'}</div>`;
  }

  /** Owner only: list places that couldn't be found, with a way to try again. */
  function missing() {
    const box = $('mapMissing'); if (!box) return;
    const miss = placesInUse().filter(pl => saved(pl.slug)?.missing);
    const near = placesInUse().filter(pl => saved(pl.slug)?.approx);
    const rows = list => list.map(pl => `<div class="mrowx"><span>${esc(pl.name)}</span><button type="button" class="chip g cap" data-retry="${esc(pl.slug)}">Try again</button></div>`).join('');
    const moved = placesInUse().filter(pl => saved(pl.slug)?.moved);
    box.innerHTML = !app.editor ? '' :
      (moved.length ? `<div class="mapmiss"><p class="msg">You’ve moved ${plural(moved.length, 'pin')} by hand. If any ended up in the wrong spot, put ${moved.length === 1 ? 'it' : 'them'} back where the map search found ${moved.length === 1 ? 'it' : 'them'}.</p><button type="button" class="chip g cap" data-putback="*">Put back ${moved.length === 1 ? 'moved pin' : 'all moved pins'}</button></div>` : '') +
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
      if (mk) {
        spinning = false;
        for (const o of markers.values()) if (o.getPopup()?.isOpen()) o.togglePopup();
        map.flyTo({ center: mk.getLngLat(), zoom: Math.max(map.getZoom(), 12), duration: 1600 });
        map.once('moveend', () => { if (!mk.getPopup().isOpen()) mk.togglePopup(); });
      }
      else { location.hash = 'pl-' + encodeURIComponent(row.dataset.place); }
      if (innerWidth < 900) $('map').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const pb = e.target.closest('[data-putback]');
    if (pb) {
      const k = pb.dataset.putback;
      const list = k === '*' ? placesInUse().filter(pl => saved(pl.slug)?.moved).map(pl => pl.slug) : [k];
      for (const o of markers.values()) if (o.getPopup()?.isOpen()) o.togglePopup();
      if (k === '*') ask(`Put ${plural(list.length, 'pin')} back?`, 'They’ll go back to where the map search found them.', 'Put back').then(y => y && putBack(list));
      else putBack(list);
      return;
    }
    const retry = e.target.closest('[data-retry]');
    if (retry) { app.db.doc('places/' + retry.dataset.retry).delete().then(() => setTimeout(lookUpMissing, 300)); retry.disabled = true; return; }
    const a = e.target.closest('.ppin [data-open]');
    if (a) app.openAfter = a.dataset.open;
  });

  return { html, start, draw, photosAt, nameOf, stop: () => { seq++; spinning = false; moving = false; map?.remove(); map = null; markers.clear(); } };
})();

const mapHTML = MAP.html;
const startMap = MAP.start;
const redrawMap = MAP.draw;
const stopMap = MAP.stop;
const placePhotos = MAP.photosAt;
const placeName = MAP.nameOf;
