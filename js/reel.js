'use strict';
/* The scrolling reel: works out which photo is in the middle, lights up its row in the
   side list, shows its big title, plays it if it's a video, and moves the cover columns. */

let centers = [];      // the vertical middle of each photo on the page
let active = -1;
let reelPrefer = null;     // album to prefer when naming a photo's album (when inside an album)

/** Call after the reel is drawn or the window changes size. */
function measure(albumId) {
  if (albumId !== undefined) reelPrefer = albumId;
  centers = [...document.querySelectorAll('.ri')].map(f => f.offsetTop + f.offsetHeight / 2);
}

/** Which photo is closest to the middle of the screen. */
function nearest() {
  const c = scrollY + innerHeight / 2; let best = 0, bd = Infinity;
  for (let i = 0; i < centers.length; i++) { const d = Math.abs(centers[i] - c); if (d < bd) { bd = d; best = i; } else if (centers[i] > c) break; }
  return best;
}

/** Make photo i the current one. */
function setActive(i, force) {
  if (i === active && !force) return;
  const prev = active; active = i;
  const figs = document.querySelectorAll('.ri');
  figs[prev]?.classList.remove('on'); figs[prev]?.querySelector('video')?.pause();
  figs[i]?.classList.add('on'); figs[i]?.querySelector('video')?.play().catch(() => {});
  // Slide the side list so the current row sits in the middle, fading rows further away.
  document.querySelectorAll('#lst li').forEach((li, k) => {
    const d = k - i, a = Math.abs(d);
    li.style.setProperty('--d', d);
    li.style.setProperty('--o', a === 0 ? 1 : Math.max(0, .5 - a * .06));
    li.classList.toggle('on', a === 0); li.classList.toggle('far', a > 8);
  });
  pin();
  const p = app.current[i]; if (!p) return;
  $('btT').innerHTML = letters(titleOf(p, reelPrefer));
  const meta = [p.place || albumName(p, reelPrefer), yearOf(p)].filter(Boolean).join(' / ');
  $('btS').textContent = meta;
  $('mrow').innerHTML = `<span><i class="tri" aria-hidden="true"></i>${pad2(i + 1)} / ${pad2(app.current.length)}</span><span>${esc(meta)}</span>`;
  $('cnt').textContent = `${pad2(i + 1)} / ${pad2(app.current.length)}`;
}

/** Scroll so photo i is in the middle. */
function goTo(i, smooth = true) {
  if (document.body.dataset.mode !== 'reel' || !centers.length) return;
  i = Math.max(0, Math.min(centers.length - 1, i));
  scrollTo({ top: centers[i] - innerHeight / 2, behavior: smooth && !calm() ? 'smooth' : 'auto' });
}

/** Show the side list and title only once the reel reaches the middle (not over the cover). */
function overlayState() {
  const ov = $('ov'); if (!centers.length) return;
  const off = centers[0] - (scrollY + innerHeight / 2) > innerHeight * .15;
  ov.classList.toggle('off', off);
  $('cnt').style.visibility = off ? 'hidden' : '';
}

/** Cover columns drift up at different speeds (ViV-style parallax). */
function parallax() {
  const cover = $('cover'); if (!cover || calm()) return;
  if (scrollY > cover.offsetHeight * 1.2) return;
  for (const t of cover.querySelectorAll('.ct')) t.style.transform = `translate3d(0, ${-scrollY * +t.dataset.sp}px, 0)`;
}

/** Pin the title under the current photo and the phone counter row above it, using where the
    photo actually is on screen (not the middle of the screen, which moves when a phone's
    address bar grows or shrinks). offsetTop/offsetHeight ignore the zoom-in animation. */
function pin() {
  const m = document.querySelector('.ri.on img, .ri.on video'); if (!m) return;
  let y = 0, el = m;
  while (el) { y += el.offsetTop; el = el.offsetParent; }
  const top = y - scrollY, ov = $('ov');
  ov.style.setProperty('--ptop', top + 'px');
  ov.style.setProperty('--pbot', top + m.offsetHeight + 'px');
}
// Re-pin when the screen size changes (rotating, or the phone's address bar collapsing)
// and when the current photo finishes loading.
addEventListener('resize', () => requestAnimationFrame(pin));
window.visualViewport?.addEventListener('resize', () => requestAnimationFrame(pin));
document.addEventListener('load', e => { if (e.target.closest?.('.ri.on')) pin(); }, true);

let raf = 0;
function onScroll() {
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    parallax();
    if (document.body.dataset.mode === 'reel') { setActive(nearest()); overlayState(); pin(); }
  });
}
addEventListener('scroll', onScroll, { passive: true });

/** Called by main.js after drawing a reel. */
function startReel(albumId, toTop) {
  measure(albumId);
  const keep = Math.min(Math.max(active, 0), app.current.length - 1);
  active = -1;
  setActive(toTop ? 0 : (scrollY > 0 ? nearest() : keep), true);
  overlayState();
  pin();
}
