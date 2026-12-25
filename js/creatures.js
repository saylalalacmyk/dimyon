// Three parts become one creature: its name, its picture, its sheet of paper.
import {PARTS} from './store.js';
// An empty sheet: shown before anyone has drawn, and to fill the gallery's rows
export const sampleCreature = {id: 'sample', head: null, body: null, legs: null};

// ירח + ספגטי + רקיעה = ירחספגטירקיעה. Final letters open up in the middle of a word.
const OPEN = {ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ'};
export const nameOf = c => {
  const w = PARTS.map(p => c[p]?.word).filter(Boolean);
  return w.map((s, i) => i < w.length - 1 ? s.replace(/[ךםןףץ]$/, m => OPEN[m]) : s).join('');
};

/* ---------- Joining the parts ---------- */
// The three drawings keep the size they were drawn at (everyone draws on the same paper), so a big head stays big
// and a small one small. Each part is centred on the one it joins, at the neck and at the waist, and only nudged in
// size (at most 15%) so the edges meet. Then the whole creature is fitted onto the paper.
// The result is one picture the size of the paper (516 × 708), made once per creature and kept.
const PW = 516, PH = 708;
const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
// Where the ink is along the top or bottom edge of a drawing: [left, right] in its own pixels
function edge(img, side) {
  const w = Math.min(400, img.naturalWidth), k = w / img.naturalWidth, h = Math.max(1, Math.round(img.naturalHeight * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); g.drawImage(img, 0, 0, w, h);
  const a = g.getImageData(0, 0, w, h).data;
  for (const band of [.08, .16, .3]) {             // a thin strip first; wider if it is nearly empty
    const rows = Math.max(1, Math.round(h * band)), y0 = side === 'top' ? 0 : h - rows;
    let l = w, r = -1;
    for (let y = y0; y < y0 + rows; y++) for (let x = 0; x < w; x++) if (a[(y * w + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; }
    if (r - l > w * .12) return [l / k, (r + 1) / k];
  }
  return [0, img.naturalWidth];
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
async function compose(c) {
  const im = {};
  await Promise.all(PARTS.map(async p => { if (c[p]?.src) im[p] = await load(c[p].src).catch(() => null); }));
  if (!im.head && !im.body && !im.legs) return null;
  const at = {};                                    // per part: scale and top-left, in paper pixels
  const centre = PW / 2;
  // the middle part is the anchor; without a body, the head joins the legs directly
  const anchor = im.body ? 'body' : im.head ? 'head' : 'legs';
  const drawn = 516 / 1032;                          // drawings are saved at twice the paper's size
  const s0 = drawn;
  at[anchor] = {s: s0, x: centre - im[anchor].naturalWidth * s0 / 2, y: 0};
  const above = (p, below) => {                     // p sits on top of below
    const [bl, br] = edge(im[below], 'top'), [pl, pr] = edge(im[p], 'bottom'), B = at[below];
    const s = clamp((br - bl) * B.s / Math.max(1, pr - pl), drawn * .85, drawn * 1.15);
    const joinX = B.x + (bl + br) / 2 * B.s;
    at[p] = {s, x: joinX - (pl + pr) / 2 * s, y: B.y - im[p].naturalHeight * s + 6 * s};   // a slight overlap
  };
  const beneath = (p, above_) => {                  // p hangs under above_
    const [al, ar] = edge(im[above_], 'bottom'), [pl, pr] = edge(im[p], 'top'), A = at[above_];
    const s = clamp((ar - al) * A.s / Math.max(1, pr - pl), drawn * .85, drawn * 1.15);
    const joinX = A.x + (al + ar) / 2 * A.s;
    at[p] = {s, x: joinX - (pl + pr) / 2 * s, y: A.y + im[above_].naturalHeight * A.s - 6 * s};
  };
  if (anchor === 'body') { if (im.head) above('head', 'body'); if (im.legs) beneath('legs', 'body'); }
  else if (anchor === 'head' && im.legs) beneath('legs', 'head');
  // fit the whole creature on the paper, centred
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p in at) { const a = at[p], w = im[p].naturalWidth * a.s, h = im[p].naturalHeight * a.s; x0 = Math.min(x0, a.x); y0 = Math.min(y0, a.y); x1 = Math.max(x1, a.x + w); y1 = Math.max(y1, a.y + h); }
  const room = [PW - 90, PH - 90], k = Math.min(1.4, room[0] / (x1 - x0), room[1] / (y1 - y0));
  const ox = (PW - (x1 - x0) * k) / 2 - x0 * k, oy = (PH - (y1 - y0) * k) / 2 - y0 * k;
  const q = 2, cv = document.createElement('canvas'); cv.width = PW * q; cv.height = PH * q;
  const g = cv.getContext('2d'); g.scale(q, q);
  for (const p of ['legs', 'body', 'head']) if (at[p]) {
    const a = at[p];
    g.drawImage(im[p], ox + a.x * k, oy + a.y * k, im[p].naturalWidth * a.s * k, im[p].naturalHeight * a.s * k);
  }
  return new Promise(res => cv.toBlob(b => { cv.width = cv.height = 0; res(b && URL.createObjectURL(b)); }, 'image/png'));
}
// The last pictures made are kept; older ones are let go, so a long scroll through the gallery does not fill the phone's memory
const joined = new Map(), KEEP = 80;
function picture(c) {
  const done = joined.get(c.id) ?? compose(c).catch(() => null);
  joined.delete(c.id); joined.set(c.id, done);       // most recent last
  if (joined.size > KEEP) {
    const [id, old] = joined.entries().next().value;
    joined.delete(id); old.then(src => { if (src) setTimeout(() => URL.revokeObjectURL(src), 10000); });
  }
  return done;
}
// Gallery sheets are joined only when they come near the screen
const near = new IntersectionObserver(seen => seen.forEach(e => {
  if (e.isIntersecting) { near.unobserve(e.target); e.target.fill(); }
}), {rootMargin: '100% 0px'});

function creatureEl(c, wait) {
  const box = document.createElement('div'); box.className = 'creature';
  const img = new Image(); img.alt = ''; img.draggable = false; img.hidden = true; box.append(img);
  box.fill = () => picture(c).then(src => { if (src) { img.src = src; img.hidden = false; } });
  if (wait) near.observe(box); else box.fill();
  return box;
}

// Two sheets, the upper one carrying the creature
export function fillStack(el, c, beneath, wait) {
  const under = document.createElement('div'), over = document.createElement('div');
  under.className = 'sheet under'; over.className = 'sheet over';
  if (beneath) under.append(creatureEl(beneath));
  over.append(creatureEl(c, wait));
  el.replaceChildren(under, over);
}

// The joined creature alone, without its paper (for the printed sheet)
export const creaturePicture = c => picture(c);

// A sheet of paper with the creature on it, as a PNG
export async function creaturePng(c) {
  const k = 2, W = 516, H = 708, cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, W, H);
  const paper = await load('assets/paper.webp'), s = Math.max(W / paper.width, H / paper.height);
  g.drawImage(paper, (W - paper.width * s) / 2, (H - paper.height * s) / 2, paper.width * s, paper.height * s);
  const joinedSrc = await picture(c);
  if (joinedSrc) { g.globalAlpha = .77; g.drawImage(await load(joinedSrc), 0, 0, W, H); }
  g.globalAlpha = 1; g.strokeRect(.5, .5, W - 1, H - 1);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}
