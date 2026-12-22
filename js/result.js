// The result page and the gallery under it.
import {Store, sampleCreature, nameOf, fillStack, creaturePng} from './creatures.js';
import {isMobile} from './chrome.js';
import {cutPoints} from './points.js';
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');
let current = null;

export const currentCreature = () => current ?? Store.creatures()[0] ?? sampleCreature;

// Long names shrink to stay on the page
function fit(el, max) {
  el.style.transform = '';
  const span = document.createRange(); span.selectNodeContents(el);
  const w = span.getBoundingClientRect().width, room = max * parseFloat(getComputedStyle(document.documentElement).fontSize);
  if (w > room) el.style.transform = `scale(${room / w})`;
}
const setName = c => { $('result-name').textContent = nameOf(c); document.fonts.ready.then(() => { fit($('result-name'), isMobile() ? 3.42 : 5.2); cutPoints(); }); };

export function showResult(c, deal) {
  const stack = $('result-stack');
  if (deal || c !== current || !stack.childElementCount) {
    current = c;
    fillStack(stack, c);
    stack.classList.toggle('dealt', !!deal);
  }
  setName(c);
}

// Click the stack: the top sheet goes to the back and another creature is on top
function shuffle() {
  const all = [...Store.creatures(), sampleCreature], stack = $('result-stack');
  if (all.length < 2 || stack.classList.contains('shuffle')) return;
  const next = all[(all.findIndex(c => c.id === current.id) + 1) % all.length];
  fillStack(stack, current, next);
  const done = () => { stack.classList.remove('shuffle'); fillStack(stack, next); current = next; setName(next); };
  if (still.matches) return done();
  stack.classList.remove('dealt'); stack.classList.add('shuffle');
  setTimeout(done, 600);
}
$('result-stack').addEventListener('click', shuffle);

export function renderGallery() {
  const mine = Store.creatures(), list = [...mine];
  while (list.length < 6 || list.length % 3) list.push(sampleCreature);
  const box = $('gallery-list');
  box.style.setProperty('--rows', Math.ceil(list.length / 3)); box.style.setProperty('--count', list.length);
  box.replaceChildren(...list.map((c, i) => {
    const a = document.createElement('a'); a.href = '#result'; a.className = 'item' + (i % 6 === 4 ? ' alt' : '');
    a.style.cssText = `--i:${i};--row:${Math.floor(i / 3)};--col:${2 - i % 3}`;
    const h = document.createElement('h2'); h.textContent = nameOf(c);
    const s = document.createElement('div'); s.className = 'stack'; fillStack(s, c);
    a.append(h, s);
    a.addEventListener('click', e => { e.preventDefault(); showResult(c, true); scrollTo({top: 0, behavior: still.matches ? 'instant' : 'smooth'}); });
    return a;
  }));
  document.fonts.ready.then(() => box.querySelectorAll('h2').forEach(h => fit(h, isMobile() ? 3.2 : 3.3))).then(cutPoints);
}

/* ---------- Save and share ---------- */
const flash = (btn, text) => {
  const s = btn.firstElementChild, was = btn.dataset.label ??= s.textContent;
  s.textContent = text; clearTimeout(btn.timer); btn.timer = setTimeout(() => { s.textContent = was; }, 1600);
};
async function save() {
  const c = currentCreature(), blob = await creaturePng(c), filename = nameOf(c) + '.png';
  if (window.claude?.use) {                       // preview inside Claude
    const dl = await window.claude.use('downloads');
    if (dl) { try { await dl.save({filename, data: blob}); } catch { /* viewer said no */ } return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function share() {
  const c = currentCreature(), title = nameOf(c), file = new File([await creaturePng(c)], title + '.png', {type: 'image/png'});
  try {
    if (navigator.canShare?.({files: [file]})) return await navigator.share({files: [file], title});
  } catch (e) { if (e.name === 'AbortError') return; }
  try { await navigator.clipboard.write([new ClipboardItem({'image/png': file})]); flash($('share'), 'הועתק'); }
  catch { save(); }
}
$('save').addEventListener('click', save);
$('share').addEventListener('click', share);
