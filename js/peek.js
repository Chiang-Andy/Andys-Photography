'use strict';
/* Photo previews ("peeks"): a small fan of up to 4 photos.
   - Tags: hover with a mouse and the fan follows the cursor.
   - Years: hover a year and a bigger fan appears in the middle, behind the list.
   - Phones: press and hold a tag or a year to see the fan; let go to hide it
     (holding doesn't open the link, a normal tap still does).
   Anything with data-peek="tag:<slug>" or data-peek="year:<year>" gets a preview. */

const MAX = 4;
const HOLD_MS = 420;   // how long to press on a phone before the preview shows

/** Up to 4 photos spread across the set (first, middle, last…) so the fan shows variety. */
function pick(list) {
  if (list.length <= MAX) return list;
  return Array.from({ length: MAX }, (_, i) => list[Math.round(i * (list.length - 1) / (MAX - 1))]);
}

/** Photos and a label for a data-peek value. */
function lookup(key) {
  const [kind, id] = key.split(':');
  if (kind === 'tag') { const t = allTags().find(x => x.slug === id); return { photos: tagPhotos(id), label: t?.name || id }; }
  if (kind === 'year') return { photos: yearPhotos(id), label: id };
  return { photos: [], label: '' };
}

/** Show the fan. mode 'cursor' = small, next to the pointer; 'center' = big, middle of the screen. */
function show(key, mode, x, y) {
  const { photos, label } = lookup(key);
  const el = $('peek');
  if (!photos.length) return hide();
  const ps = pick(photos), mid = (ps.length - 1) / 2;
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

const modeFor = el => (el.dataset.peek.startsWith('year:') ? 'center' : 'cursor');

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
