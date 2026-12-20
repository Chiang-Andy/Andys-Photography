'use strict';
/* Builds the HTML for each page. Each function returns a string that main.js puts in <main>. */

const thumb = p => esc(src(p.thumb || p.full));

/* ---------- cover (home page top), inspired by ViV ----------
   The site name huge in the middle, with photos in staggered columns. Some sit in front of
   the name and some behind it. reel.js moves each column at its own speed as you scroll. */
const SLOTS = [   // left %, top %, width %, height (vh), speed, in front of the name?
  [2, 30, 15, 30, .12, 0], [3, 64, 13, 22, .12, 1],
  [20, 52, 17, 34, .32, 1], [27, 14, 11, 16, .24, 0],
  [40, 40, 19, 30, .2, 1],
  [62, 56, 16, 30, .4, 1],
  [83, 42, 15, 24, .26, 0], [80, 68, 14, 19, .3, 1],
];
const SLOTS_SM = [[-4, 52, 40, 18, .2, 1], [34, 62, 34, 20, .34, 1], [70, 48, 36, 18, .26, 0], [6, 76, 30, 14, .16, 0], [66, 74, 32, 14, .4, 1]];
function coverHTML(photos) {
  const s = site();
  const pics = photos.filter(p => !isVid(p) || p.thumb).slice(0, 8);
  const slots = innerWidth < 760 ? SLOTS_SM : SLOTS;
  const tiles = pics.slice(0, slots.length).map((p, i) => {
    const [l, t, w, h, sp, front] = slots[i];
    return `<figure class="ct${front ? ' front' : ''}" data-sp="${sp}" style="left:${l}%;top:${t}%;width:${w}%;height:${h}svh;--k:${i}"><img src="${thumb(p)}" alt=""></figure>`;
  }).join('');
  return `<section class="cover" id="cover">
    <div class="chead">
      <h1 class="word">${letters(s.title, 40)}</h1>
      ${s.intro ? `<p class="intro">${esc(s.intro)}</p>` : ''}
    </div>
    ${tiles}
    ${photos.length ? '<span class="cue cap">Scroll</span>' : ''}
  </section>`;
}

/* ---------- reel, inspired by east64films ---------- */
function reelHTML(items, head = '') {
  return `${head}<div class="reel">${items.map((p, i) => `<figure class="ri" data-i="${i}">${isVid(p)
    ? `<video src="${esc(src(p.full))}" poster="${esc(src(p.thumb))}" muted loop playsinline preload="none"${p.w ? ` width="${p.w}" height="${p.h}"` : ''}></video>`
    : `<img src="${thumb(p)}" alt="${esc(p.caption)}"${i > 3 ? ' loading="lazy"' : ''} decoding="async"${p.w ? ` width="${p.w}" height="${p.h}"` : ''}>`}</figure>`).join('')}</div>`;
}
/** The numbered list beside the reel. */
const listHTML = (items, prefer) => items.map((p, i) =>
  `<li data-i="${i}" class="cap"><span class="n">${pad2(i + 1)}</span><span class="t">${esc(titleOf(p, prefer))}</span><span></span><span class="a">${esc(p.place || albumName(p, prefer))}</span><span class="y">${yearOf(p)}</span></li>`).join('');
/** Big heading above an album / tag / year reel. */
const reelHead = (title, sub) => `<div class="reel-head"><h1>${letters(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div>`;

/* ---------- grid view ---------- */
const gridHTML = (title, sub) => `<div class="page"><div class="ghead"><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div><div class="jg"></div></div>`;
/** Lay photos out in rows of equal height that fill the width. Called again on resize. */
function layoutGrids(prefer) {
  document.querySelectorAll('.jg').forEach(g => {
    const W = g.clientWidth; if (!W) return;
    const gap = 8, target = W < 560 ? 150 : W < 1000 ? 230 : 300;
    let html = '', row = [], sum = 0;
    const flush = last => {
      if (!row.length) return;
      const full = sum * target + gap * (row.length - 1);
      html += `<div class="jr"${last && full < W ? ` style="max-width:${full}px"` : ''}>` + row.map(([p, i, r]) =>
        `<button class="tile" data-i="${i}" style="flex-grow:${r};aspect-ratio:${r}" aria-label="${esc(titleOf(p, prefer))}"><img src="${thumb(p)}" alt="${esc(p.caption)}" loading="lazy" decoding="async">${isVid(p) ? '<span class="vb cap"><i class="tri" aria-hidden="true"></i>Video</span>' : ''}<span class="tc cap">${pad2(i + 1)} · ${esc(titleOf(p, prefer))}</span></button>`).join('') + '</div>';
      row = []; sum = 0;
    };
    app.current.forEach((p, i) => { const r = p.w && p.h ? p.w / p.h : 1.5; row.push([p, i, r]); sum += r; if ((W - gap * (row.length - 1)) / sum <= target) flush(false); });
    flush(true);
    if (g.dataset.w == W && g.dataset.sig === html) return;
    g.dataset.w = W; g.dataset.sig = html; g.innerHTML = html;
    g.querySelectorAll('img').forEach(fadeIn);
  });
}

/* ---------- tag buttons ---------- */
const chipsHTML = (tags, current, big) => tags.length
  ? `<div class="chips${big ? ' big' : ''}">${tags.map(t => `<a class="tagb cap" href="#t-${esc(t.slug)}" data-peek="tag:${esc(t.slug)}"${t.slug === current ? ' aria-current="page"' : ''}>${esc(t.name)}${t.count != null ? ` <small>${t.count}</small>` : ''}</a>`).join('')}</div>` : '';

/* ---------- albums page ---------- */
function albumRows(withNew) {
  const rows = albumsSorted().map((a, i) => {
    const ps = albumPhotos(a.id), c = coverOf(a), cv = c ? thumb(c) : '';
    return `<li><a class="arow" href="#a-${esc(a.id)}" data-cover="${cv}">${cv ? `<img class="th" src="${cv}" alt="" loading="lazy">` : '<span class="th"></span>'}<span class="n cap">${pad2(i + 1)}</span><span class="t">${esc(a.name)}</span><span class="c cap">${plural(ps.length)}</span><span class="y cap">${yearSpan(ps)}</span></a></li>`;
  }).join('');
  return rows + (withNew ? `<li><button class="arow" data-act="newAlbum"><span class="th"></span><span class="n cap">＋</span><span class="t">New album</span></button></li>` : '');
}
function albumsHTML() {
  const tags = allTags().slice(0, 14);
  return `<div class="page"><div class="ghead"><h1>Albums</h1></div>
    ${S.albums.length || app.editor ? `<ol class="alist">${albumRows(app.editor)}</ol>` : '<p class="mu">No albums yet.</p>'}
    ${tags.length ? `<p class="cap mu sub">Browse by tag</p>${chipsHTML(tags)}${allTags().length > 14 ? ' <a class="tagb cap" href="#tags">All tags</a>' : ''}` : ''}
  </div><img class="aprev" id="aprev" alt="">`;
}

/* ---------- tags page ---------- */
function tagsHTML() {
  const tags = allTags();
  return `<div class="page"><div class="ghead"><h1>Tags</h1><p>${tags.length ? 'Every photo with a tag, across all albums.' : 'No tags yet. Open a photo and add some, like Family or Night.'}</p></div>${chipsHTML(tags, null, true)}</div>`;
}

/* ---------- years page ---------- */
function yearsHTML() {
  const ys = years();
  return `<div class="page"><div class="ghead"><h1>Through the years</h1></div>
    ${ys.length ? `<ol class="alist">${ys.map(({ year, photos }, i) => {
      const c = photos[Math.floor(photos.length / 2)], cv = thumb(c);
      const nAlb = new Set(photos.flatMap(p => p.albums || [])).size;
      return `<li><a class="arow" href="#y-${year}" data-peek="year:${year}"><img class="th" src="${cv}" alt="" loading="lazy"><span class="n cap">${pad2(i + 1)}</span><span class="t">${year}</span><span class="c cap">${plural(photos.length)}${nAlb ? ' · ' + plural(nAlb, 'album') : ''}</span><span class="y cap"></span></a></li>`;
    }).join('')}</ol>` : '<p class="mu">Photos will be grouped by the year they were taken.</p>'}
  </div>`;
}

/* ---------- latest page, inspired by Ross Halfin's diary ---------- */
function latestHTML() {
  const items = latest();
  return `<div class="page"><div class="ghead"><h1>Latest</h1><p>New albums, new photos and notes.</p></div>
    ${items.length ? `<div class="feed">${items.map(it => {
      const tag = it.href ? 'a' : 'button';
      const attrs = it.href ? `href="${esc(it.href)}"` : `type="button" data-act="openPost"`;
      return `<${tag} class="post" ${attrs}>
        <div class="im">${it.photo ? `<img src="${thumb(it.photo)}" alt="" loading="lazy">` : ''}</div>
        <div class="k cap">${fmtDate(it.date, { day: 'numeric', month: 'short', year: 'numeric' })} · ${esc(it.kind)}${it.extra ? ' · ' + esc(it.extra) : ''}</div>
        <h3>${esc(it.title)}</h3>${it.body ? `<p>${esc(it.body)}</p>` : ''}
        ${it.post && app.editor ? `<span class="chip g cap ed" data-act="editPost" data-id="${esc(it.post.id)}">Edit note</span>` : ''}
      </${tag}>`;
    }).join('')}</div>` : '<p class="mu">Nothing here yet.</p>'}
  </div>`;
}

/* ---------- about page: big statements, inspired by ViV ---------- */
function aboutHTML() {
  const s = site();
  const paras = (s.about || '').split(/\n\s*\n/).map(t => t.trim()).filter(Boolean);
  const body = paras.length ? paras : [s.intro];
  return `<div class="about">
    ${body.map((t, i) => `<p class="st${i % 2 ? ' d' : ''}">${esc(t)}</p>`).join('')}
    ${!s.about && app.editor ? '<p class="msg">Write your About text under Site.</p>' : ''}
    <div class="contact cap">
      <span class="mu">Photos</span><span>${plural(S.photos.length)} · ${plural(S.albums.length, 'album')}</span>
      ${s.instagram ? `<span class="mu">Instagram</span><a href="https://instagram.com/${encodeURIComponent(s.instagram.replace(/^@/, ''))}" target="_blank" rel="noopener">@${esc(s.instagram.replace(/^@/, ''))}</a>` : ''}
      ${s.email ? `<span class="mu">Email</span><span style="text-transform:none;letter-spacing:0;font-size:13px">${esc(s.email)}</span>` : ''}
    </div>
  </div>`;
}

/* ---------- empty / not found ---------- */
const emptyHTML = (title, msg, withAdd) =>
  `<div class="empty"><div><h1>${esc(title)}</h1><p>${esc(msg)}</p>${withAdd ? '<button class="chip cap" data-act="add">＋ Add photos</button>' : ''}</div></div>`;
