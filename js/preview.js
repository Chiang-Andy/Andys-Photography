'use strict';
/* Link preview: the picture that appears when someone shares your site's link in Discord,
   iMessage, Instagram DMs and so on.
   Those apps don't run the site's code, they only read the <meta property="og:…"> lines at
   the top of index.html, which point at preview.jpg in your repo. This file makes that
   picture: a 1200×630 card with one of your photos, your site name and your intro line,
   and saves it as preview.jpg. It's made automatically the first time you sign in (from your
   newest favorite), and you can pick another photo under Site → Link preview. */

const W = 1200, H = 630;

function loadPreviewImage(url) {
  return new Promise((res, rej) => {
    const i = new Image(); i.crossOrigin = 'anonymous';
    i.onload = () => res(i); i.onerror = rej;
    i.src = url.startsWith('blob:') ? url : url + (url.includes('?') ? '&' : '?') + 'pv=1';
  });
}

/** Draw the card for a photo and save it as preview.jpg in the repo. */
async function makePreview(photo, { quiet = false } = {}) {
  if (!app.assets?.put || !photo) return;
  const s = site();
  try { await document.fonts.load('120px "Instrument Serif"'); } catch {}
  const img = await loadPreviewImage(src(isVid(photo) ? photo.thumb : photo.full));
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  // Photo fills the card (cropped to fit), slightly towards the top so faces stay in.
  const scale = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
  x.drawImage(img, (W - w) / 2, (H - h) * .35, w, h);
  // Darken the left side and bottom so the words read on any photo.
  let g = x.createLinearGradient(0, 0, W * .75, 0);
  g.addColorStop(0, 'rgba(18,18,18,.82)'); g.addColorStop(1, 'rgba(18,18,18,0)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  g = x.createLinearGradient(0, H * .45, 0, H);
  g.addColorStop(0, 'rgba(18,18,18,0)'); g.addColorStop(1, 'rgba(18,18,18,.7)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  // Name and intro line.
  x.fillStyle = '#f0eee8'; x.textBaseline = 'alphabetic';
  let size = 104; x.font = `${size}px "Instrument Serif", Georgia, serif`;
  while (x.measureText(s.title).width > W - 140 && size > 56) { size -= 4; x.font = `${size}px "Instrument Serif", Georgia, serif`; }
  x.fillText(s.title, 64, H - 118);
  if (s.intro) { x.font = '30px Inter, "Helvetica Neue", Arial, sans-serif'; x.globalAlpha = .9; x.fillText(s.intro, 68, H - 66); x.globalAlpha = 1; }
  const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .86));
  await app.assets.put('preview.jpg', blob);
  await app.db.doc('site/settings').set({ ...S.site, previewOf: photo.id, previewAt: Date.now() });
  if (!quiet) toast('Link preview updated. Saving to GitHub…', 5000);
  return URL.createObjectURL(blob);
}

/** First sign-in: make one from the newest favorite (or any photo) if there isn't one yet. */
function previewIfMissing() {
  if (!app.editor || S.site.previewOf || !S.photos.length) return;
  const pick = favPhotos()[0] || shuffled()[0];
  makePreview(pick, { quiet: true }).then(u => u && toast('Made a link preview for your site (change it under Site).', 6000)).catch(() => {});
}

/* ---------- the "Link preview" part of the Site dialog ---------- */
function fillPreviewPicker() {
  const favs = favPhotos(), favIds = new Set(favs.map(p => p.id));
  const rest = S.photos.filter(p => !favIds.has(p.id));
  const opt = p => `<option value="${esc(p.id)}">${esc(titleOf(p))}</option>`;
  $('pvPick').innerHTML = (favs.length ? `<optgroup label="Favorites">${favs.map(opt).join('')}</optgroup>` : '') +
    (rest.length ? `<optgroup label="Other photos">${rest.map(opt).join('')}</optgroup>` : '');
  if (S.site.previewOf && S.photos.some(p => p.id === S.site.previewOf)) $('pvPick').value = S.site.previewOf;
  const cur = S.photos.find(p => p.id === $('pvPick').value);
  $('pvImg').src = S.site.previewOf ? (app.previewUrl || src('preview.jpg') + '?t=' + (S.site.previewAt || 0)) : (cur ? src(cur.thumb || cur.full) : '');
  $('pvMsg').textContent = S.site.previewOf ? 'This is what people see when you share your link.' : 'No link preview yet. Pick a photo and tap Make link preview.';
}
$('pvGo').addEventListener('click', async () => {
  const p = S.photos.find(x => x.id === $('pvPick').value); if (!p) return;
  $('pvGo').disabled = true; $('pvMsg').textContent = 'Making it…';
  try { app.previewUrl = await makePreview(p); $('pvImg').src = app.previewUrl; $('pvMsg').textContent = 'Saved. Apps may show the old picture for a while, since they remember previews.'; }
  catch { $('pvMsg').textContent = 'Couldn’t make it. Try another photo.'; }
  $('pvGo').disabled = false;
});
