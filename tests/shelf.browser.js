// The shelf, the sleeves, and every "what if it goes wrong": nothing unsaved may stay on screen, and everything can be undone.
import { ADMIN_HASH } from './config.js';
const w = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);
const r = { failed: [], passed: 0 };
const check = (name, ok, got) => { if (ok) r.passed++; else r.failed.push(`${name}${got === undefined ? '' : `: ${JSON.stringify(got)}`}`); };
const words = el => el.querySelector('.words .vh')?.textContent;
const spines = () => [...document.querySelectorAll('#grid .spine strong')].map(x => x.textContent);
const button = (el, label) => [...el.querySelectorAll('button')].find(b => b.textContent.trim() === label);
const go = async hash => { location.hash = hash; await w(250); };

async function visitor() {
  check('featured box stands first', $('shelf-row').firstChild.getAttribute('aria-label').startsWith('Harbour at dawn'));
  check('series is one box set', document.querySelectorAll('.of-set').length === 1);
  $('search').value = 'road'; $('search').dispatchEvent(new Event('input')); await w(50);
  check('search finds episodes too', spines().length === 4, spines());
  $('search').value = 'zzz'; $('search').dispatchEvent(new Event('input')); await w(50);
  check('no match says so', words($('empty')) === 'No tape called that', words($('empty')));
  button($('empty'), 'Show everything').click(); await w(50);
  check('and leads back', spines().length === 6 && !$('search').value, spines());
  button($('pills'), 'My List').click(); await w(50);
  check('empty list explains itself', words($('empty')) === 'Your list is blank', words($('empty')));
  button($('empty'), 'Back to the shelf').click();
  button($('pills'), 'Travel').click(); await w(50);
  check('category', spines().length === 3, spines());

  await go('#/watch/v1');
  const start = document.body.dataset.theme;
  const other = start === 'pine' ? 'cobalt' : 'pine';
  $('swatches').querySelector(`[data-id=${other}]`).click();
  check('a visitor can try a sleeve', document.body.dataset.theme === other);
  check('without saving it for everyone', window.__saves === 0);
  await go('#/watch/v1/bubblegum-wow');
  check('a shared link brings its sleeve', document.body.dataset.theme === 'bubblegum' && $('stickers').querySelector('[data-id=wow]').getAttribute('aria-pressed') === 'true');
  $('look-reset').click();
  check('and can be put back', document.body.dataset.theme === start && location.hash === '#/watch/v1');
  await go('#/watch/v1/%22%3E'); check('a broken link still opens', $('watch-title').textContent.startsWith('Harbour at dawn'));
  $('list-btn').click(); await w(50);
  check('My List says what happened', $('toast-text').textContent === 'Added to My List.');
  $('toast-btn').click(); check('and undoes it', $('list-btn').textContent === '+ My List');

  const v = $('video');
  if (await fetch('sample.mp4').then(x => x.ok)) {
    await w(500); v.currentTime = 2; await w(200);
    Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
    v.dispatchEvent(new Event('error'));
    check('a dropped connection keeps the place', words($('stage-msg')) === 'The tape slipped' && !!button($('stage-msg'), 'Try again'), $('stage-msg').textContent);
    delete navigator.onLine; window.dispatchEvent(new Event('online')); await w(400);
    check('and carries on when back online', $('stage-msg').hidden);
  }
  v.dispatchEvent(new Event('error'));
  check('an unplayable file offers the spare copy', words($('stage-msg')) === 'The tape got chewed');
  button($('stage-msg'), 'Play the spare copy').click(); check('which opens', !$('drive-frame').hidden && $('stage-msg').hidden);
  $('drive-back').click();
  await go('#/watch/v2'); v.dispatchEvent(new Event('ended')); await w(1100);
  check('the end names what is next', words($('next-card')) === 'Rewound. next up in 4', words($('next-card')));
  button($('next-card'), 'Stay here').click(); check('and can be stopped', $('next-card').hidden);
  await go('#/watch/v7'); v.dispatchEvent(new Event('ended'));
  check('the last tape has a way out', !!button($('next-card'), 'Watch it again') && !!button($('next-card'), 'Back to the shelf'));
}

async function owner() {
  await go('#/admin'); $('signin-btn').click(); await w(300);
  const row = title => [...document.querySelectorAll('.admin-row')].find(x => x.querySelector('strong').textContent === title);
  const edit = title => button(row(title), 'Edit').click();
  edit('Piano session'); $('e-title').value = 'Piano recital'; $('e-swatches').querySelector('[data-id=tomato]').click(); $('e-save').click(); await w(200);
  check('an edit is saved and named', !!row('Piano recital') && $('toast-text').textContent === 'Saved “Piano recital”.', $('toast-text').textContent);
  $('toast-btn').click(); await w(200); check('and can be undone', !!row('Piano session'));

  window.__fail = 'offline';
  edit('Piano session'); $('e-title').value = 'Lost title'; $('e-save').click(); await w(200);
  check('a failed save says so and keeps the window open', $('edit').open && /^Not saved yet/.test($('e-error').textContent), $('e-error').textContent);
  check('keeps what was typed', $('e-title').value === 'Lost title');
  window.__fail = ''; $('e-cancel').click(); await go('#/'); await go('#/admin');
  check('and the shelf never shows it', !!row('Piano session') && !row('Lost title'));
  window.__fail = 'signedout';
  edit('Piano session'); $('e-title').value = 'Second try'; $('e-save').click(); await w(200);
  check('a sign-in that ran out offers signing in', !$('e-signin').hidden);
  window.__fail = ''; $('e-signin').click(); await w(300); $('e-save').click(); await w(300);
  check('and then the same edit saves', !!row('Second try'));

  button(row('Mountain road'), 'Remove').click(); $('dialog-ok').click(); await w(300);
  check('removing works', !row('Mountain road') && window.__binned?.includes('v2'));
  $('toast-btn').click(); await w(300);
  check('and can be undone, file and all', !!row('Mountain road') && !window.__binned.includes('v2'));

  await go('#/watch/v3'); const saves = window.__saves, was = document.body.dataset.theme;
  const other = was === 'pine' ? 'cobalt' : 'pine';
  $('swatches').querySelector(`[data-id=${other}]`).click(); await w(900);
  check("the owner's sleeve is saved for everyone", window.__saves === saves + 1 && /Everyone/.test($('look-note').textContent), $('look-note').textContent);
  window.__fail = 'offline'; $('swatches').querySelector('[data-id=blackout]').click(); await w(900);
  check('a sleeve that did not save goes back', document.body.dataset.theme === other && /Not saved/.test($('look-note').textContent), $('look-note').textContent);
  window.__fail = '';
}

(async () => {
  // Opens the manage page without the password: the stand-in for Drive holds nothing worth guarding.
  if (!sessionStorage.ready) { sessionStorage.ready = 1; localStorage.clear(); localStorage.setItem('reelbox.admin', JSON.stringify(ADMIN_HASH)); location.reload(); return; }
  try { await w(700); await visitor(); await owner(); } catch (e) { r.failed.push(String(e.stack || e)); }
  const pre = document.createElement('pre'); pre.id = 'result'; pre.hidden = true; pre.textContent = JSON.stringify(r, null, 1); document.body.appendChild(pre);
})();
