'use strict';
/* Search: the magnifying glass in the header (or press "/" on a computer).
   Results show as you type: matching albums, tags and photos. Every word you type has to
   match somewhere in a photo: its title, place, people, tags, notes, albums, camera, or the
   year and month it was taken. "disneyland 2024 night" finds night shots from Disneyland in 2024.
   Pressing Enter, or "See all", opens the results as a reel at #s-<words>. */

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Lower-case, accents removed, so "Café" matches "cafe". */
const fold = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
const words = q => fold(q).split(/[\s,]+/).filter(Boolean);

/** Everything about a photo that search looks at, as one string. */
function haystack(p) {
  const d = p.taken ? new Date(p.taken) : null;
  return fold([
    p.caption, p.place, p.people, p.notes, p.camera, p.settings?.lens, (p.tags || []).join(' '),
    (p.albums || []).map(id => albumById(id)?.name).join(' '),
    d && d.getFullYear(), d && MONTHS[d.getMonth()], isVid(p) ? 'video' : 'photo', p.fav && 'favorite favourite',
  ].filter(Boolean).join(' '));
}

/** Photos matching every word, oldest first. */
function searchPhotos(q) {
  const ws = words(q); if (!ws.length) return [];
  return S.photos.filter(p => { const h = haystack(p); return ws.every(w => h.includes(w)); })
    .sort((a, b) => (a.taken || 0) - (b.taken || 0));
}

/* ---------- the search screen ---------- */
function openSearch(prefill = '') {
  $('search').hidden = false;
  document.body.style.overflow = 'hidden';
  $('sq').value = prefill;
  results();
  setTimeout(() => $('sq').focus(), 30);
}
function closeSearch() {
  if ($('search').hidden) return;
  $('search').hidden = true;
  if ($('lb').hidden && $('menu').hidden) document.body.style.overflow = '';
}
const searchOpen = () => !$('search').hidden;

let t = 0;
function results() {
  const q = $('sq').value.trim(), out = $('sres');
  if (!q) {
    // Before typing: suggest some tags and albums to tap.
    const tags = allTags().slice(0, 12), als = albumsSorted().slice(0, 8);
    out.innerHTML = (tags.length || als.length)
      ? `${tags.length ? `<p class="cap mu">Tags</p>${chipsHTML(tags)}` : ''}${als.length ? `<p class="cap mu">Albums</p><div class="chips">${als.map(a => `<a class="tagb cap" href="#a-${esc(a.id)}">${esc(a.name)}</a>`).join('')}</div>` : ''}`
      : '<p class="mu">Nothing to search yet.</p>';
    return;
  }
  const ws = words(q);
  const photos = searchPhotos(q);
  const als = albumsSorted().filter(a => ws.every(w => fold(a.name + ' ' + (a.desc || '')).includes(w)));
  const tags = allTags().filter(tg => ws.every(w => fold(tg.name).includes(w)));
  const href = '#s-' + encodeURIComponent(q);
  out.innerHTML = [
    als.length && `<p class="cap mu">Albums</p><div class="sal">${als.map(a => { const c = coverOf(a); return `<a class="salb" href="#a-${esc(a.id)}">${c ? `<img src="${esc(src(c.thumb || c.full))}" alt="" loading="lazy">` : '<span></span>'}<span><b>${esc(a.name)}</b><small class="cap mu">${plural(albumPhotos(a.id).length)}</small></span></a>`; }).join('')}</div>`,
    tags.length && `<p class="cap mu">Tags</p>${chipsHTML(tags)}`,
    photos.length
      ? `<div class="shead"><p class="cap mu">${plural(photos.length)}</p><a class="chip g cap" href="${esc(href)}">See all</a></div>
         <div class="sgrid">${photos.slice(0, 60).map(p => `<a class="sph" href="${esc(href)}" data-open="${esc(p.id)}" aria-label="${esc(titleOf(p))}"><img src="${esc(src(p.thumb || p.full))}" alt="" loading="lazy">${isVid(p) ? '<i class="tri" aria-hidden="true"></i>' : ''}</a>`).join('')}</div>`
      : (!als.length && !tags.length && `<p class="mu">Nothing matches “${esc(q)}”.</p>`),
  ].filter(Boolean).join('');
}
$('sq').addEventListener('input', () => { clearTimeout(t); t = setTimeout(results, 120); });
$('sq').addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); return closeSearch(); }
  if (e.key === 'Enter' && $('sq').value.trim()) { e.preventDefault(); location.hash = 's-' + encodeURIComponent($('sq').value.trim()); }
});
// Tapping a photo in the results opens the results page and then that photo.
$('sres').addEventListener('click', e => {
  const a = e.target.closest('[data-open]'); if (a) app.openAfter = a.dataset.open;
});
