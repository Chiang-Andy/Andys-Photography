'use strict';
/* Small helpers used across the site. */

/** Find an element by id. */
const $ = id => document.getElementById(id);

/** Make text safe to put inside HTML (stops names or captions breaking the page). */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** 7 -> "07" */
const pad2 = n => String(n).padStart(2, '0');

/** plural(1) -> "1 photo", plural(3, 'album') -> "3 albums" */
const plural = (n, word = 'photo') => `${n} ${word}${n === 1 ? '' : 's'}`;

/** A short random id for new photos, albums and notes. */
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Turn a tag like "Night Out" into a link-safe word like "night-out". */
const slug = t => {
  const s = String(t).toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return s || 'tag-' + [...String(t)].map(c => c.codePointAt(0).toString(36)).join('');
};

/** True when the visitor has asked their device for less motion. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** "June 14, 2024" style date. */
const fmtDate = (ts, opts = { year: 'numeric', month: 'long', day: 'numeric' }) => ts ? new Date(ts).toLocaleDateString(undefined, opts) : '';

/** A date as yyyy-mm-dd for date inputs, in local time. */
const isoDay = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; };

/** yyyy-mm-dd from a date input -> timestamp at noon local time. */
const fromDay = v => { const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d, 12).getTime(); };

/** Fade an image in once it has loaded. */
const fadeIn = img => {
  if (img.complete && img.naturalWidth) img.classList.add('ld');
  else img.addEventListener('load', () => img.classList.add('ld'), { once: true });
};

/** Split a word into letters that rise in one by one (used for big titles). */
const letters = (text, max = 60) => {
  let k = 0;
  return String(text).split(' ').map(w => `<span class="w">${[...w].map(ch => `<span class="c" style="--k:${Math.min(k++, max)}">${esc(ch)}</span>`).join('')}</span>`).join(' ');
};

/** Show a short message at the bottom of the screen. */
function toast(text, ms = 3200) {
  const el = $('toast');
  el.textContent = text; el.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (el.hidden = true), ms);
}

/** Ask a yes/no question in a dialog. Resolves true if they pressed the main button. */
function ask(title, message, okLabel = 'Delete') {
  return new Promise(resolve => {
    $('askT').textContent = title; $('askM').textContent = message; $('askOk').textContent = okLabel;
    const d = $('askDlg'); d.returnValue = ''; d.showModal();
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
  });
}

/** Open a <dialog> and run a callback with the button value when it closes. */
function openDialog(id, onClose) {
  const d = $(id); d.returnValue = ''; d.showModal();
  d.addEventListener('close', () => onClose(d.returnValue), { once: true });
}
