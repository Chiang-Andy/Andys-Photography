'use strict';
/* The full-screen photo view: the photo (optionally in a print border), a stacked caption
   (title, place, people, date, camera), tags, notes, owner editing and giscus comments. */

let viewPrefer = null;   // album the viewer was opened from
let gTimer = 0;

function openViewer(i, albumId) {
  viewPrefer = albumId || null;
  app.lbIndex = i;
  $('lb').hidden = false;
  document.body.style.overflow = 'hidden';
  showViewer();
  $('lbClose').focus();
}

function closeViewer({ jump = true } = {}) {
  if ($('lb').hidden) return;
  stopVideo();
  $('lb').hidden = true;
  document.body.style.overflow = '';
  if (jump && app.lbIndex >= 0) goTo(app.lbIndex, false);   // land back on the same photo in the reel
  app.lbIndex = -1;
  $('giscus').innerHTML = ''; $('giscus').dataset.term = '';
}

function stopVideo() { const v = $('lbVid'); v.pause(); v.removeAttribute('src'); v.dataset.src = ''; v.load(); }

/** Draw the open photo. Also called after data changes, to refresh it. */
/** "f/2.8 · 1/250s · ISO 400 · 26mm (35mm equiv.)" from what the photo recorded. */
function settingsLine(p) {
  const s = p.settings || {};
  const mm = s.mm ? `${s.mm}mm${s.mm35 && Math.abs(s.mm35 - s.mm) > 2 ? ` (${s.mm35}mm equiv.)` : ''}` : '';
  return [s.f && `f/${s.f}`, s.s && `${s.s}s`, s.iso && `ISO ${s.iso}`, mm].filter(Boolean).join(' · ');
}

function showViewer() {
  const p = app.current[app.lbIndex]; if (!p) return closeViewer();
  const s = site();
  const img = $('lbImg'), vid = $('lbVid'), file = src(p.full);
  // Owner: the switch sets the site-wide default. Visitors: it changes only their own view (remembered in their browser).
  const pr = app.editor ? !!s.print : printFor(s);
  $('lb').classList.toggle('print', pr);
  $('lbPrintWrap').hidden = false;
  $('lbPrint').checked = pr;
  img.hidden = isVid(p); vid.hidden = !isVid(p);
  if (isVid(p)) {
    if (vid.dataset.src !== file) { vid.dataset.src = file; vid.poster = src(p.thumb); vid.src = file; vid.play().catch(() => {}); }
  } else {
    stopVideo();
    if (img.dataset.src !== file) { img.classList.remove('ld'); img.dataset.src = file; img.src = file; fadeIn(img); }
  }
  img.alt = p.caption || '';
  const n = app.current.length, num = `${pad2(app.lbIndex + 1)} / ${pad2(n)}`;
  $('lbStrip').innerHTML = `<span>${esc(titleOf(p, viewPrefer))}</span><span>${num}</span>`;
  $('lbCount').textContent = num;
  $('lbTitle').textContent = titleOf(p, viewPrefer);
  // Star: the owner can toggle it; visitors only see it on favorited photos.
  $('lb').classList.toggle('mono', !!app.mono);
  $('lbMono').classList.toggle('on', !!app.mono); $('lbMono').setAttribute('aria-pressed', !!app.mono);
  const star = $('lbStar');
  star.hidden = !app.editor && !p.fav;
  star.disabled = !app.editor;
  star.classList.toggle('on', !!p.fav);
  star.setAttribute('aria-pressed', !!p.fav);
  star.setAttribute('aria-label', !app.editor ? 'A favorite' : p.fav ? 'Remove from favorites' : 'Add to favorites');
  star.title = !app.editor ? 'Favorite' : p.fav ? 'Remove from favorites (F)' : 'Add to favorites (F)';

  // Stacked caption, like Ross Halfin's: place, people, date, camera, albums.
  const albums = (p.albums || []).map(albumById).filter(Boolean);
  $('lbStack').innerHTML = [
    p.place && `<a href="#pl-${esc(encodeURIComponent(slug(p.place.trim())))}">${esc(p.place)}</a>`,
    p.people && `<span>With ${esc(p.people)}</span>`,
    p.taken && `<span class="mu">${fmtDate(p.taken)}</span>`,
    p.camera && `<span class="mu">${esc(p.camera)}</span>`,
    settingsLine(p) && `<span class="mu">${esc(settingsLine(p))}</span>`,
    p.settings?.lens && `<span class="mu">${esc(p.settings.lens)}</span>`,
    albums.length && `<span>${albums.map(a => `<a href="#a-${esc(a.id)}">${esc(a.name)}</a>`).join(' · ')}</span>`,
  ].filter(Boolean).join('');
  $('lbTags').innerHTML = (p.tags || []).map(t => `<a class="tagb cap" href="#t-${esc(slug(t))}" data-peek="tag:${esc(slug(t))}">${esc(t)}</a>`).join('');
  $('lbNotes').textContent = p.notes || ''; $('lbNotes').hidden = !p.notes;

  // Owner fields (don't overwrite one that's being typed in).
  $('lbEdit').hidden = !app.editor;
  const fill = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v || ''; };
  fill('lbCapIn', p.caption); fill('lbPlace', p.place); fill('lbPeople', p.people);
  fill('lbTagsIn', (p.tags || []).join(', ')); fill('lbNotesIn', p.notes);
  $('lbDate').value = p.taken ? isoDay(p.taken) : '';
  $('lbCover').hidden = !viewPrefer;

  const next = app.current[app.lbIndex + 1];
  if (next && !isVid(next)) new Image().src = src(next.full);   // preload the next photo
  comments(p, s.giscus);
}

/* giscus comments: one discussion thread per photo, stored in your repo. */
function comments(p, g) {
  const on = !!(g.repo && g.repoId && g.category && g.categoryId);
  $('lbCmts').hidden = !on && !app.editor;
  $('lbCmtHint').hidden = on;
  $('lbCmtHint').textContent = 'Comments are off. Turn them on under Site → Comments.';
  const box = $('giscus'), term = 'photo-' + p.id;
  if (!on) { box.innerHTML = ''; box.dataset.term = ''; return; }
  if (box.dataset.term === term) return;
  box.dataset.term = term; box.innerHTML = '';
  clearTimeout(gTimer);
  gTimer = setTimeout(() => {   // wait a moment so flicking through photos doesn't load every thread
    const sc = document.createElement('script');
    sc.src = 'https://giscus.app/client.js'; sc.async = true; sc.crossOrigin = 'anonymous';
    Object.entries({ repo: g.repo, 'repo-id': g.repoId, category: g.category, 'category-id': g.categoryId, mapping: 'specific', term, strict: '1', 'reactions-enabled': '1', 'emit-metadata': '0', 'input-position': 'top', theme: 'transparent_dark', lang: 'en', loading: 'lazy' })
      .forEach(([k, v]) => sc.setAttribute('data-' + k, v));
    box.appendChild(sc);
  }, 350);
}

/* ---------- moving between photos ---------- */
const step = d => { const n = app.current.length; if (!n) return; app.lbIndex = (app.lbIndex + d + n) % n; showViewer(); };
$('lbClose').onclick = () => closeViewer();
$('lbPrev').onclick = () => step(-1);
$('lbNext').onclick = () => step(1);
$('lbStage').addEventListener('click', e => { if (e.target === $('lbStage')) closeViewer(); });
addEventListener('keydown', e => {
  if ($('lb').hidden || document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'Escape') closeViewer();
  else if ((e.key === 'f' || e.key === 'F') && app.editor) toggleFav();
  else if (e.key === 'b' || e.key === 'B') toggleMono();
});
let tx = null, ty = 0;   // swipe left/right on phones
$('lbStage').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
$('lbStage').addEventListener('touchend', e => {
  if (tx === null) return;
  const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
});

/* ---------- owner editing ---------- */
async function save(fields, msg) {
  const p = app.current[app.lbIndex]; if (!p || !app.db) return;
  try { await app.db.doc('photos/' + p.id).update(fields); if (msg) toast(msg); } catch { toast('Couldn’t save'); }
}
/** Save a text field when it changes (on leaving the box). */
const field = (id, key, label, clean = v => v.trim()) => {
  $(id).addEventListener('change', () => {
    const p = app.current[app.lbIndex]; if (!p) return;
    const v = clean($(id).value);
    if (JSON.stringify(v) !== JSON.stringify(p[key] ?? (Array.isArray(v) ? [] : ''))) save({ [key]: v }, label + ' saved');
  });
};
field('lbCapIn', 'caption', 'Title');
field('lbPlace', 'place', 'Place');
field('lbPeople', 'people', 'People');
field('lbNotesIn', 'notes', 'Notes');
field('lbTagsIn', 'tags', 'Tags', parseTags);
for (const id of ['lbCapIn', 'lbPlace', 'lbPeople', 'lbTagsIn'])
  $(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } });
$('lbDate').addEventListener('change', () => { const v = $('lbDate').value; if (v) save({ taken: fromDay(v) }, 'Date saved'); });

// White print border switch. For the owner it changes the site-wide setting (the same one as in Site);
// for visitors it only changes how photos look to them, and their browser remembers it.
const PRINT_KEY = 'photo-site-print';
function printFor(s) {
  try { const v = localStorage.getItem(PRINT_KEY); if (v === '1' || v === '0') return v === '1'; } catch {}
  return !!s.print;
}
$('lbPrint').addEventListener('change', async () => {
  const on = $('lbPrint').checked;
  if (!app.editor) {
    try { localStorage.setItem(PRINT_KEY, on ? '1' : '0'); } catch {}
    $('lb').classList.toggle('print', on);
    return;
  }
  if (!app.db) return;
  try { await app.db.doc('site/settings').set({ ...S.site, print: on }); toast(on ? 'Print border on' : 'Print border off'); }
  catch { toast('Couldn’t save'); }
});

/* Favorite star (owner): fills in when the photo is a favorite. */
async function toggleFav() {
  const p = app.current[app.lbIndex]; if (!p || !app.editor) return;
  const on = !p.fav;
  $('lbStar').classList.toggle('on', on);
  $('lbStar').classList.remove('pop'); void $('lbStar').offsetWidth; $('lbStar').classList.add('pop');
  await save(on ? { fav: true, favAt: Date.now() } : { fav: false }, on ? 'Added to Favorites' : 'Removed from Favorites');
}
$('lbStar').onclick = toggleFav;

/** Black & white: a look for the photo view only. It stays on as you move between photos until you turn it off. */
function toggleMono() {
  app.mono = !app.mono;
  $('lb').classList.toggle('mono', app.mono);
  $('lbMono').classList.toggle('on', app.mono);
  $('lbMono').setAttribute('aria-pressed', app.mono);
}
$('lbMono').onclick = toggleMono;

$('lbCover').onclick = async () => {
  const p = app.current[app.lbIndex]; if (!p || !viewPrefer) return;
  try { await app.db.doc('albums/' + viewPrefer).update({ cover: p.id }); toast('Album cover updated'); } catch { toast('Couldn’t set the cover'); }
};
$('lbDel').onclick = async () => {
  const p = app.current[app.lbIndex]; if (!p) return;
  if (!await ask('Delete this photo?', 'It will be removed from every album and from your site. This can’t be undone.')) return;
  try {
    await app.db.doc('photos/' + p.id).delete();
    for (const id of [p.full, p.thumb]) if (id) app.assets?.delete(id).catch(() => {});
    toast('Deleted');
  } catch { toast('Couldn’t delete it'); }
};
$('lbAlbums').onclick = () => {
  const p = app.current[app.lbIndex]; if (!p) return;
  const als = albumsSorted();
  $('pickList').innerHTML = als.length
    ? als.map(a => `<label><input type="checkbox" value="${esc(a.id)}"${(p.albums || []).includes(a.id) ? ' checked' : ''}>${esc(a.name)}</label>`).join('')
    : '<p class="msg">No albums yet. Create one on the Albums page first.</p>';
  const d = $('pickDlg'); d.returnValue = ''; d.showModal();
  d.addEventListener('close', () => {
    if (d.returnValue === 'ok') save({ albums: [...$('pickList').querySelectorAll('input:checked')].map(i => i.value) }, 'Albums updated');
  }, { once: true });
};
