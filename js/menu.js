'use strict';
/* The full-screen "+" menu: sections on the left, albums in big type on the right,
   with the album's cover appearing behind the list on hover (computer only). */

const SECTIONS = [['home', 'Index'], ['albums', 'Albums'], ['latest', 'Latest'], ['years', 'Years'], ['tags', 'Tags'], ['about', 'About']];

function openMenu(currentPage) {
  $('msec').innerHTML = SECTIONS.map(([k, label]) => `<a href="#${k}"${k === currentPage ? ' aria-current="page"' : ''}>${label}</a>`).join('') +
    `<p class="cap mu">${S.photos.length} photos · ${S.albums.length} albums · ${allTags().length} tags</p>` +
    `<button class="lk cap" data-act="connect">${app.editor ? 'Owner: signed in · sign out' : 'Owner sign-in'}</button>`;
  $('malb').innerHTML = albumRows(app.editor) || '<li class="mu">No albums yet.</li>';
  $('menu').hidden = false;
  document.body.style.overflow = 'hidden';
  $('menu').querySelector('.close').focus();
}
function closeMenu() {
  if ($('menu').hidden) return;
  $('menu').hidden = true;
  $('mprev').classList.remove('on');
  if ($('lb').hidden) document.body.style.overflow = '';
}
const menuOpen = () => !$('menu').hidden;

/* Cover preview on hover, for the menu and for the Albums / Years pages. */
document.addEventListener('pointerover', e => {
  const row = e.target.closest?.('.arow[data-cover]');
  const pv = menuOpen() ? $('mprev') : $('aprev');
  if (!pv) return;
  if (row && row.dataset.cover) { if (pv.getAttribute('src') !== row.dataset.cover) pv.src = row.dataset.cover; pv.classList.add('on'); }
  else if (!e.target.closest?.('.alist, .malb')) pv.classList.remove('on');
});
