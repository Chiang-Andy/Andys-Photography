'use strict';
/* Owner-only dialogs: creating/editing albums, writing notes for the Latest page,
   and site settings (name, intro, about, contact, print border, comments). */

/* ---------- albums ---------- */
function albumDialog(a) {
  $('alTitle').textContent = a ? 'Edit album' : 'New album';
  $('alName').value = a?.name || ''; $('alDesc').value = a?.desc || '';
  $('alDel').hidden = !a;
  openDialog('alDlg', async v => {
    if (v === 'del' && a) {
      if (!await ask(`Delete “${a.name}”?`, 'The album is removed. Its photos stay on your site and in any other albums.')) return;
      await app.db.doc('albums/' + a.id).delete();
      for (const p of S.photos.filter(p => (p.albums || []).includes(a.id)))
        await app.db.doc('photos/' + p.id).update({ albums: p.albums.filter(x => x !== a.id) });
      location.hash = 'albums'; toast('Album deleted');
      return;
    }
    if (v !== 'ok') return;
    const name = $('alName').value.trim(), desc = $('alDesc').value.trim(); if (!name) return;
    if (a) await app.db.doc('albums/' + a.id).update({ name, desc });
    else { const id = newId(); await app.db.doc('albums/' + id).set({ name, desc, created: Date.now(), cover: '' }); location.hash = 'a-' + id; }
  });
}

/* ---------- notes for the Latest page ---------- */
function noteDialog(n) {
  $('noteTitle').textContent = n ? 'Edit note' : 'New note';
  $('noteHead').value = n?.title || ''; $('noteBody').value = n?.body || '';
  $('noteDate').value = isoDay(n?.date || Date.now());
  $('noteAlbum').innerHTML = '<option value="">No album</option>' + albumsSorted().map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  $('noteAlbum').value = n?.album || '';
  $('noteDel').hidden = !n;
  openDialog('noteDlg', async v => {
    if (v === 'del' && n) { if (await ask('Delete this note?', 'It will be removed from the Latest page.')) await app.db.doc('posts/' + n.id).delete(); return; }
    if (v !== 'ok') return;
    const title = $('noteHead').value.trim(); if (!title) return;
    const data = { title, body: $('noteBody').value.trim(), date: $('noteDate').value ? fromDay($('noteDate').value) : Date.now(), album: $('noteAlbum').value };
    await app.db.doc('posts/' + (n?.id || newId())).set(data);
    toast('Note saved');
  });
}

/* ---------- site settings ---------- */
function siteDialog() {
  const s = site(), g = s.giscus;
  $('siteName').value = s.title; $('siteTag').value = S.site.tagline || ''; $('siteIntro').value = s.intro;
  $('siteAbout').value = s.about; $('siteIg').value = s.instagram; $('siteEmail').value = s.email; $('sitePrint').checked = !!s.print;
  $('gRepo').value = g.repo || ''; $('gRepoId').value = g.repoId || ''; $('gCat').value = g.category || ''; $('gCatId').value = g.categoryId || '';
  openDialog('siteDlg', async v => {
    if (v === 'scan') return scanDialog();
    if (v !== 'ok') return;
    await app.db.doc('site/settings').set({
      title: $('siteName').value.trim() || site().title,
      tagline: $('siteTag').value.trim(),
      intro: $('siteIntro').value.trim(),
      about: $('siteAbout').value.trim(),
      instagram: $('siteIg').value.trim(),
      email: $('siteEmail').value.trim(),
      print: $('sitePrint').checked,
      giscus: { repo: $('gRepo').value.trim(), repoId: $('gRepoId').value.trim(), category: $('gCat').value.trim(), categoryId: $('gCatId').value.trim() },
    });
    toast('Site settings saved');
  });
}
