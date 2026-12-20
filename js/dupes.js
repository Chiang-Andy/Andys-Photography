'use strict';
/* Duplicate checks.
   Every photo and video gets two fingerprints when it's uploaded:
     sha  an exact code made from the original file. Same code = the exact same file.
     ph   a "looks like" code: the picture shrunk to a tiny 8×8 grid of greys. Two photos whose
          grids are nearly the same look the same, even if one was resized, compressed or
          converted (e.g. sent through a messaging app).
   Videos also store their length (dur), so two different clips that start alike don't match.
   Photos uploaded before this existed get their "looks like" code worked out from their
   thumbnail the first time it's needed, and it's saved so it only happens once. */

const NEAR = 6;   // how different two pictures may be (average grey difference, 0–255) and still count as "the same"

/* ---------- fingerprints ---------- */
/** Exact code for a file (SHA-256). Empty if the browser can't do it. */
async function fileSha(file) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
    return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return ''; }
}

/** "Looks like" code from anything that can be drawn (an image, a bitmap, a video frame or a canvas):
    the picture shrunk smoothly to 64×64, then averaged into an 8×8 grid of greys (0–255),
    saved as 128 hex characters. */
function lookCode(source) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(source, 0, 0, 64, 64);
  const d = x.getImageData(0, 0, 64, 64).data;
  let hex = '';
  for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
    let sum = 0;
    for (let y = 0; y < 8; y++) for (let xx = 0; xx < 8; xx++) {
      const i = ((by * 8 + y) * 64 + bx * 8 + xx) * 4;
      sum += d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
    }
    hex += Math.round(sum / 64).toString(16).padStart(2, '0');
  }
  return hex;
}

/** How different two codes are: the average difference between the 64 greys, after evening out
    overall brightness (so a slightly brighter copy still matches). 0 = identical. */
function distance(a, b) {
  if (!a || !b || a.length !== 128 || b.length !== 128) return 999;
  const va = [], vb = [];
  for (let i = 0; i < 128; i += 2) { va.push(parseInt(a.slice(i, i + 2), 16)); vb.push(parseInt(b.slice(i, i + 2), 16)); }
  const ma = va.reduce((s, v) => s + v, 0) / 64, mb = vb.reduce((s, v) => s + v, 0) / 64;
  let diff = 0;
  for (let i = 0; i < 64; i++) diff += Math.abs((va[i] - ma) - (vb[i] - mb));
  return diff / 64;
}

/** Load a picture so its pixels can be read (needs permission from the server, hence crossOrigin). */
function loadImage(url) {
  return new Promise((res, rej) => {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => res(i); i.onerror = rej;
    i.src = url.startsWith('blob:') ? url : url + (url.includes('?') ? '&' : '?') + 'fp=1';
  });
}

/** Work out the "looks like" code for photos that don't have one yet, and save them. */
async function ensureCodes(photos, onProgress) {
  const todo = photos.filter(p => !p.ph && (p.thumb || p.full));
  let done = 0;
  const found = [];
  const worker = async () => {
    while (todo.length) {
      const p = todo.shift();
      try { const img = await loadImage(src(p.thumb || p.full)); p.ph = lookCode(img); found.push(p); } catch {}
      onProgress?.(++done, done + todo.length);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  // Save them (they go into the next commit together, not one each).
  if (app.db) for (const p of found) app.db.doc('photos/' + p.id).update({ ph: p.ph }).catch(() => {});
}

/** The best match for a new file among existing photos, or null. */
function findMatch(fp, pool) {
  let best = null;
  for (const p of pool) {
    if (fp.sha && p.sha && fp.sha === p.sha) return { photo: p, exact: true };
    if (isVid(p) !== fp.video) continue;
    if (fp.video && p.dur && fp.dur && Math.abs(p.dur - fp.dur) > 1) continue;
    const d = distance(fp.ph, p.ph);
    if (d <= NEAR && (!best || d < best.d)) best = { photo: p, exact: false, d };
  }
  return best;
}

/* ---------- the "Already on your site?" dialog ---------- */
/** A small player or picture for the comparison. */
function mediaBox(el, { video, url, poster }) {
  el.innerHTML = video
    ? `<video src="${esc(url)}" ${poster ? `poster="${esc(poster)}"` : ''} controls muted playsinline preload="metadata"></video>`
    : `<img src="${esc(url)}" alt="">`;
}

/**
 * Ask what to do with a duplicate. Resolves { choice: 'skip' | 'album' | 'upload', all: boolean }.
 * item: { file, video, previewUrl, posterUrl, taken }   match: from findMatch   albumId: album being uploaded to
 */
function askDuplicate(item, match, albumId, remaining) {
  const p = match.photo, album = albumId ? albumById(albumId) : null;
  $('dupWhy').textContent = match.exact
    ? 'This is the exact same file as one already on your site.'
    : `This ${item.video ? 'video' : 'photo'} looks the same as one already on your site.`;
  mediaBox($('dupOld'), { video: isVid(p), url: src(isVid(p) ? p.full : p.thumb || p.full), poster: isVid(p) ? src(p.thumb) : '' });
  mediaBox($('dupNew'), { video: item.video, url: item.previewUrl, poster: item.posterUrl });
  const inAlbums = (p.albums || []).map(albumById).filter(Boolean).map(a => a.name);
  $('dupOldCap').innerHTML = `<b>Already on your site</b><span>${esc(titleOf(p))}</span><span class="mu">${[inAlbums.join(', ') || 'No album', fmtDate(p.taken)].filter(Boolean).map(esc).join(' · ')}</span>`;
  $('dupNewCap').innerHTML = `<b>You're adding</b><span>${esc(item.file.name)}</span><span class="mu">${esc(fmtDate(item.taken))}</span>`;
  // "Add to album instead" only makes sense when uploading into an album the photo isn't in yet.
  const canAlbum = !!album && !(p.albums || []).includes(album.id);
  $('dupAlbum').hidden = !canAlbum;
  if (canAlbum) $('dupAlbum').textContent = `Add the existing one to ${album.name}`;
  $('dupAllWrap').hidden = remaining < 1;
  $('dupRest').textContent = plural(remaining, 'duplicate');
  $('dupAll').checked = false;
  return new Promise(resolve => {
    const d = $('dupDlg'); d.returnValue = ''; d.showModal();
    d.addEventListener('close', () => {
      d.querySelectorAll('video').forEach(v => v.pause());
      resolve({ choice: d.returnValue || 'skip', all: $('dupAll').checked });   // closing the dialog = skip
    }, { once: true });
  });
}

/* ---------- "Find duplicates" (for photos already on the site) ---------- */
const KEEP_KEY = 'photo-site-keep-pairs';   // pairs you chose to keep, remembered on this device
const keepSet = () => { try { return new Set(JSON.parse(localStorage.getItem(KEEP_KEY) || '[]')); } catch { return new Set(); } };
const pairKey = (a, b) => [a.id, b.id].sort().join('|');

async function scanDialog() {
  $('scanList').innerHTML = '';
  $('scanMsg').textContent = 'Checking your photos…';
  $('scanDlg').showModal();
  await ensureCodes(S.photos, (n, total) => { $('scanMsg').textContent = `Checking your photos… ${n} of ${total}`; });
  const keep = keepSet(), pairs = [];
  const list = S.photos;
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j];
    if (keep.has(pairKey(a, b)) || isVid(a) !== isVid(b)) continue;
    const exact = a.sha && a.sha === b.sha;
    if (exact || distance(a.ph, b.ph) <= NEAR) pairs.push({ a, b, exact });
  }
  drawPairs(pairs);
}
function drawPairs(pairs) {
  $('scanMsg').textContent = pairs.length ? `Found ${plural(pairs.length, 'possible duplicate')}. Delete the copy you don’t want, or keep both.` : 'No duplicates found.';
  const side = p => `<figure><div class="dmedia">${isVid(p) ? `<video src="${esc(src(p.full))}" poster="${esc(src(p.thumb))}" controls muted playsinline preload="none"></video>` : `<img src="${esc(src(p.thumb || p.full))}" alt="" loading="lazy">`}</div>
    <figcaption><span>${esc(titleOf(p))}</span><span class="mu">${esc([(p.albums || []).map(albumById).filter(Boolean).map(a => a.name).join(', ') || 'No album', fmtDate(p.taken)].join(' · '))}</span>
    <button type="button" class="chip g danger" data-del="${esc(p.id)}">Delete this one</button></figcaption></figure>`;
  $('scanList').innerHTML = pairs.map((pr, k) => `<div class="pair" data-k="${k}">
    <p class="msg">${pr.exact ? 'Exact same file' : 'Looks the same'}</p>
    <div class="dupgrid">${side(pr.a)}${side(pr.b)}</div>
    <button type="button" class="chip g" data-keep="${k}">Keep both</button></div>`).join('');
  $('scanList').onclick = async e => {
    const del = e.target.closest('[data-del]'), keep = e.target.closest('[data-keep]');
    if (keep) {
      const pr = pairs[+keep.dataset.keep], s = keepSet(); s.add(pairKey(pr.a, pr.b));
      try { localStorage.setItem(KEEP_KEY, JSON.stringify([...s])); } catch {}
      keep.closest('.pair').remove(); return;
    }
    if (del) {
      const p = S.photos.find(x => x.id === del.dataset.del); if (!p) return;
      if (!await ask('Delete this copy?', 'It will be removed from every album and from your site. This can’t be undone.')) return;
      await app.db.doc('photos/' + p.id).delete();
      for (const id of [p.full, p.thumb]) if (id) app.assets?.delete(id).catch(() => {});
      // Remove every pair that included it.
      $('scanList').querySelectorAll('.pair').forEach(row => { const pr = pairs[+row.dataset.k]; if (pr.a.id === p.id || pr.b.id === p.id) row.remove(); });
      toast('Deleted');
    }
  };
}
