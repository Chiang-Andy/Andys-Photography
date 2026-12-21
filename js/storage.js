'use strict';
/* Saving to GitHub.
   Everything lives in your repo: photo files in /photos, and albums, captions, tags,
   notes and settings in /data/site.json. Visitors just read those files from GitHub Pages.
   The owner signs in once per device with a fine-grained token, and this file commits
   changes straight to the repo through GitHub's API. */

const CFG_KEY = 'photo-site-github';   // where the sign-in is remembered in this browser
const REPO_KEY = 'photo-site-repo';    // which repo this is (not secret), so the page can find your photos when opened from your computer
const MPATH = 'data/site.json';        // the data file in the repo
const FILE_RE = /^photos\/[\w-]+\.(jpg|mov|mp4|m4v|webm)$/;
const NO_WRITE = 'This token can sign in but can’t save. On GitHub, edit the token: Repository access → Only select repositories → this repo, and Permissions → Contents → Read and write.';

let cfg = null;
try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch {}

/* The data file holds one object per kind: albums, photos, posts (old notes), places (map spots)
   and site (settings). */
const empty = () => ({ albums: {}, photos: {}, posts: {}, places: {}, site: {} });
const norm = m => ({ ...empty(), ...(m || {}) });
let M = empty();      // what GitHub has
let view = empty();   // what GitHub has plus changes not saved yet

/* Changes waiting to be saved. They're grouped into one commit after a short pause. */
const ops = [], pendFiles = new Map(), pendDel = new Set();
let flushing = false, flushT = 0;

/* For the owner, photos load from raw.githubusercontent.com so new ones show before
   GitHub Pages has rebuilt. Visitors load them from the site itself. */
const rawOf = (c, path) => `https://raw.githubusercontent.com/${c.owner}/${c.repo}/${c.branch}/${path}`;
const local = location.protocol === 'file:';   // opened by double-clicking index.html
let knownRepo = null;
try { knownRepo = JSON.parse(localStorage.getItem(REPO_KEY) || 'null'); } catch {}
media.base = id => (cfg ? rawOf(cfg, id) : local && knownRepo ? rawOf(knownRepo, id) : id);

/** Guess username/repo from a github.io address, to pre-fill the sign-in form. */
function guessRepo() {
  const m = location.hostname.match(/^([^.]+)\.github\.io$/i); if (!m) return {};
  const seg = location.pathname.split('/').filter(Boolean)[0];
  return { owner: m[1], repo: seg && !seg.includes('.') ? seg : location.hostname };
}

/** Call GitHub's API for this repo. */
async function gh(path, opt = {}) {
  const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`, {
    ...opt, cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + cfg.token, 'X-GitHub-Api-Version': '2022-11-28', ...(opt.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!r.ok) { const e = new Error((await r.json().catch(() => ({}))).message || 'HTTP ' + r.status); e.status = r.status; throw e; }
  return r.status === 204 ? null : r.json();
}
const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });

/** Read the latest data file and the commit it belongs to. */
async function readRemote() {
  const ref = await gh('/git/ref/heads/' + encodeURIComponent(cfg.branch));
  const sha = ref.object.sha;
  try {
    const f = await gh('/contents/' + MPATH + '?ref=' + sha);
    const text = f.content ? fromB64(f.content) : fromB64((await gh('/git/blobs/' + f.sha)).content);
    return { sha, man: norm(JSON.parse(text)) };
  } catch (e) { if (e.status === 404) return { sha, man: empty() }; throw e; }
}

/** Apply one change (set / update / delete) to a copy of the data. */
function apply(man, o) {
  const c = man[o.c] || (man[o.c] = {});
  if (o.t === 'set') c[o.id] = o.d;
  else if (o.t === 'update') { if (c[o.id]) c[o.id] = { ...c[o.id], ...o.d }; }
  else delete c[o.id];
}

/** Copy the data into S and redraw the page. */
function publish() {
  const list = c => Object.entries(c || {}).map(([id, d]) => ({ id, ...d }));
  S.albums = list(view.albums); S.photos = list(view.photos); S.posts = list(view.posts); S.places = list(view.places);
  S.site = view.site?.settings || {}; S.loaded = true;
  app.render();
}

function setSync(text, bad) { const el = $('sync'); el.hidden = !app.editor; el.textContent = text; el.classList.toggle('bad', !!bad); }
const busy = () => flushing || ops.length || pendFiles.size || pendDel.size;
function schedule() { clearTimeout(flushT); flushT = setTimeout(flush, 1500); setSync('Saving…'); }
function op(o) { ops.push(o); apply(view, o); publish(); schedule(); }

/** Save everything waiting as one commit. If another device saved in between, merge and retry. */
async function flush() {
  if (flushing) { schedule(); return; }
  if (!busy()) return;
  flushing = true; setSync('Saving…');
  const myOps = ops.splice(0), myFiles = new Map(pendFiles), myDel = new Set(pendDel);
  pendFiles.clear(); pendDel.clear();
  try {
    // 1. Upload the new files.
    const files = []; let k = 0;
    for (const [path, b] of myFiles) {
      setSync(`Uploading ${++k} of ${myFiles.size}…`);
      const r = await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: await toB64(b), encoding: 'base64' }) });
      files.push({ path, mode: '100644', type: 'blob', sha: r.sha });
    }
    setSync('Saving…');
    // 2. Make one commit with the files, the updated data file and any deletions.
    for (let attempt = 0; ; attempt++) {
      const { sha, man } = await readRemote();
      myOps.forEach(o => apply(man, o));
      const base = await gh('/git/commits/' + sha);
      const tree = [...files, { path: MPATH, mode: '100644', type: 'blob', content: JSON.stringify(man, null, 1) },
        ...[...myDel].map(path => ({ path, mode: '100644', type: 'blob', sha: null }))];
      const nt = await gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: base.tree.sha, tree }) });
      const nPhoto = [...myFiles.keys()].filter(p => p.startsWith('photos/')).length;
      const msg = nPhoto ? `Add ${Math.ceil(nPhoto / 2)} photo${nPhoto > 2 ? 's' : ''}` : myFiles.has('preview.jpg') ? 'Update link preview' : myDel.size ? 'Delete photos' : 'Update site';
      const nc = await gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: msg, tree: nt.sha, parents: [sha] }) });
      try { await gh('/git/refs/heads/' + encodeURIComponent(cfg.branch), { method: 'PATCH', body: JSON.stringify({ sha: nc.sha }) }); }
      catch (e) { if (e.status === 422 && attempt < 3) continue; throw e; }   // someone else saved first: try again
      M = man; view = structuredClone(M); ops.forEach(o => apply(view, o));
      break;
    }
    publish();
    setSync('Saved ✓');
  } catch (e) {
    // Put everything back in the queue so nothing is lost; it retries on the next change.
    ops.unshift(...myOps); myFiles.forEach((b, p) => pendFiles.set(p, b)); myDel.forEach(p => pendDel.add(p));
    const why = e.status === 403 ? NO_WRITE : e.status === 409 ? 'Your repo is empty. Upload the site files to GitHub first.' : e.message;
    setSync('Not saved', true);
    toast('Couldn’t save to GitHub. ' + why, 12000);
    flushing = false; return;
  }
  flushing = false;
  if (busy()) schedule();
}
addEventListener('beforeunload', e => { if (busy()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- what the rest of the site uses ---------- */
/** db.doc('photos/abc').set({...}) / .update({...}) / .delete() */
const db = {
  doc: path => {
    const [c, id] = path.split('/');
    return {
      set: async d => op({ t: 'set', c, id, d: { ...d } }),
      update: async d => op({ t: 'update', c, id, d: { ...d } }),
      delete: async () => op({ t: 'del', c, id }),
    };
  },
};
/** assets.upload(blob, 'jpg') -> { id: 'photos/xyz.jpg' }, assets.delete(id) */
const assets = {
  upload: async (blob, ext = 'jpg') => {
    const path = 'photos/' + newId() + '.' + ext;
    pendFiles.set(path, blob); media.urls.set(path, URL.createObjectURL(blob));
    return { id: path };
  },
  delete: async path => { if (pendFiles.delete(path)) return; if (FILE_RE.test(path)) { pendDel.add(path); schedule(); } },
  /** Save a file at a fixed spot (only the link preview image, preview.jpg). */
  put: async (path, blob) => { if (path !== 'preview.jpg') throw new Error('not allowed'); pendFiles.set(path, blob); schedule(); },
};

/* ---------- sign-in ---------- */
function connectDialog() {
  const g = guessRepo();
  $('cnOwner').value = cfg?.owner || g.owner || ''; $('cnRepo').value = cfg?.repo || g.repo || '';
  $('cnBranch').value = cfg?.branch || 'main'; $('cnToken').value = '';
  $('cnToken').placeholder = cfg ? 'Saved on this device (leave blank to keep)' : 'github_pat_…';
  $('cnOut').hidden = !cfg;
  $('cnMsg').textContent = cfg ? `Signed in to ${cfg.owner}/${cfg.repo} on this device.` : 'Sign in once on each device you want to add photos from.';
  $('cnDlg').showModal();
}
$('cnForm').addEventListener('submit', async e => {
  const v = e.submitter?.value;
  if (v === 'cancel') return;
  e.preventDefault();
  if (v === 'out') {
    if (busy()) { $('cnMsg').textContent = 'Wait for saving to finish first.'; return; }
    try { localStorage.removeItem(CFG_KEY); } catch {}
    cfg = null; app.editor = false; app.db = app.assets = null;
    $('cnDlg').close(); setSync(''); await loadPublic(); toast('Signed out on this device'); return;
  }
  const next = { owner: $('cnOwner').value.trim(), repo: $('cnRepo').value.trim(), branch: $('cnBranch').value.trim() || 'main', token: $('cnToken').value.trim() || cfg?.token || '' };
  if (!next.owner || !next.repo || !next.token) { $('cnMsg').textContent = 'Fill in your username, repo and token.'; return; }
  $('cnMsg').textContent = 'Checking…';
  const prev = cfg; cfg = next;
  try {
    // Checking the repo only shows what your *account* may do, so also check the *token*
    // can write: save a tiny empty file object. Nothing points to it, so the repo doesn't change.
    await gh('');
    try { await gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: '', encoding: 'utf-8' }) }); }
    catch (err) {
      if (err.status === 409) throw new Error('Your repo is still empty. Upload the site files to GitHub first, then sign in again.');
      if (err.status === 403 || err.status === 404) throw new Error(NO_WRITE);
      throw err;
    }
    try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch { throw new Error('This browser won’t remember the sign-in (private mode?).'); }
    knownRepo = { owner: cfg.owner, repo: cfg.repo, branch: cfg.branch };
    try { localStorage.setItem(REPO_KEY, JSON.stringify(knownRepo)); } catch {}
    $('cnDlg').close(); await loadOwner(); toast('Signed in. You can add photos now.');
  } catch (err) {
    cfg = prev;
    $('cnMsg').textContent = err.status === 401 ? 'GitHub didn’t accept that token.' : err.status === 404 ? 'Repo not found, or the token can’t see it.' : err.message;
  }
});

/* ---------- loading ---------- */
/** Visitors: read data/site.json from the site.
    Opened from your computer, there's no site to read from, so it reads the repo on GitHub
    instead (once you've signed in on this computer before). */
async function loadPublic() {
  const url = local ? (knownRepo ? rawOf(knownRepo, MPATH) : null) : MPATH + '?t=' + Date.now();
  try {
    if (!url) throw new Error('no repo yet');
    const r = await fetch(url, { cache: 'no-store' });
    view = M = r.ok ? norm(await r.json()) : empty();
  } catch {
    view = M = empty();
    if (local) toast('Opened from your computer. Tap Owner and sign in to load your photos from GitHub.', 8000);
  }
  publish();
}
/** Owner: read straight from GitHub so it's always up to date. */
async function loadOwner() {
  try {
    const { man } = await readRemote();
    M = man; view = structuredClone(M); ops.forEach(o => apply(view, o));
    app.editor = true; app.db = db; app.assets = assets; setSync('Signed in');
    publish();
  } catch (e) {
    app.editor = false; app.db = app.assets = null;
    toast(e.status === 401 ? 'Your GitHub token expired or was removed. Sign in again with the Owner button.' : 'Couldn’t reach GitHub: ' + e.message, 7000);
    await loadPublic();
  }
}

/** Every file in the repo with its size, for the Storage screen (owner only).
    repoKB is GitHub's own total, which also counts deleted files kept in the repo's history. */
async function repoFiles() {
  if (!cfg) throw new Error('Sign in first');
  const [tree, repo] = await Promise.all([gh('/git/trees/' + encodeURIComponent(cfg.branch) + '?recursive=1'), gh('')]);
  return { files: tree.tree.filter(t => t.type === 'blob').map(t => ({ path: t.path, size: t.size || 0 })), truncated: !!tree.truncated, repoKB: repo.size || 0 };
}

const initStorage = () => (cfg ? loadOwner() : loadPublic());
