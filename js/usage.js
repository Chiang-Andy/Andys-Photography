'use strict';
/* Storage: how much space the site uses on GitHub, split into photos, videos and site files.
   Opened from ☰ → Storage (owner only). Sizes come from GitHub's list of files in the repo,
   so they're exact. GitHub Pages sites should stay under about 1 GB. */

const LIMIT = 1024 ** 3;   // 1 GB

/** 1536 -> "1.5 KB", 734003200 -> "700 MB" */
function size(bytes) {
  if (bytes < 1024) return bytes + ' B';
  const u = ['KB', 'MB', 'GB']; let v = bytes / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return (v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')) + ' ' + u[i];
}

async function usageDialog() {
  $('usageBody').innerHTML = '<p class="msg">Checking your repo…</p>';
  $('usageDlg').showModal();
  let info;
  try { info = await repoFiles(); }
  catch (e) { $('usageBody').innerHTML = `<p class="msg">Couldn’t read your repo: ${esc(e.message)}</p>`; return; }
  const bySize = new Map(info.files.map(f => [f.path, f.size]));
  const sizeOf = p => (bySize.get(p.full) || 0) + (bySize.get(p.thumb) || 0);

  // Group: photos and videos (each with its thumbnail), and everything else = site files.
  const used = new Set();
  const group = list => { let b = 0; for (const p of list) { b += sizeOf(p); used.add(p.full); used.add(p.thumb); } return b; };
  const photos = S.photos.filter(p => !isVid(p)), videos = S.photos.filter(isVid);
  const photoB = group(photos), videoB = group(videos);
  const siteFiles = info.files.filter(f => !used.has(f.path) && !f.path.startsWith('photos/'));
  const strays = info.files.filter(f => !used.has(f.path) && f.path.startsWith('photos/') && !f.path.endsWith('.gitkeep'));
  const siteB = siteFiles.reduce((s, f) => s + f.size, 0), strayB = strays.reduce((s, f) => s + f.size, 0);
  const total = photoB + videoB + siteB + strayB;
  const pct = b => Math.max(b ? .4 : 0, b / LIMIT * 100);
  const avg = photos.length ? photoB / photos.length : 900 * 1024;
  const room = Math.max(0, Math.floor((LIMIT - total) / avg));
  const pending = S.photos.filter(p => !bySize.has(p.full)).length;
  const biggest = [...S.photos].sort((a, b) => sizeOf(b) - sizeOf(a)).slice(0, 5).filter(p => sizeOf(p) > 0);

  const rows = [
    ['ph', 'Photos', `${plural(photos.length)} · with thumbnails`, photoB],
    ['vi', 'Videos', `${plural(videos.length, 'video')} · with preview images`, videoB],
    ['si', 'Site files', 'Code and your data file (albums, captions, tags…)', siteB],
    ...(strayB ? [['st', 'Unused files', `${plural(strays.length, 'file')} in photos/ that no photo uses`, strayB]] : []),
  ];
  $('usageBody').innerHTML = `
    <div class="ubig"><span class="unum">${size(total)}</span><span class="mu">of about 1 GB · ${Math.round(total / LIMIT * 100)}% used</span></div>
    <div class="ubar" role="img" aria-label="${esc(rows.map(r => `${r[1]} ${size(r[3])}`).join(', '))}">${rows.map(r => `<i class="u-${r[0]}" style="width:${pct(r[3])}%"></i>`).join('')}</div>
    <ul class="ulist">${rows.map(r => `<li><i class="dot u-${r[0]}"></i><span><b>${r[1]}</b><small class="mu">${esc(r[2])}</small></span><span class="usz">${size(r[3])}</span></li>`).join('')}</ul>
    <p class="msg">Room for about <b>${room.toLocaleString()}</b> more photos at your average of ${size(avg)} each${videos.length ? ' (fewer if you add videos)' : ''}.</p>
    ${strayB ? `<div class="uclean"><p class="msg">Unused files are left over from photos the site no longer lists, so nobody sees them. Removing them frees ${size(strayB)}.</p><button type="button" class="chip g" id="uClean">Remove unused files</button></div>` : ''}
    ${pending ? `<p class="msg">${plural(pending, 'item')} still saving to GitHub, not counted yet.</p>` : ''}
    ${biggest.length ? `<p class="cap mu" style="margin-top:8px">Biggest items</p><ul class="ubiggest">${biggest.map(p => `<li><button type="button" class="ubtn" data-open="${esc(p.id)}"><img src="${esc(src(p.thumb || p.full))}" alt=""><span>${esc(titleOf(p))}${isVid(p) ? ' <small class="mu">· video</small>' : ''}</span><span class="usz">${size(sizeOf(p))}</span></button></li>`).join('')}</ul>` : ''}
    <p class="msg">GitHub’s own total for the repo is ${size(info.repoKB * 1024)}. That number also counts deleted photos, which GitHub keeps in the repo’s history, so deleting photos doesn’t always lower it. It can also take a while to update.</p>
    ${info.truncated ? '<p class="msg">Your repo has so many files that GitHub only listed some of them, so these numbers may be low.</p>' : ''}`;

  // Remove the leftovers (only files inside photos/ that no photo uses).
  const btn = $('uClean');
  if (btn) btn.onclick = async () => {
    if (!await ask(`Remove ${plural(strays.length, 'unused file')}?`, `They aren’t used by any photo on your site, so nothing visible changes. This frees ${size(strayB)} and can’t be undone.`, 'Remove')) return;
    for (const f of strays) await app.assets.delete(f.path);
    btn.disabled = true; btn.textContent = 'Removing…';
    toast('Removing unused files. Saving to GitHub…', 5000);
  };
}

// Tapping one of the biggest items opens it on the Index.
$('usageBody').addEventListener('click', e => {
  const b = e.target.closest('[data-open]'); if (!b) return;
  $('usageDlg').close();
  app.openAfter = b.dataset.open;
  if (location.hash === '#home' || !location.hash) app.render('top'); else location.hash = 'home';
});
