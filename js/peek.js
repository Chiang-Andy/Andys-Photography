'use strict';
/* Photo previews ("peeks"): a small fan of up to 4 photos.
   - Tags: hover with a mouse and the fan follows the cursor.
   - Albums and years: hover one and a bigger fan appears in the middle of the page, in front
     of the dividing lines but behind the names, so the names stay readable.
   - Phones: press and hold a tag or a year to see the fan; let go to hide it
     (holding doesn't open the link, a normal tap still does).
   Anything with data-peek="tag:<slug>", "album:<id>" or "year:<year>" gets a preview. */

const MAX = 4;
const HOLD_MS = 420;   // how long to press on a phone before the preview shows

/** Up to n photos spread across the set (first, middle, last…) so the fan shows variety. */
function pick(list, n = MAX) {
  if (list.length <= n) return list;
  if (n === 1) return [list[0]];
  return Array.from({ length: n }, (_, i) => list[Math.round(i * (list.length - 1) / (n - 1))]);
}

/** Photos and a label for a data-peek value. */
function lookup(key) {
  const [kind, id] = key.split(':');
  if (kind === 'tag') { const t = allTags().find(x => x.slug === id); return { photos: tagPhotos(id), label: t?.name || id }; }
  if (kind === 'year') return { photos: yearPhotos(id), label: id };
  if (kind === 'album') {
    const a = albumById(id), all = a ? albumPhotos(id) : [], c = a && coverOf(a);
    // The album cover goes on top of the fan (drawn last), with others from the album behind it.
    const fan = c ? [...pick(all.filter(p => p.id !== c.id), MAX - 1), c] : pick(all);
    return { photos: all, fan, label: a?.name || '' };
  }
  return { photos: [], label: '' };
}

/** Show the fan. mode 'cursor' = small, next to the pointer; 'center' = big, middle of the screen. */
function show(key, mode, x, y) {
  const { photos, fan, label } = lookup(key);
  const el = $('peek');
  if (!photos.length) return hide();
  // Inside the + menu the fan has to live in the menu, or the menu would cover it.
  const home = !$('menu').hidden ? $('menu') : document.body;
  if (el.parentNode !== home) home.appendChild(el);
  const ps = fan || pick(photos), mid = (ps.length - 1) / 2;
  el.className = 'peek ' + mode;
  el.innerHTML = ps.map((p, i) => {
    const off = i - mid;
    return `<img src="${esc(src(p.thumb || p.full))}" alt="" style="--x:${off * 30}%;--y:${Math.abs(off) * 5}%;--r:${off * 6}deg;--k:${i}">`;
  }).join('') + `<span class="pk-l cap">${esc(label)} · ${plural(photos.length)}</span>`;
  el.hidden = false;
  el.style.left = el.style.top = '';   // the big fan is centred by the stylesheet
  if (mode === 'cursor') place(x, y);
  requestAnimationFrame(() => el.classList.add('on'));
}
function hide() { const el = $('peek'); el.classList.remove('on'); el.hidden = true; el.innerHTML = ''; }

/** Keep the small fan beside the cursor without going off screen. */
function place(x, y) {
  const el = $('peek'), w = el.offsetWidth || 150, h = el.offsetHeight || 190;
  const n = el.querySelectorAll('img').length, spread = w * .3 * (n - 1) / 2;   // the fan reaches past the box
  const gap = 24 + spread;
  let left = x + gap; if (left + w + spread > innerWidth - 8) left = x - w - gap;
  const top = Math.max(8, Math.min(innerHeight - h - 8, y - h / 2));
  el.style.left = Math.max(8, left) + 'px'; el.style.top = top + 'px';
}

const modeFor = el => (/^(year|album):/.test(el.dataset.peek) ? 'center' : 'cursor');

/* ---------- mouse ---------- */
let current = null;
document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse') return;
  const el = e.target.closest?.('[data-peek]');
  if (el === current) return;
  current = el;
  if (el) show(el.dataset.peek, modeFor(el), e.clientX, e.clientY); else hide();
});
document.addEventListener('pointermove', e => {
  if (e.pointerType === 'mouse' && current && modeFor(current) === 'cursor') place(e.clientX, e.clientY);
});
addEventListener('hashchange', () => { current = null; hide(); });
addEventListener('scroll', () => { if (current && modeFor(current) === 'cursor') { current = null; hide(); } }, { passive: true });

/* ---------- touch: press and hold ---------- */
let timer = 0, held = false, sx = 0, sy = 0;
document.addEventListener('touchstart', e => {
  const el = e.target.closest?.('[data-peek]'); if (!el) return;
  held = false; sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  clearTimeout(timer);
  timer = setTimeout(() => { held = true; show(el.dataset.peek, 'center'); }, HOLD_MS);
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!timer && !held) return;
  const t = e.touches[0];
  if (Math.hypot(t.clientX - sx, t.clientY - sy) > 10) { clearTimeout(timer); timer = 0; if (held) { held = false; hide(); } }
}, { passive: true });
const endTouch = () => { clearTimeout(timer); timer = 0; if (held) setTimeout(hide, 120); };
document.addEventListener('touchend', endTouch);
document.addEventListener('touchcancel', endTouch);
// After a hold, swallow the tap that follows so the link doesn't open.
document.addEventListener('click', e => {
  if (held && e.target.closest?.('[data-peek]')) { e.preventDefault(); e.stopPropagation(); held = false; }
}, true);
// Stop the phone's own long-press menu ("Open in new tab…") on these links.
document.addEventListener('contextmenu', e => { if (e.target.closest?.('[data-peek]') && matchMedia('(pointer: coarse)').matches) e.preventDefault(); });
