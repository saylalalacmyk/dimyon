// The result page and the gallery under it.
import {Store} from './store.js';
import {sampleCreature, nameOf, fillStack, creaturePng} from './creatures.js';
import {isMobile} from './chrome.js';
const $ = id => document.getElementById(id);
const still = matchMedia('(prefers-reduced-motion: reduce)');
let current = null;

const nobody = () => !current || current === sampleCreature;
export const currentCreature = () => nobody() ? Store.creatures()[0] ?? sampleCreature : current;

// Long names shrink to stay on the page. All are measured together, then all are changed: one layout, not one per name
function fit(els, max) {
  const room = max * parseFloat(getComputedStyle(document.documentElement).fontSize), range = document.createRange();
  els.forEach(el => { el.style.transform = ''; });
  const wide = els.map(el => { range.selectNodeContents(el); return range.getBoundingClientRect().width; });
  els.forEach((el, i) => { if (wide[i] > room) el.style.transform = `scale(${room / wide[i]})`; });
}
const setName = c => { $('result-name').textContent = nameOf(c); document.fonts.ready.then(() => fit([$('result-name')], isMobile() ? 3.42 : 5.2)); };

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
  const list = Store.creatures(), all = list.length > 1 ? list : [...list, sampleCreature], stack = $('result-stack');
  if (all.length < 2 || stack.classList.contains('shuffle')) return;
  const next = all[(all.findIndex(c => c.id === current.id) + 1) % all.length];
  fillStack(stack, current, next);
  const from = current, done = () => { if (current !== from) return stack.classList.remove('shuffle'); stack.classList.remove('shuffle'); fillStack(stack, next); current = next; setName(next); };
  if (still.matches) return done();
  stack.classList.remove('dealt'); stack.classList.add('shuffle');
  setTimeout(done, 600);
}
$('result-stack').addEventListener('click', shuffle);

/* ---------- Gallery ---------- */
// Each card's look (its two sheets' angles and where its name sits) comes from the "07 · Gallery" frames:
// desktop repeats a 3 × 2 pattern, mobile a single column. CSS angles = minus Figma's.
// Offsets are from the centre of the front sheet, in Figma pixels.
const DESK_LOOK = [
  // row 1, columns left → right
  [{b: [3.51, -3.9], br: -1.06, fr: 5.12, n: [173.61, 234]}, {b: [3.51, -3.9], br: -1.06, fr: -4.85, n: [175.61, 234]}, {b: [3.51, -3.9], br: -1.06, fr: 2.48, n: [175.61, 234]}],
  // row 2
  [{b: [-3.51, -3.9], br: 1.06, fr: -2.48, n: [181.14, 238.34]}, {b: [-3.51, -3.9], br: 1.06, fr: 4.85, n: [193.14, 238.34]}, {b: [-3.51, -3.9], br: 1.06, fr: -5.12, n: [183.14, 238.34]}],
];
const MOBILE_TURN = [4.04, -4.85, 2.48, -5.12, -2.48, 5.12];
function look(i) {
  if (isMobile()) return {ux: 3.19 + i % 2 * .49, uy: -3.56, ur: -1.06, or: MOBILE_TURN[i % 6], nr: 149.04, nt: -265.82};
  const row = Math.floor(i / 3), col = 2 - i % 3, l = DESK_LOOK[row % 2][col];
  return {ux: l.b[0], uy: l.b[1], ur: l.br, or: l.fr, nr: l.n[0], nt: l.n[1]};
}

// Desktop: 3 a row, as in the Figma frame; cards drop onto the table together, row by row.
// Tablet: 2 a row, phone: 1; cards slide in from the sides.
function grid() {
  const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 100;
  if (!isMobile()) return {u, cols: 3, pitchX: 485, pitchY: 595, centre: 8, top: 131, head: 230, foot: 300, s: 1};
  if (innerWidth < 600) return {u, cols: 1, pitchX: 390, pitchY: 516, centre: 0, top: 145, head: 266, foot: 240, s: 1};
  // tablet: two cards fill the screen's width
  const pitchX = Math.min(390, innerWidth / u / 2 - 6), s = pitchX / 390;
  return {u, cols: 2, pitchX, pitchY: 516 * s, centre: 0, top: 145, head: 266 * s, foot: 240 * s, s};
}
const box = $('gallery-list'), table = document.createElement('div');
table.className = 'gallery-grid'; box.append(table);
let items = [], real = 0;                  // real: how many of the items are creatures; the rest are empty sheets

function place(from = 0) {
  const G = grid();
  items.slice(from).forEach((a, k) => {
    const i = from + k, row = Math.floor(i / G.cols), col = i % G.cols;       // col 0 is on the right
    const x = G.centre + ((G.cols - 1) / 2 - col) * G.pitchX, y = G.top + G.head + row * G.pitchY;
    a.style.transform = `translate(${(x * .01).toFixed(4)}rem,${(y * .01).toFixed(4)}rem) scale(${G.s.toFixed(4)})`;
    a.style.setProperty('--side', isMobile() ? Math.sign(Math.round(x - G.centre)) || (i % 2 ? 1 : -1) : 0);   // which side it slides in from; 0 = drops from above
  });
  const rows = Math.ceil(items.length / G.cols);
  box.style.height = Math.ceil(Math.max(innerHeight, (G.top + G.head + (rows - 1) * G.pitchY + G.foot + 60) * G.u)) + 2 + 'px';
}

// Cards are dealt onto the table as they come into view
const dealer = new IntersectionObserver(seen => seen.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.closest('.item').classList.add('in'); dealer.unobserve(e.target);
}), {rootMargin: '0px 0px -12% 0px'});

function card(c, i) {
  const a = document.createElement('a'); a.href = '#result'; a.className = 'item';
  a.style.cssText = Object.entries(look(i)).map(([k, v]) => `--${k}:${v}`).join(';');
  const h = document.createElement('h2'); h.textContent = nameOf(c);
  const s = document.createElement('div'); s.className = 'stack'; fillStack(s, c, null, true);
  a.append(h, s);
  a.addEventListener('click', e => { e.preventDefault(); showResult(c, true); scrollTo({top: 0, behavior: still.matches ? 'instant' : 'smooth'}); });
  return a;
}
// Adds the creatures that are not on the table yet; once there are no more to come, empty sheets fill the last row
function deal(again) {
  const dealt = again ? items.map(a => a.classList.contains('in')) : [];       // redrawing: cards already seen do not fly in twice
  const from = again ? 0 : real, list = Store.creatures(), extra = list.slice(from);
  items.slice(from).forEach(a => { dealer.unobserve(a.querySelector('.over')); a.remove(); });
  items.length = from; real = list.length;
  if (!Store.hasMore) while (from + extra.length < 6 || (from + extra.length) % 3) extra.push(sampleCreature);
  const fresh = extra.map((c, i) => card(c, from + i));
  items.push(...fresh); table.append(...fresh); place(from);
  fresh.forEach((a, i) => dealt[i] ? a.classList.add('in') : dealer.observe(a.querySelector('.over')));
  document.fonts.ready.then(() => fit(fresh.map(a => a.firstChild), isMobile() ? 3.2 : 3.3));
}
const open = () => document.documentElement.dataset.view === 'result';
export function renderGallery() {
  deal(true);                              // what is already known, at once
  Store.refresh().then(() => {
    if (!open()) return;
    deal(true);
    if (nobody() && Store.creatures().length) showResult(currentCreature());
  }).catch(() => { /* no server: the gallery shows what this browser has */ });
}
// The next page is fetched before the visitor reaches the end
let fetching = false;
async function more() {
  if (fetching || !Store.hasMore || box.getBoundingClientRect().bottom > innerHeight * 3) return;
  fetching = true;
  try { await Store.more(); if (open()) deal(); } catch { await new Promise(r => setTimeout(r, 4000)); }
  fetching = false;
}
// Desktop and mobile place the cards differently: lay them out again when the layout switches
let wasMobile = isMobile();
addEventListener('resize', () => {
  if (!open()) return;
  if (isMobile() !== wasMobile) { wasMobile = isMobile(); deal(true); } else place();
});

/* ---------- Short phones ---------- */
// The buttons sit 183px above the bottom of the screen, as in the frame; the paper (214px to 651px) shrinks to fit above them
function fitPaper() {
  const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 100;
  const room = innerHeight / u - 183 - 10 - 214, k = isMobile() ? Math.max(.55, Math.min(1, room / 437)) : 1;
  $('result-stack').style.setProperty('--fit', k.toFixed(3));
}
addEventListener('resize', fitPaper); fitPaper();

/* ---------- Leaving the result for the gallery ---------- */
// --p runs 0 → 1 over the first screen of scrolling: the sheets fan out and fall back, the name slides away
const screen = document.querySelector('.result .screen');
let ticking = false, shown = null;
addEventListener('scroll', () => {
  if (ticking || !open()) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const p = Math.min(1, Math.max(0, scrollY / innerHeight)).toFixed(4);
    if (p !== shown) screen.style.setProperty('--p', shown = p);         // past the first screen nothing changes
    more();
  });
}, {passive: true});

/* ---------- Save and share ---------- */
const flash = (btn, text) => {
  const spans = btn.querySelectorAll('span'), was = btn.dataset.label ??= spans[0].textContent;   // the label and its hover copy
  spans.forEach(s => { s.textContent = text; }); clearTimeout(btn.timer); btn.timer = setTimeout(() => spans.forEach(s => { s.textContent = was; }), 1600);
};
async function save() {
  const c = currentCreature(), blob = await creaturePng(c), filename = nameOf(c) + '.png';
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

/* ---------- Print ---------- */
// Prints the sheet with the creature and its name, on one page, nothing else.
// At the event: run Chrome with --kiosk-printing and it prints straight to the default printer, no dialog.
async function print() {
  const c = currentCreature(), url = URL.createObjectURL(await creaturePng(c));
  const sheet = document.createElement('div'); sheet.id = 'print-sheet';
  const img = new Image(); img.alt = ''; img.src = url; await img.decode().catch(() => {});
  const h = document.createElement('h1'); h.textContent = nameOf(c);
  sheet.append(h, img); document.body.append(sheet);
  const done = () => { sheet.remove(); URL.revokeObjectURL(url); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  window.print();
  setTimeout(() => { if (!matchMedia('print').matches) done(); }, 60000);
}
$('print').addEventListener('click', print);
