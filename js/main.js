// Entry point: routing between the Figma frames.
import {drawGrid, buildTicker, startIcons, inkHover} from './chrome.js';
import {cutPoints} from './points.js';
import {Studio} from './studio.js';
import {Store} from './store.js';
import {melt} from './transition.js';
import {showResult, renderGallery, currentCreature} from './result.js';

const root = document.documentElement;
const $ = id => document.getElementById(id);
const PART_NAMES = {head: 'הראש', body: 'הגוף', legs: 'הרגליים'};

const studio = new Studio({onFold: () => $('name-it').showModal()});
let part = 'body', saving = false;

// The page to show. Kept here as well as in the address, because some previews block address changes.
let target = location.hash.slice(1) || 'home';

function route() {
  const hash = target;
  const [name, detail] = hash.split('-');
  const page = {gallery: 'result'}[name] ?? name;
  const known = document.querySelector(`[data-page="${CSS.escape(page)}"]`) ? page : 'home';

  document.querySelectorAll('dialog[open]').forEach(d => d.close());
  document.querySelectorAll('.view').forEach(v => { v.hidden = v.dataset.page !== known; });
  root.dataset.view = known;
  drawGrid();
  studio.stop();

  if (known === 'draw') {
    part = PART_NAMES[detail] ? detail : 'body';
    $('board').dataset.part = part;            // shows the join marks for this part
    $('part-name').textContent = PART_NAMES[part];
    studio.reset(); saving = false;
    Store.begin(part);
  }
  if (known === 'result') { showResult(currentCreature()); renderGallery(); }

  if (name === 'gallery') $('gallery-list').scrollIntoView({behavior: 'instant'});
  else scrollTo(0, 0);
  cutPoints();
}

// Change page through the grain. Clicks made meanwhile are picked up at the end.
let busy = false, again = false;
const viewOf = hash => ({gallery: 'result'}[hash] ?? (hash || 'home'));
let shown = null;
async function navigate() {
  if (busy) { again = true; return; }
  const next = viewOf(target);
  if (next === shown) { route(); }
  else {
    busy = true; shown = next;
    try { await melt(route); } finally { busy = false; }
  }
  if (again) { again = false; if (viewOf(target) !== shown) return navigate(); }
  explain();
}
function explain() { if (root.dataset.view === 'draw' && !studio.running && !studio.folded && !$('how').open) { $('how').showModal(); $('how').focus(); } }

// Leaving the drawing page with something on the paper: ask first, the drawing would be lost
let pending = null;
const losing = hash => root.dataset.view === 'draw' && viewOf(hash.split('-')[0]) !== 'draw' && studio.items.length > 0 && !studio.folded;
$('leave-stay').addEventListener('click', () => $('leave').close());
$('leave-go').addEventListener('click', () => { const hash = pending; pending = null; $('leave').close(); go(hash, true); });
$('leave').addEventListener('close', () => { studio.hold('leave', false); pending = null; });
function askToLeave(hash) { pending = hash; studio.hold('leave', true); if (!$('leave').open) $('leave').showModal(); $('leave').focus(); }

const go = (hash, sure) => {
  if (!sure && losing(hash)) return askToLeave(hash);
  target = hash;
  try { if (location.hash !== '#' + hash) location.hash = hash; } catch { /* address blocked in this preview */ }
  navigate();
};

// "Scroll down for all the creatures": same page, so glide there
document.querySelector('.more').addEventListener('click', e => {
  e.preventDefault();
  $('gallery-list').scrollIntoView({behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'});
});

$('start').addEventListener('click', () => $('how').close());
$('how').addEventListener('close', () => { if (root.dataset.view === 'draw') studio.start(); });
// The drawing is folded but not saved yet: this pop-up does not close with Esc (a second Esc closes it in Chrome, so it reopens)
$('name-it').addEventListener('cancel', e => e.preventDefault());
$('name-it').addEventListener('close', () => { if (!saving && root.dataset.view === 'draw' && studio.folded) $('name-it').showModal(); });

async function saveName() {
  if (!$('name-it').open || saving) return;
  saving = true;                                            // until the next drawing begins
  const word = $('word').value.trim().split(/\s+/)[0];
  $('word').value = '';
  $('name-it').close();
  const image = await studio.export();                      // null when the paper is empty
  showResult(Store.add(part, image, word), true);           // an empty paper is shown but not saved
  go('result');
}
// A plain button, not a form: file previews block form submission
$('save-name').addEventListener('click', saveName);
$('word').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); saveName(); } });

addEventListener('hashchange', () => {        // back and forward buttons
  const hash = location.hash.slice(1) || 'home';
  if (hash === target) return;
  if (losing(hash)) { history.pushState(null, '', '#' + target); return askToLeave(hash); }   // stay here until they answer
  target = hash; navigate();
});
document.addEventListener('click', e => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
  e.preventDefault(); go(a.hash.slice(1));
});
addEventListener('resize', drawGrid);

buildTicker();
startIcons();
inkHover();
shown = viewOf(target);
route();
explain();
