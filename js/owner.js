'use strict';
/* Owner-only dialogs: creating/editing albums and site settings (name, intro, about, contact, print border, comments). */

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

/* ---------- site settings ---------- */
function siteDialog() {
  const s = site(), g = s.giscus;
  $('siteName').value = s.title; $('siteTag').value = S.site.tagline || ''; $('siteIntro').value = s.intro;
  $('siteAbout').value = s.about; $('siteIg').value = s.instagram; $('siteEmail').value = s.email; $('sitePrint').checked = !!s.print;
  $('gRepo').value = g.repo || ''; $('gRepoId').value = g.repoId || ''; $('gCat').value = g.category || ''; $('gCatId').value = g.categoryId || '';
  fillPreviewPicker();
  openDialog('siteDlg', async v => {
    if (v === 'scan') return scanDialog();
    if (v !== 'ok') return;
    await app.db.doc('site/settings').set({
      ...S.site,   // keep anything not in this form (e.g. which photo the link preview uses)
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
