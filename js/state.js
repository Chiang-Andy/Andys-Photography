'use strict';
/* The site's data and the helpers that read it.
   S holds what's saved in data/site.json; app holds what's on screen right now. */

/** Saved data, filled in by storage.js. */
const S = { albums: [], photos: [], posts: [], site: {}, loaded: false };

/** Live state of the page. */
const app = {
  editor: false,        // true once the owner has signed in on this device
  db: null,             // save/update/delete documents (see storage.js)
  assets: null,         // upload/delete photo files (see storage.js)
  current: [],          // the photos on screen, in order
  lbIndex: -1,          // which photo is open in the viewer (-1 = closed)
  vmode: 'reel',        // 'reel' or 'grid'
  render: () => {},     // set by main.js
};

/** Settings with defaults, so a brand-new site still looks right. */
const DEFAULTS = {
  title: "Andy's Photography",
  tagline: 'Photographs',
  intro: 'Life Through My Lens',
  about: '', instagram: '', email: '', print: false, giscus: {},
};
const site = () => ({ ...DEFAULTS, ...S.site, giscus: { ...(S.site.giscus || {}) } });

/* ---------- photo files ---------- */
/** Files uploaded this session are shown from memory until GitHub has them. */
const media = { urls: new Map(), base: id => id };
const src = id => media.urls.get(id) || media.base(id);

/* ---------- photos ---------- */
const isVid = p => p.type === 'video';
const yearOf = p => (p.taken ? new Date(p.taken).getFullYear() : '');
const byDate = (a, b) => (a.taken || a.added || 0) - (b.taken || b.added || 0);

/** Random order that stays the same until someone presses Shuffle. */
const rnd = new Map();
const shuffle = () => rnd.clear();
const shuffled = () => {
  const k = p => { if (!rnd.has(p.id)) rnd.set(p.id, Math.random()); return rnd.get(p.id); };
  return [...S.photos].sort((a, b) => k(a) - k(b));
};

/* ---------- albums ---------- */
const albumsSorted = () => [...S.albums].sort((a, b) => (a.created || 0) - (b.created || 0));
const albumById = id => S.albums.find(a => a.id === id);
const albumPhotos = id => S.photos.filter(p => (p.albums || []).includes(id)).sort(byDate);
const coverOf = a => S.photos.find(p => p.id === a.cover) || albumPhotos(a.id)[0];
const albumName = (p, prefer) => {
  const id = prefer && (p.albums || []).includes(prefer) ? prefer : (p.albums || [])[0];
  return albumById(id)?.name || '';
};
/** What to call a photo when it has no title: its album, else "Untitled". */
const titleOf = (p, prefer) => p.caption || albumName(p, prefer) || 'Untitled';
/** "2023–24" style span of years for a set of photos. */
const yearSpan = ps => {
  const ys = [...new Set(ps.map(yearOf).filter(Boolean))];
  if (!ys.length) return '';
  const lo = Math.min(...ys), hi = Math.max(...ys);
  return lo === hi ? String(lo) : `${lo}–${String(hi).slice(2)}`;
};

/* ---------- tags ---------- */
/** Every tag in use, most used first: [{ name, slug, count }] */
const allTags = () => {
  const m = new Map();
  for (const p of S.photos) for (const t of p.tags || []) {
    const k = slug(t);
    if (!m.has(k)) m.set(k, { name: t, slug: k, count: 0 });
    m.get(k).count++;
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
};
const tagPhotos = s => S.photos.filter(p => (p.tags || []).some(t => slug(t) === s)).sort(byDate);
/** "Family, night ,  food" -> ["Family", "night", "food"] without repeats. */
const parseTags = text => {
  const seen = new Set(), out = [];
  for (const t of String(text).split(',').map(x => x.trim()).filter(Boolean)) {
    const k = slug(t); if (!seen.has(k)) { seen.add(k); out.push(t.slice(0, 40)); }
  }
  return out.slice(0, 20);
};

/* ---------- years ---------- */
const years = () => {
  const m = new Map();
  for (const p of S.photos) { const y = yearOf(p); if (!y) continue; if (!m.has(y)) m.set(y, []); m.get(y).push(p); }
  return [...m.entries()].sort((a, b) => b[0] - a[0]).map(([year, photos]) => ({ year, photos: photos.sort(byDate) }));
};
const yearPhotos = y => S.photos.filter(p => yearOf(p) === +y).sort(byDate);

/* ---------- latest feed ----------
   Built from three things: new albums, days you uploaded photos, and notes you wrote. */
function latest() {
  const out = [];
  const dayKey = ts => new Date(ts).toDateString();
  for (const a of S.albums) {
    const ps = albumPhotos(a.id);
    out.push({ kind: 'Album', date: a.created || 0, title: a.name, body: a.desc, photo: coverOf(a), href: '#a-' + a.id, extra: ps.length ? `${ps.length} photo${ps.length === 1 ? '' : 's'}` : '' });
  }
  const days = new Map();
  for (const p of S.photos) { if (!p.added) continue; const k = dayKey(p.added); if (!days.has(k)) days.set(k, []); days.get(k).push(p); }
  for (const ps of days.values()) {
    const albumIds = new Set(ps.flatMap(p => p.albums || []));
    const one = albumIds.size === 1 ? albumById([...albumIds][0]) : null;
    // Skip if this is just the first batch of an album created the same day (the album card covers it).
    if (one && dayKey(one.created || 0) === dayKey(ps[0].added) && ps.every(p => (p.albums || []).includes(one.id))) continue;
    const n = ps.length;
    out.push({ kind: 'New photos', date: Math.max(...ps.map(p => p.added)), title: `${n} new photo${n === 1 ? '' : 's'}${one ? ' in ' + one.name : ''}`, photo: ps[0], href: one ? '#a-' + one.id : '#home' });
  }
  for (const n of S.posts) {
    const a = n.album ? albumById(n.album) : null;
    out.push({ kind: 'Note', date: n.date || 0, title: n.title, body: n.body, photo: a ? coverOf(a) : null, href: a ? '#a-' + a.id : '', post: n });
  }
  return out.sort((a, b) => b.date - a.date).slice(0, 40);
}
