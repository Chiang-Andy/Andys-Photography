'use strict';
/* Slideshow: ☰ → ▶ Slideshow on any page of photos.
   Full screen, slow crossfades with a gentle zoom, a progress line, and the title in the corner.
   Tap / Space pauses, arrows or swiping skip, Esc or ✕ closes. Videos play through before moving on.
   The controls fade away when you're not moving the mouse or touching the screen. */

// Everything is kept inside this one block so its names don't clash with the other files.
const SS = (() => {
  const PHOTO_MS = 5500;    // how long each photo stays
  const VIDEO_MAX = 30000;  // longest a video is shown before moving on

  let list = [], i = 0, playing = true, timer = 0, startedAt = 0, remaining = PHOTO_MS, slideMs = PHOTO_MS, front = 'ssA';
  let prefer = null, idleT = 0;

  function start(items, startAt = 0, albumId = null) {
    if (!items.length) return;
    list = items; i = Math.max(0, Math.min(startAt, items.length - 1)); prefer = albumId; playing = true;
    $('ss').hidden = false; document.body.style.overflow = 'hidden';
    $('ssA').innerHTML = $('ssB').innerHTML = ''; $('ssA').className = $('ssB').className = 'ss-layer';
    $('ss').requestFullscreen?.().catch(() => {});   // full screen where the browser allows it (not on iPhone)
    setPlayIcon(); wake(); show(0);
  }

  function stop() {
    if ($('ss').hidden) return;
    clearTimeout(timer); clearTimeout(idleT);
    $('ss').querySelectorAll('video').forEach(v => v.pause());
    $('ss').hidden = true; $('ssA').innerHTML = $('ssB').innerHTML = '';
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    if ($('lb').hidden) document.body.style.overflow = '';
  }
  const isOn = () => !$('ss').hidden;

  /** Show photo i, crossfading from the current one. dir: 0 first, 1 forward, -1 back. */
  function show(dir) {
    clearTimeout(timer);
    const p = list[i]; if (!p) return;
    const back = front === 'ssA' ? 'ssB' : 'ssA';
    const layer = $(back);
    layer.innerHTML = isVid(p)
      ? `<video src="${esc(src(p.full))}" poster="${esc(src(p.thumb))}" muted playsinline autoplay></video>`
      : `<img src="${esc(src(p.full))}" alt="${esc(p.caption)}">`;
    const media = layer.firstElementChild;
    const go = () => {
      $(front).classList.remove('on');
      $(front).querySelectorAll('video').forEach(v => v.pause());
      layer.classList.add('on'); front = back;
      $('ssCount').textContent = `${pad2(i + 1)} / ${pad2(list.length)}`;
      $('ssTitle').textContent = titleOf(p, prefer);
      $('ssMeta').textContent = [p.place || albumName(p, prefer), yearOf(p)].filter(Boolean).join(' / ');
      slideMs = PHOTO_MS;
      if (isVid(p)) {
        media.play?.().catch(() => {});
        const d = media.duration;
        slideMs = d && isFinite(d) ? Math.min(d * 1000 + 300, VIDEO_MAX) : 12000;
        media.onended = () => { if (playing) next(); };
      }
      remaining = slideMs; startProgress(); schedule();
      // Load the next photo ahead of time so it fades in without a gap.
      const n = list[(i + 1) % list.length]; if (n && !isVid(n)) new Image().src = src(n.full);
    };
    if (media.tagName === 'IMG') { if (media.complete && media.naturalWidth) go(); else { media.onload = go; media.onerror = go; } }
    else { media.onloadedmetadata = go; media.onerror = go; setTimeout(() => { if (!layer.classList.contains('on')) go(); }, 4000); }
  }

  function schedule() {
    clearTimeout(timer);
    if (!playing) return;
    startedAt = performance.now();
    timer = setTimeout(next, remaining);
  }
  function startProgress() {
    const bar = $('ssProg');
    bar.style.animation = 'none'; void bar.offsetWidth;
    bar.style.animation = `ssprog ${slideMs}ms linear forwards`;
    bar.style.animationPlayState = playing ? 'running' : 'paused';
  }
  const next = () => { i = (i + 1) % list.length; show(1); };
  const prev = () => { i = (i - 1 + list.length) % list.length; show(-1); };

  function toggle() {
    playing = !playing;
    const v = $(front).querySelector('video');
    if (playing) { schedule(); v?.play().catch(() => {}); }
    else { clearTimeout(timer); remaining = Math.max(400, remaining - (performance.now() - startedAt)); v?.pause(); }
    $('ssProg').style.animationPlayState = playing ? 'running' : 'paused';
    setPlayIcon(); wake();
  }
  function setPlayIcon() {
    $('ssPlay').innerHTML = playing ? '<span class="pz" aria-hidden="true"><i></i><i></i></span>' : '<i class="tri" aria-hidden="true"></i>';
    $('ssPlay').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  }

  /** Show the controls, then fade them out after a moment of no movement. */
  function wake() {
    $('ss').classList.remove('idle');
    clearTimeout(idleT);
    idleT = setTimeout(() => { if (playing) $('ss').classList.add('idle'); }, 2500);
  }

  $('ssPrev').onclick = e => { e.stopPropagation(); prev(); wake(); };
  $('ssNext').onclick = e => { e.stopPropagation(); next(); wake(); };
  $('ssPlay').onclick = e => { e.stopPropagation(); toggle(); };
  $('ssClose').onclick = e => { e.stopPropagation(); stop(); };
  $('ssStage').addEventListener('click', () => { if ($('ss').classList.contains('idle')) wake(); else toggle(); });
  $('ss').addEventListener('pointermove', wake);
  addEventListener('keydown', e => {
    if (!isOn()) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    else if (e.key === 'ArrowRight') { next(); wake(); }
    else if (e.key === 'ArrowLeft') { prev(); wake(); }
    else if (e.key === 'Escape') stop();
  });
  // Leaving full screen with the browser's own control also ends the slideshow.
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && isOn() && $('ss').dataset.fs) stop(); $('ss').dataset.fs = document.fullscreenElement ? '1' : ''; });
  let tx = null, ty = 0;
  $('ssStage').addEventListener('touchstart', e => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; wake(); }, { passive: true });
  $('ssStage').addEventListener('touchend', e => {
    if (tx === null) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty; tx = null;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) { e.preventDefault(); dx < 0 ? next() : prev(); }
  });
  if (calm()) document.documentElement.classList.add('calm');
  return { start, stop, isOn };
})();

const startSlideshow = SS.start;
const stopSlideshow = SS.stop;
const slideshowOn = SS.isOn;
