'use strict';
/* Select mode (owner): ☰ → Select on any page of photos.
   The page switches to the grid; tap photos to pick them (a tick appears), then use the bar at
   the bottom: Select all, Favorite, Tags…, Album…, Delete, Done. Changes to many photos are
   saved together in one go. */

const SEL = (() => {
  let prevMode = 'reel';
  const picked = () => S.photos.filter(p => app.selected.has(p.id));

  function start() {
    if (!app.editor) return;
    app.selecting = true; app.selected = new Set();
    prevMode = app.vmode; app.vmode = 'grid';
    document.body.classList.add('selecting');
    $('selbar').hidden = false;
    app.render('top'); update();
  }
  function stop(redraw = true) {
    if (!app.selecting) return;
    app.selecting = false; app.selected = new Set();
    app.vmode = prevMode;
    document.body.classList.remove('selecting');
    $('selbar').hidden = true;
    if (redraw) app.render('top');
  }
  function toggle(id) {
    app.selected.has(id) ? app.selected.delete(id) : app.selected.add(id);
    document.querySelectorAll(`.tile[data-id="${CSS.escape(id)}"]`).forEach(t => t.classList.toggle('picked', app.selected.has(id)));
    update();
  }
  /** Refresh the count and which buttons make sense. */
  function update() {
    const n = app.selected.size, ps = picked();
    $('selCount').textContent = n ? `${plural(n)} selected` : 'Tap photos to select';
    $('selbar').querySelectorAll('[data-sel]:not([data-sel=all]):not([data-sel=done])').forEach(b => (b.disabled = !n));
    const allOnPage = app.current.length && app.current.every(p => app.selected.has(p.id));
    $('selbar').querySelector('[data-sel=all]').textContent = allOnPage ? 'Select none' : 'Select all';
    $('selbar').querySelector('[data-sel=fav]').textContent = n && ps.every(p => p.fav) ? 'Unfavorite' : 'Favorite';
  }
  /** Redraw ticks after the grid is redrawn (e.g. after a save). */
  function refresh() {
    if (!app.selecting) return;
    for (const id of [...app.selected]) if (!S.photos.some(p => p.id === id)) app.selected.delete(id);
    document.querySelectorAll('.tile[data-id]').forEach(t => t.classList.toggle('picked', app.selected.has(t.dataset.id)));
    update();
  }

  async function act(what) {
    const ps = picked(), n = ps.length;
    if (what === 'done') return stop();
    if (what === 'all') {
      const allOnPage = app.current.every(p => app.selected.has(p.id));
      app.current.forEach(p => (allOnPage ? app.selected.delete(p.id) : app.selected.add(p.id)));
      return refresh();
    }
    if (!n) return;
    if (what === 'fav') {
      const on = !ps.every(p => p.fav), now = Date.now();
      for (const [k, p] of ps.entries()) await app.db.doc('photos/' + p.id).update(on ? { fav: true, favAt: now + k } : { fav: false });
      return toast(on ? `Added ${plural(n)} to Favorites` : `Removed ${plural(n)} from Favorites`);
    }
    if (what === 'tags') return tagsDialog(ps);
    if (what === 'album') return albumDialog(ps);
    if (what === 'del') {
      if (!await ask(`Delete ${plural(n)}?`, 'They will be removed from every album and from your site. This can’t be undone.')) return;
      for (const p of ps) {
        await app.db.doc('photos/' + p.id).delete();
        for (const id of [p.full, p.thumb]) if (id) app.assets?.delete(id).catch(() => {});
      }
      app.selected.clear(); update();
      return toast(`Deleted ${plural(n)}`);
    }
  }

  /* Tags: add some to every selected photo, and/or remove ones they have. */
  function tagsDialog(ps) {
    const have = new Map();
    for (const p of ps) for (const t of p.tags || []) { const k = slug(t); if (!have.has(k)) have.set(k, { name: t, count: 0 }); have.get(k).count++; }
    $('btTitle').textContent = `Tags for ${plural(ps.length)}`;
    $('btAdd').value = '';
    $('btHave').innerHTML = have.size
      ? `<p class="msg">Tick a tag to remove it from these photos:</p>` + [...have.entries()].map(([k, t]) => `<label><input type="checkbox" value="${esc(k)}">${esc(t.name)} <small class="mu">on ${t.count}</small></label>`).join('')
      : '';
    openDialog('btDlg', async v => {
      if (v !== 'ok') return;
      const add = parseTags($('btAdd').value);
      const drop = new Set([...$('btHave').querySelectorAll('input:checked')].map(i => i.value));
      let changed = 0;
      for (const p of ps) {
        const cur = (p.tags || []).filter(t => !drop.has(slug(t)));
        const next = parseTags([...cur, ...add].join(','));
        if (JSON.stringify(next) !== JSON.stringify(p.tags || [])) { await app.db.doc('photos/' + p.id).update({ tags: next }); changed++; }
      }
      toast(changed ? `Updated tags on ${plural(changed)}` : 'No changes');
    });
  }

  /* Albums: add the selected photos to an album (or a new one), or take them out of this one. */
  function albumDialog(ps) {
    const here = (location.hash.match(/^#a-(.+)/) || [])[1];
    const cur = here && albumById(decodeURIComponent(here));
    $('baTitle').textContent = `Album for ${plural(ps.length)}`;
    $('baPick').innerHTML = albumsSorted().map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('') + '<option value="__new">＋ New album…</option>';
    if (cur) $('baPick').value = albumsSorted().find(a => a.id !== cur.id)?.id || '__new';
    $('baNewWrap').hidden = $('baPick').value !== '__new'; $('baNew').value = '';
    $('baRemove').hidden = !cur;
    if (cur) $('baRemove').textContent = `Remove from ${cur.name}`;
    openDialog('baDlg', async v => {
      if (v === 'remove' && cur) {
        for (const p of ps) if ((p.albums || []).includes(cur.id)) await app.db.doc('photos/' + p.id).update({ albums: p.albums.filter(x => x !== cur.id) });
        app.selected.clear(); update();
        return toast(`Removed ${plural(ps.length)} from ${cur.name}`);
      }
      if (v !== 'add') return;
      let id = $('baPick').value;
      if (id === '__new') {
        const name = $('baNew').value.trim(); if (!name) return toast('Give the new album a name');
        id = newId(); await app.db.doc('albums/' + id).set({ name, desc: '', created: Date.now(), cover: '' });
      }
      let added = 0;
      for (const p of ps) if (!(p.albums || []).includes(id)) { await app.db.doc('photos/' + p.id).update({ albums: [...(p.albums || []), id] }); added++; }
      toast(`Added ${plural(added)} to ${albumById(id)?.name || 'the album'}`);
    });
  }
  $('baPick').addEventListener('change', () => { $('baNewWrap').hidden = $('baPick').value !== '__new'; });
  $('selbar').addEventListener('click', e => { const b = e.target.closest('[data-sel]'); if (b && !b.disabled) act(b.dataset.sel); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && app.selecting && !document.querySelector('dialog[open]')) stop(); });

  return { start, stop, toggle, refresh };
})();

const startSelect = SEL.start;
const stopSelect = SEL.stop;
const toggleSelect = SEL.toggle;
const refreshSelect = SEL.refresh;
