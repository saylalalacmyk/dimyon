// The result page and the gallery under it.
import {Store} from './store.js';
import {sampleCreature, nameOf, fillStack, creaturePng, creaturePicture} from './creatures.js';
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
// The room for the name is the width of its own box, which differs between desktop, iPad and phone (index.html)
const setName = c => {
  const el = $('result-name'); el.textContent = nameOf(c);
  document.fonts.ready.then(() => fit([el], el.offsetWidth / parseFloat(getComputedStyle(document.documentElement).fontSize)));
};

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
// Adds the creatures that are not on the table yet
function deal(again) {
  const dealt = again ? items.map(a => a.classList.contains('in')) : [];       // redrawing: cards already seen do not fly in twice
  const from = again ? 0 : real, list = Store.creatures(), extra = list.slice(from);
  items.slice(from).forEach(a => { dealer.unobserve(a.querySelector('.over')); a.remove(); });
  items.length = from; real = list.length;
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
// The sheet from the Figma frames "a3" (842 × 1190 points): the creature on a tilted paper, its name, the logo and
// seven icons. The same layout fits A3 and A4 (same shape, only the size changes).
// Each print gets one of the three colours and seven different icons at random.
// The paper size is set on the printer's computer: open the site with ?paper=a3 for A3; without it, A4.
// At the event: run Chrome with --kiosk-printing and it prints straight to the default printer, no dialog.
const PRINT_COLOURS = ['white', 'grey', 'black'];
const PRINT_ICONS = ['face', 'ghost', 'arch', 'hands', 'mitten', 'mask', 'hand', 'rock'];
const PRINT_SLOTS = [[46, 53, 66, 66], [110, 53, 66, 66], [49.5, 1125.5, 66, 66], [133, 1127.5, 104, 66],
  [717, 1126, 66, 66], [788, 1127, 66, 66], [787.5, 1052, 66, 66]];
const pick = list => list[Math.floor(Math.random() * list.length)];
const shuffled = list => list.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(p => p[1]);

function placed(tag, cls, x, y, w, h, r = 0) {
  const e = document.createElement(tag); e.className = cls;
  e.style.cssText = `--x:${x};--y:${y};--w:${w};--h:${h};--r:${r}deg`;
  return e;
}
// The creature cut to the edges of the drawing, so it can fill the drawing's place in the frame
async function trimmed(src) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0);
  const {data, width, height} = g.getImageData(0, 0, cv.width, cv.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 8) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(cv, -x0, -y0);
  return out.toDataURL('image/png');
}
// A long name gets smaller until it fits on the paper
function fitName(el) {
  const text = el.firstChild, room = el.offsetWidth;
  for (let fs = 45; fs >= 16; fs--) { el.style.setProperty('--fs', fs); if (text.offsetWidth <= room) break; }
}
async function print() {
  const c = currentCreature(), colour = pick(PRINT_COLOURS);
  const a3 = new URLSearchParams(location.search).get('paper')?.toLowerCase() === 'a3';
  const sheet = document.createElement('div'); sheet.id = 'print-sheet'; sheet.dir = 'rtl';
  sheet.className = `paper-${a3 ? 'a3' : 'a4'} colour-${colour}`;
  const page = document.createElement('style'); page.textContent = `@page{size:${a3 ? 'A3' : 'A4'} portrait;margin:0}`;
  const bg = placed('img', 'p-bg', 421, 595, 842, 1190); bg.alt = ''; bg.src = `assets/print-${colour}.webp`;
  // where the drawing sits in the frame: 826 points tall, a little tilted
  const art = placed('img', 'p-art', 432.07, 632.56, 560, 826, -1.35); art.alt = '';
  const src = await creaturePicture(c).then(s => s && trimmed(s)).catch(() => null);
  if (src) art.src = src; else art.hidden = true;
  const name = placed('div', 'p-name', 449.1, 1081.94, 520, 43, -3.38);
  name.append(document.createElement('span')); name.firstChild.textContent = nameOf(c);
  const icons = shuffled(PRINT_ICONS).slice(0, PRINT_SLOTS.length).map((n, i) => {
    const [x, y, w, h] = PRINT_SLOTS[i], e = placed('img', 'p-icon', x, y, w, h); e.alt = ''; e.src = `assets/icon-${n}.png`; return e; });
  sheet.append(bg, art, name, ...icons);
  document.head.append(page); document.body.append(sheet);
  await Promise.all([bg, art, ...icons].filter(i => i.src).map(i => i.decode().catch(() => {})));
  fitName(name);
  const done = () => { sheet.remove(); page.remove(); removeEventListener('afterprint', done); };
  addEventListener('afterprint', done);
  window.print();
  setTimeout(() => { if (!matchMedia('print').matches) done(); }, 60000);
}
$('print').addEventListener('click', print);
