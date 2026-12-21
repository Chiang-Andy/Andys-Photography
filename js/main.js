'use strict';
/* Starts the site: reads the address (#albums, #a-123…), draws the right page,
   and handles clicks. Pages:
     #home     cover + reel of every photo (random order)
     #albums   list of albums          #a-<id>    one album's reel
     #tags     every tag               #t-<tag>   photos with that tag
     #years    list of years           #y-<year>  photos from that year
     #favorites  photos you've starred
     #map      a map of the places you've photographed   #pl-<place>  photos from one place
     #about    about you */

const VIEW_KEY = 'photo-site-view';
try { app.vmode = localStorage.getItem(VIEW_KEY) || 'reel'; } catch {}

let lastSig = '';
let prefer = null;   // the album being viewed, if any

/** Work out the page from the address bar. */
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'home';
  if (h === 'latest') return { page: 'favorites' };   // the old Latest page
  if (['home', 'albums', 'favorites', 'years', 'tags', 'about', 'map'].includes(h)) return { page: h };
  if (h.startsWith('pl-')) return { page: 'place', id: h.slice(3) };
  const m = h.match(/^([atys])-(.+)$/);
  if (m) return { page: { a: 'album', t: 'tag', y: 'year', s: 'search' }[m[1]], id: m[2] };
  return { page: 'home' };
}

/** Draw the page. Called on load, when data changes, and when the address changes.
    Pass 'top' to start a reel at its first photo. */
function render(opt) {
  const r = route(), s = site();
  $('brand').textContent = s.title;
  document.querySelectorAll('#nav [data-r]').forEach(a => a.toggleAttribute('aria-current', a.dataset.r === r.page));

  // Skip redrawing if nothing that matters has changed.
  const sig = JSON.stringify([r, app.vmode, app.editor, S.loaded, S.site, S.albums, S.posts,
    S.photos.map(p => [p.id, p.caption, p.albums, p.taken, p.tags, p.place, p.people, p.notes, p.fav])]);
  if (sig === lastSig && !opt) { if (r.page === 'map') redrawMap(false); return; }
  const openId = app.lbIndex >= 0 ? app.current[app.lbIndex]?.id : null;
  lastSig = sig;

  let html, mode = 'page', items = [], title = s.title, hl = s.tagline, hlHTML = null;
  prefer = null;

  // Pages that show a set of photos (as a reel or a grid).
  const collection = (name, sub, list, emptyMsg) => {
    items = list; title = name;
    if (!items.length) { mode = 'empty'; return emptyHTML(name, S.loaded ? emptyMsg : 'Loading…', app.editor && S.loaded && r.page === 'album'); }
    if (app.vmode === 'grid') { mode = 'grid'; return gridHTML(name, sub); }
    mode = 'reel'; return reelHTML(items, reelHead(name, sub));
  };

  switch (r.page) {
    case 'home': {
      items = shuffled();
      if (!items.length) {
        html = coverHTML([]) + `<div class="page" style="text-align:center;padding-top:0">${!S.loaded ? '<p class="mu">Loading photos…</p>' : app.editor ? '<p class="mu">Your gallery is empty.</p><button class="chip cap" data-act="add">＋ Add photos</button>' : '<p class="mu">Photos are coming soon.</p>'}</div>`;
      } else if (app.vmode === 'grid') { mode = 'grid'; html = coverHTML(items) + gridHTML('Index'); }
      else { mode = 'reel'; html = coverHTML(items) + reelHTML(items); }
      break;
    }
    case 'album': {
      const a = albumById(r.id);
      if (!a) { mode = 'empty'; html = emptyHTML(S.loaded ? 'Not found' : 'Loading', S.loaded ? 'This album doesn’t exist anymore.' : ''); break; }
      prefer = a.id; hlHTML = `${esc(a.name)}${a.desc ? `<small>${esc(a.desc)}</small>` : ''}`;
      html = collection(a.name, a.desc, albumPhotos(a.id), app.editor ? 'No photos in this album yet. Add some.' : 'No photos here yet.');
      break;
    }
    case 'tag': {
      const t = allTags().find(x => x.slug === r.id);
      hl = 'Tag';
      html = collection(t?.name || r.id, t ? plural(t.count) + ' across all albums' : '', tagPhotos(r.id), 'No photos have this tag.');
      break;
    }
    case 'search': {
      hl = 'Search';
      const found = searchPhotos(r.id);
      html = collection(`“${r.id}”`, `${plural(found.length)} found`, found, 'Nothing matches. Try fewer or different words.');
      break;
    }
    case 'map': title = 'Map'; html = mapHTML(); break;
    case 'place': {
      hl = 'Place';
      html = collection(placeName(r.id), '', placePhotos(r.id), 'No photos from this place.');
      break;
    }
    case 'favorites': {
      const favs = favPhotos();
      html = collection('Favorites', favs.length ? `Personal picks · ${plural(favs.length)}` : '', favs,
        app.editor ? 'No favorites yet. Open a photo and tap the star to add it here.' : 'No favorites yet.');
      break;
    }
    case 'year':
      hl = 'Through the years';
      html = collection(r.id, '', yearPhotos(r.id), 'No photos from this year.');
      break;
    case 'albums': title = 'Albums'; html = albumsHTML(); break;
    case 'tags': title = 'Tags'; html = tagsHTML(); break;
    case 'years': title = 'Years'; html = yearsHTML(); break;
    case 'about': title = 'About'; html = aboutHTML(); break;
  }

  document.title = title === s.title ? s.title : `${title} · ${s.title}`;
  $('hl').innerHTML = hlHTML ?? esc(hl);
  $('main').innerHTML = html;
  app.current = items;
  document.body.dataset.mode = mode;
  document.documentElement.classList.toggle('snap', mode === 'reel');
  $('ov').hidden = mode !== 'reel';
  if (mode === 'reel') { $('lst').innerHTML = listHTML(items, prefer); startReel(prefer, opt === 'top'); }
  if (mode === 'grid') { layoutGrids(prefer); refreshSelect(); }
  if (r.page === 'map') startMap();
  bottomBar(r, mode);

  // First time the owner is signed in with photos: make the link preview picture.
  if (app.editor && S.loaded && !app.previewChecked) { app.previewChecked = true; setTimeout(previewIfMissing, 1500); }

  // Opened from a search result: show that photo straight away.
  if (app.openAfter) {
    const i = items.findIndex(p => p.id === app.openAfter); app.openAfter = null;
    if (i >= 0) setTimeout(() => openViewer(i, prefer), 0);
  }

  // Keep the viewer open on the same photo after a save.
  if (openId) {
    const i = items.findIndex(p => p.id === openId);
    if (i >= 0) { app.lbIndex = i; showViewer(); } else closeViewer({ jump: false });
  }
}
app.render = render;

/** Buttons at the bottom right, and the counter at the bottom left. */
function bottomBar(r, mode) {
  const b = [], btn = (act, label, solid) => `<button class="chip${solid ? '' : ' g'} cap" data-act="${act}">${label}</button>`;
  const photoPage = ['home', 'album', 'tag', 'year', 'search', 'favorites', 'place'].includes(r.page);
  if (r.page === 'home' && S.photos.length > 1) b.push(btn('shuffle', '↻ Shuffle'));
  if (photoPage && app.current.length > 1) b.push(btn('slideshow', '<i class="tri" aria-hidden="true"></i>Slideshow'));
  if (photoPage && app.current.length) b.push(btn('view', app.vmode === 'grid' ? 'Reel view' : 'Grid view'));
  if (app.editor && photoPage && app.current.length) b.push(btn('select', 'Select'));
  if (app.editor && r.page === 'album' && albumById(r.id)) b.push(btn('editAlbum', 'Edit album'));
  if (app.editor) b.push(btn('usage', 'Storage'), btn('site', 'Site'), btn('add', '＋ Add photos', true));
  else b.push(btn('connect', 'Owner'));
  // Listed bottom-up, so the first item sits right above the ☰ button and appears first.
  $('bbR').innerHTML = b.reverse().map((h, k) => h.replace('<button ', `<button style="--k:${b.length - 1 - k}" `)).join('');
  if (mode !== 'reel') {
    const counts = { albums: plural(S.albums.length, 'album'), tags: plural(allTags().length, 'tag'), about: '', years: '' };
    $('cnt').textContent = r.page in counts ? counts[r.page] : app.current.length ? plural(app.current.length) : '';
  }
}

/* ---------- clicks ---------- */
/** Open or close the ☰ options. */
function setOptions(open) {
  $('bb').classList.toggle('open', open);
  $('bbT').setAttribute('aria-expanded', open);
  $('bbT').setAttribute('aria-label', open ? 'Close options' : 'Options');
}

document.addEventListener('click', e => {
  const t = e.target;
  // Any click other than on the ☰ button closes the options (after doing what was clicked).
  if ($('bb').classList.contains('open') && !t.closest('#bbT')) setOptions(false);
  // Links inside the menu close it even when they point at the page you're already on.
  if (t.closest('#menu a[href^="#"]')) { closeMenu(); return; }
  // A search result pointing at the page you're already on: close search and redraw.
  const sl = t.closest('#sres a[href]');
  if (sl && sl.getAttribute('href') === location.hash) { e.preventDefault(); closeSearch(); return render('top'); }
  const tile = t.closest('.tile');
  if (tile) return app.selecting ? toggleSelect(tile.dataset.id) : openViewer(+tile.dataset.i, prefer);
  const fig = t.closest('.ri'); if (fig) { const i = +fig.dataset.i; return i === active ? openViewer(i, prefer) : goTo(i); }
  const li = t.closest('#lst li'); if (li) { const i = +li.dataset.i; return i === active ? openViewer(i, prefer) : goTo(i); }
  if (t.closest('#bt')) return openViewer(active, prefer);

  const el = t.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, r = route();
  switch (act) {
    case 'bbToggle': return setOptions(!$('bb').classList.contains('open'));
    case 'menu': return openMenu(r.page);
    case 'menuClose': return closeMenu();
    case 'search': closeMenu(); return openSearch();
    case 'searchClose': return closeSearch();
    case 'shuffle': shuffle(); scrollTo(0, 0); return render('top');
    case 'view':
      app.vmode = app.vmode === 'grid' ? 'reel' : 'grid';
      try { localStorage.setItem(VIEW_KEY, app.vmode); } catch {}
      scrollTo(0, 0); return render('top');
    case 'add': return uploadDialog(null, r.page === 'album' ? r.id : null);
    case 'connect': closeMenu(); return connectDialog();
    case 'site': return siteDialog();
    case 'usage': return usageDialog();
    case 'select': return startSelect();
    case 'slideshow': return startSlideshow(app.current, document.body.dataset.mode === 'reel' ? Math.max(active, 0) : 0, prefer);
    case 'newAlbum': closeMenu(); return albumDialog();
    case 'editAlbum': return albumDialog(albumById(r.id));
  }
});

addEventListener('hashchange', () => {
  setOptions(false);
  stopSlideshow();
  stopSelect(false);
  stopMap();
  closeMenu();
  closeSearch();
  closeViewer({ jump: false });
  scrollTo(0, 0);
  render('top');
});

addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === 'Escape' && $('bb').classList.contains('open')) return setOptions(false);
  if (e.key === 'Escape' && menuOpen()) return closeMenu();
  if (e.key === 'Escape' && searchOpen()) return closeSearch();
  if (slideshowOn()) return;
  if (e.key === '/' && !searchOpen() && $('lb').hidden) { e.preventDefault(); return openSearch(); }
  if (!$('lb').hidden || menuOpen() || searchOpen() || slideshowOn() || document.body.dataset.mode !== 'reel') return;
  if (e.key === 'ArrowDown' || e.key === 'j') { e.preventDefault(); goTo(active + 1); }
  else if (e.key === 'ArrowUp' || e.key === 'k') { e.preventDefault(); goTo(active - 1); }
  else if (e.key === 'Enter' && document.activeElement === document.body) openViewer(active, prefer);
});

let rz = 0;
addEventListener('resize', () => {
  clearTimeout(rz);
  rz = setTimeout(() => {
    if (document.body.dataset.mode === 'reel') { measure(); setActive(nearest(), true); }
    else layoutGrids(prefer);
  }, 120);
});

/* ---------- start ---------- */
render(true);
initStorage();
