'use strict';
/* The full-screen "+" menu: sections on the left, albums in big type on the right.
   Hovering an album shows a fan of its photos (see peek.js). */

const SECTIONS = [['home', 'Index'], ['albums', 'Albums'], ['favorites', 'Favorites'], ['years', 'Years'], ['map', 'Map'], ['tags', 'Tags'], ['about', 'About']];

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
  if ($('lb').hidden) document.body.style.overflow = '';
}
const menuOpen = () => !$('menu').hidden;
