'use strict';
/* Adding photos and videos.
   Photos are shrunk in the browser before upload (2400px full size + 1000px thumbnail),
   and the date and camera are read from the photo's EXIF data when it has some.
   Videos up to 50 MB upload as they are, with a still frame saved as the thumbnail. */

const VMAX = 50 * 1024 * 1024;
const VID_RE = /\.(mov|mp4|m4v|webm)$/i;
const HINT = 'Photos are resized for the web before they upload. Videos up to 50 MB upload as they are.';
let pending = [], uploading = false;

/** Open the upload dialog, optionally with files already chosen and an album picked. */
function uploadDialog(files, albumId) {
  if (!app.assets) { toast('Sign in as the owner first (Owner, bottom right).'); return; }
  const als = albumsSorted();
  $('upAlbum').innerHTML = `<option value="">No album (Index only)</option>` + als.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + `<option value="__new">＋ New album…</option>`;
  $('upAlbum').value = albumId && als.some(a => a.id === albumId) ? albumId : '';
  $('upNewWrap').hidden = true; $('upTags').value = '';
  setPending(files || []);
  $('upProg').hidden = true; $('upGo').disabled = false;
  $('upDlg').showModal();
}

function setPending(files) {
  pending = [...files].filter(f => /^(image|video)\//.test(f.type) || /\.(heic|heif)$/i.test(f.name) || VID_RE.test(f.name));
  $('upThumbs').querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
  const pics = pending.filter(f => f.type.startsWith('image/')).slice(0, 60);
  $('upThumbs').innerHTML = pics.map(() => '<img alt="">').join('');
  [...$('upThumbs').children].forEach((img, i) => (img.src = URL.createObjectURL(pics[i])));
  $('upMsg').textContent = pending.length ? `${plural(pending.length, 'file')} ready.` : HINT;
}

$('upAlbum').onchange = () => { $('upNewWrap').hidden = $('upAlbum').value !== '__new'; if (!$('upNewWrap').hidden) $('upNewName').focus(); };
$('upFiles').onchange = e => setPending(e.target.files);
['dragover', 'dragenter'].forEach(t => $('upDrop').addEventListener(t, e => { e.preventDefault(); $('upDrop').classList.add('on'); }));
['dragleave', 'drop'].forEach(t => $('upDrop').addEventListener(t, () => $('upDrop').classList.remove('on')));
$('upDrop').addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); setPending(e.dataTransfer.files); });
$('upDlg').addEventListener('cancel', e => { if (uploading) e.preventDefault(); });

/* ---------- reading EXIF from a JPEG: date taken, camera, and camera settings ----------
   settings = { f: 2.8, s: '1/250', iso: 400, mm: 26, mm35: 35, lens: '…' } (only what the photo has) */
async function readExif(file) {
  const out = { taken: 0, camera: '', settings: {} };
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return out;   // not a JPEG
    let o = 2;
    while (o + 10 < v.byteLength) {
      const marker = v.getUint16(o), len = v.getUint16(o + 2);
      if (marker === 0xFFDA) break;
      if (marker === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) {   // "Exif"
        const t = o + 10, le = v.getUint16(t) === 0x4949;
        const g16 = p => v.getUint16(p, le), g32 = p => v.getUint32(p, le);
        const find = (ifd, tag) => { const n = g16(t + ifd); for (let i = 0; i < n; i++) { const e = t + ifd + 2 + i * 12; if (g16(e) === tag) return e; } return 0; };
        const str = e => { if (!e) return ''; const n = g32(e + 4), off = n > 4 ? t + g32(e + 8) : e + 8; let s = ''; for (let i = 0; i < n && off + i < v.byteLength; i++) { const c = v.getUint8(off + i); if (c) s += String.fromCharCode(c); } return s.trim(); };
        const ifd0 = g32(t + 4);
        const make = str(find(ifd0, 0x010F)), model = str(find(ifd0, 0x0110));
        out.camera = model.toLowerCase().startsWith(make.toLowerCase().split(' ')[0]) ? model : [make, model].filter(Boolean).join(' ');
        const sub = find(ifd0, 0x8769);
        const dt = (sub && (find(g32(sub + 8), 0x9003) || find(g32(sub + 8), 0x9004))) || find(ifd0, 0x0132);
        if (sub) {
          const ex = g32(sub + 8);
          const rat = e => { if (!e) return 0; const off = t + g32(e + 8), num = g32(off), den = g32(off + 4); return den ? num / den : 0; };
          const short = e => (e ? g16(e + 8) : 0);
          const st = out.settings;
          const f = rat(find(ex, 0x829D)); if (f) st.f = Math.round(f * 10) / 10;                       // aperture
          const sec = rat(find(ex, 0x829A));                                                          // shutter speed
          if (sec) st.s = sec < 1 ? '1/' + Math.round(1 / sec) : String(Math.round(sec * 10) / 10);
          const iso = short(find(ex, 0x8827)); if (iso) st.iso = iso;                                 // ISO
          const mm = rat(find(ex, 0x920A)); if (mm) st.mm = Math.round(mm);                           // focal length
          const mm35 = short(find(ex, 0xA405)); if (mm35) st.mm35 = mm35;                             // 35mm equivalent
          const lens = str(find(ex, 0xA434)); if (lens) st.lens = lens.slice(0, 80);                  // lens name
        }
        const x = str(dt).match(/(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
        if (x) out.taken = new Date(+x[1], x[2] - 1, +x[3], +x[4], +x[5], +x[6]).getTime();
        return out;
      }
      o += 2 + len;
    }
  } catch {}
  return out;
}

/* ---------- resizing ---------- */
async function decode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    const url = URL.createObjectURL(file), img = new Image(); img.src = url;
    try { await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
}
function toJpeg(source, max, quality) {
  const w0 = source.naturalWidth || source.width, h0 = source.naturalHeight || source.height;
  const s = Math.min(1, max / Math.max(w0, h0)), w = Math.round(w0 * s), h = Math.round(h0 * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  c.getContext('2d').drawImage(source, 0, 0, w, h);
  return new Promise((res, rej) => c.toBlob(b => (b ? res({ b, w, h }) : rej(new Error('encode'))), 'image/jpeg', quality));
}

/** A still frame from a video, for its thumbnail. Falls back to a plain ▶ card. */
function videoPoster(file) {
  return new Promise(res => {
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    let done = false;
    const fallback = () => {
      if (done) return; done = true; URL.revokeObjectURL(url);
      const c = document.createElement('canvas'); c.width = 1280; c.height = 720;
      const x = c.getContext('2d'); x.fillStyle = '#262624'; x.fillRect(0, 0, 1280, 720);
      x.fillStyle = '#f0eee8'; x.beginPath(); x.moveTo(600, 300); x.lineTo(690, 360); x.lineTo(600, 420); x.closePath(); x.fill();   // a drawn triangle, not the ▶ character (phones turn that into an emoji)
      c.toBlob(b => res({ b, w: 1280, h: 720, ph: '', dur: v.duration || 0 }), 'image/jpeg', .8);
    };
    setTimeout(fallback, 8000);
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
    v.onerror = fallback;
    v.onloadeddata = () => { try { v.currentTime = Math.min(.5, (v.duration || 1) / 2); } catch { fallback(); } };
    v.onseeked = () => {
      if (done) return;
      try {
        const w0 = v.videoWidth, h0 = v.videoHeight; if (!w0) return fallback();
        const s = Math.min(1, 1000 / Math.max(w0, h0)), c = document.createElement('canvas');
        c.width = Math.round(w0 * s); c.height = Math.round(h0 * s);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const ph = lookCode(c);   // "looks like" code from this frame, for duplicate checks
        c.toBlob(b => { if (!b) return fallback(); done = true; URL.revokeObjectURL(url); res({ b, w: w0, h: h0, ph, dur: v.duration || 0 }); }, 'image/jpeg', .82);
      } catch { fallback(); }
    };
  });
}

/* ---------- the upload itself ---------- */
$('upForm').addEventListener('submit', async e => {
  if (e.submitter?.value === 'cancel') { if (uploading) e.preventDefault(); return; }
  e.preventDefault();
  if (!pending.length) { $('upMsg').textContent = 'Choose some photos first.'; return; }
  let albumId = $('upAlbum').value;
  if (albumId === '__new') {
    const name = $('upNewName').value.trim();
    if (!name) { $('upMsg').textContent = 'Give the new album a name.'; $('upNewName').focus(); return; }
    albumId = newId();
    await app.db.doc('albums/' + albumId).set({ name, desc: '', created: Date.now(), cover: '' });
  }
  const tags = parseTags($('upTags').value);
  uploading = true; $('upGo').disabled = true; $('upCancel').disabled = true; $('upProg').hidden = false;
  const bar = $('upProg').firstElementChild;
  const progress = (n, total, label) => { bar.style.width = (n / Math.max(total, 1) * 100) + '%'; $('upMsg').textContent = `${label} ${Math.min(n + 1, total)} of ${total}…`; };
  const files = [...pending];
  let readFail = 0, upFail = 0, tooBig = 0, skipped = 0, sameBatch = 0, toAlbum = 0;

  /* 1. Fingerprint the new files (and any older photos that don't have a fingerprint yet). */
  $('upMsg').textContent = 'Checking for duplicates…';
  await ensureCodes(S.photos);
  const items = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i]; progress(i, files.length, 'Checking');
    const video = f.type.startsWith('video/') || VID_RE.test(f.name);
    try {
      if (video && f.size > VMAX) { tooBig++; continue; }
      const item = { file: f, video, sha: await fileSha(f) };
      if (video) {
        item.poster = await videoPoster(f);
        item.ph = item.poster.ph; item.dur = item.poster.dur;
        item.previewUrl = URL.createObjectURL(f); item.posterUrl = URL.createObjectURL(item.poster.b);
        item.taken = f.lastModified;
      } else {
        item.exif = await readExif(f);
        const img = await decode(f); item.ph = lookCode(img); img.close?.();
        item.previewUrl = URL.createObjectURL(f);
        item.taken = item.exif.taken || f.lastModified;
      }
      items.push(item);
    } catch (err) { readFail++; console.warn('could not read', f.name, err); }
  }

  /* 2. Decide what to do with each one. The exact same file picked twice in this upload is
        skipped without asking; anything matching a photo already on the site is asked about. */
  const keep = [], seen = new Set();
  let remember = null;   // "do the same for the rest"
  const matches = items.map(it => (it.sha && seen.has(it.sha) ? 'batch' : (it.sha && seen.add(it.sha), findMatch(it, S.photos))));
  let left = matches.filter(m => m && m !== 'batch').length;
  for (let i = 0; i < items.length; i++) {
    const it = items[i], m = matches[i];
    if (m === 'batch') { sameBatch++; continue; }
    if (!m) { keep.push(it); continue; }
    left--;
    let choice = remember;
    if (!choice) { const r = await askDuplicate(it, m, albumId, left); choice = r.choice; if (r.all) remember = choice; }
    if (choice === 'upload') keep.push(it);
    else if (choice === 'album' && albumId && !(m.photo.albums || []).includes(albumId)) {
      await app.db.doc('photos/' + m.photo.id).update({ albums: [...(m.photo.albums || []), albumId] }); toAlbum++;
    } else skipped++;
  }

  /* 3. Upload what's left. */
  const base = { caption: '', place: '', people: '', notes: '', tags, albums: albumId ? [albumId] : [] };
  let done = 0, q = 0;
  const worker = async () => {
    while (q < keep.length) {
      const it = keep[q++], f = it.file;
      progress(done, keep.length, 'Uploading');
      try {
        const prints = { sha: it.sha, ph: it.ph };
        if (it.video) {
          const ext = (f.name.match(VID_RE)?.[1] || f.type.split('/')[1] || 'mp4').toLowerCase().replace('quicktime', 'mov');
          const [A, B] = await Promise.all([app.assets.upload(f, ext), app.assets.upload(it.poster.b)]);
          await app.db.doc('photos/' + newId()).set({ ...base, ...prints, dur: it.dur, type: 'video', full: A.id, thumb: B.id, w: it.poster.w, h: it.poster.h, camera: '', taken: f.lastModified || Date.now(), added: Date.now() });
        } else {
          const img = await decode(f);
          const full = await toJpeg(img, 2400, .86), th = await toJpeg(img, 1000, .8);
          img.close?.();
          const [A, B] = await Promise.all([app.assets.upload(full.b), app.assets.upload(th.b)]);
          await app.db.doc('photos/' + newId()).set({ ...base, ...prints, full: A.id, thumb: B.id, w: full.w, h: full.h, camera: it.exif.camera, settings: it.exif.settings, taken: it.exif.taken || f.lastModified || Date.now(), added: Date.now() });
        }
      } catch (err) { upFail++; console.warn('upload failed', f.name, err); }
      done++;
    }
  };
  await Promise.all([worker(), worker()]);
  items.forEach(it => { URL.revokeObjectURL(it.previewUrl); if (it.posterUrl) URL.revokeObjectURL(it.posterUrl); });

  uploading = false; $('upCancel').disabled = false;
  $('upDlg').close(); setPending([]);
  const parts = [
    `Added ${plural(keep.length - upFail, 'file')}`,
    skipped + sameBatch && `skipped ${plural(skipped + sameBatch, 'duplicate')}`,
    toAlbum && `${plural(toAlbum, 'existing photo')} added to the album`,
    tooBig && `${plural(tooBig, 'video')} over 50 MB`,
    readFail + upFail && `${readFail + upFail} couldn’t be read`,
  ].filter(Boolean);
  toast(parts.join(' · ') + (keep.length || toAlbum ? '. Saving to GitHub…' : '.'), 6000);
  if (albumId && location.hash !== '#a-' + albumId) location.hash = 'a-' + albumId;
});

/* Drop files anywhere on the page (owner only). */
let dragN = 0;
addEventListener('dragenter', e => { if (!app.editor || $('upDlg').open || !e.dataTransfer?.types?.includes('Files')) return; dragN++; $('dropAll').hidden = false; });
addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('dropAll').hidden = true; } });
addEventListener('dragover', e => { if (app.editor && !$('upDlg').open) e.preventDefault(); });
addEventListener('drop', e => {
  if (!app.editor || $('upDlg').open) return;
  e.preventDefault(); dragN = 0; $('dropAll').hidden = true;
  const m = location.hash.match(/^#a-(.+)/);
  uploadDialog(e.dataTransfer.files, m?.[1]);
});
