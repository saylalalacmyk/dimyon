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

// Zooming out: the grid is laid out once, at its widest. Scrolling into the gallery first pulls the camera back,
// so the cards beside come in from the sides and the next rows rise from below. Then the page scrolls on as usual.
// Desktop: 3 a row, as in the Figma frame; cards drop onto the table together, row by row.
// Tablet: 2 a row, phone: 1; cards slide in from the sides. (The zoom code stays: set max above min to use it.)
const ZOOM = 1.1;          // screens of scrolling the zoom takes
function grid() {
  const u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 100;
  if (!isMobile()) return {u, min: 3, max: 3, pitchX: 485, pitchY: 595, centre: 8, top: 131, head: 230, foot: 300, s: 1};
  if (innerWidth < 600) return {u, min: 1, max: 1, pitchX: 390, pitchY: 516, centre: 0, top: 145, head: 266, foot: 240, s: 1};
  // tablet: two cards fill the screen's width
  const pitchX = Math.min(390, innerWidth / u / 2 - 6), s = pitchX / 390;
  return {u, min: 2, max: 2, pitchX, pitchY: 516 * s, centre: 0, top: 145, head: 266 * s, foot: 240 * s, s};
}
let items = [], G = null;

function place() {
  G = grid();
  items.forEach((a, i) => {
    // col 0 is on the right. The newest cards take the middle columns, the ones seen before the zoom; the outer two come in from the sides
    const row = Math.floor(i / G.max), k = i % G.max, col = G.max === 5 ? [1, 2, 3, 0, 4][k] : k;
    const x = G.centre + ((G.max - 1) / 2 - col) * G.pitchX, y = G.top + G.head + row * G.pitchY;
    a.style.transform = `translate(${(x * .01).toFixed(4)}rem,${(y * .01).toFixed(4)}rem) scale(${G.s.toFixed(4)})`;
    a.style.setProperty('--side', isMobile() ? Math.sign(Math.round(x - G.centre)) || (i % 2 ? 1 : -1) : 0);   // which side it slides in from; 0 = drops from above
  });
  const view = $('gallery-list').firstElementChild?.firstElementChild;
  if (view) view.style.transformOrigin = `calc(${G.centre * .01}rem) ${G.top * .01}rem`;
}
function layout() {
  const box = $('gallery-list'), grid = box.firstElementChild?.firstElementChild;
  if (!grid || !G || box.closest('[hidden]')) return;
  const vh = innerHeight, zooms = G.max > G.min, zoomPx = zooms ? ZOOM * vh : 0, end = G.min / G.max;
  const into = scrollY - (box.getBoundingClientRect().top + scrollY);
  const z = !zooms || into >= zoomPx - 2 ? 1 : Math.max(0, into / zoomPx), e = z * z * (3 - 2 * z);
  const camera = 1 + (1 / end - 1) * (1 - e);                             // 1 = zoomed all the way out
  const rows = Math.ceil(items.length / G.max);
  const endH = (G.top + (G.head + (rows - 1) * G.pitchY + G.foot) * end * 1 + 60) * G.u;
  box.style.height = Math.ceil(zoomPx + Math.max(vh, endH)) + 2 + 'px';
  // the grid is built at the zoomed-out size times 1/end, so camera × end is its real scale
  grid.style.transform = `translateY(${-Math.max(0, into - zoomPx).toFixed(1)}px) scale(${(camera * end).toFixed(4)})`;
}

// Cards are dealt onto the table as they come into view
const dealer = 'IntersectionObserver' in window ? new IntersectionObserver(seen => seen.forEach(e => {
  if (!e.isIntersecting) return;
  e.target.closest('.item').classList.add('in'); dealer.unobserve(e.target);
}), {rootMargin: '0px 0px -12% 0px'}) : null;

export function renderGallery() {
  const mine = Store.creatures(), list = [...mine];
  while (list.length < 6 || list.length % 3) list.push(sampleCreature);
  const box = $('gallery-list'), view = document.createElement('div'), grid = document.createElement('div');
  view.className = 'gallery-view'; grid.className = 'gallery-grid'; view.append(grid);
  items = list.map((c, i) => {
    const a = document.createElement('a'); a.href = '#result'; a.className = 'item';
    a.style.cssText = Object.entries(look(i)).map(([k, v]) => `--${k}:${v}`).join(';');
    const h = document.createElement('h2'); h.textContent = nameOf(c);
    const s = document.createElement('div'); s.className = 'stack'; fillStack(s, c);
    a.append(h, s);
    a.addEventListener('click', e => { e.preventDefault(); showResult(c, true); scrollTo({top: 0, behavior: still.matches ? 'instant' : 'smooth'}); });
    return a;
  });
  grid.append(...items); box.replaceChildren(view);
  place(); layout();
  items.forEach(a => dealer ? dealer.observe(a.querySelector('.over')) : a.classList.add('in'));
  document.fonts.ready.then(() => box.querySelectorAll('h2').forEach(h => fit(h, isMobile() ? 3.2 : 3.3))).then(cutPoints);
}
// Desktop and mobile place the cards differently: lay them out again when the layout switches
let wasMobile = isMobile();
addEventListener('resize', () => {
  if (document.documentElement.dataset.view !== 'result') return;
  if (isMobile() !== wasMobile) { wasMobile = isMobile(); renderGallery(); } else { place(); layout(); }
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
let ticking = false;
addEventListener('scroll', () => {
  if (ticking || document.documentElement.dataset.view !== 'result') return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    screen.style.setProperty('--p', Math.min(1, Math.max(0, scrollY / innerHeight)).toFixed(4));
    layout();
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
