// Parts, creatures and where they are kept.
// To share creatures between computers, replace the four Store methods with calls to a server.
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
import STARTER from './starter-parts.js';
export const PARTS = ['head', 'body', 'legs'];
// A word for a part whose author left the name empty
const WORD = {head: 'ירח', body: 'ספגטי', legs: 'רקיעה'};
// An empty sheet: shown before anyone has drawn, and to fill the gallery's rows
export const sampleCreature = {id: 'sample', head: null, body: null, legs: null};
// Parts saved by an earlier version carried placeholder drawings: those count as missing
const real = p => p && !p.sample ? p : null;

let db = null;
const run = (store, mode, fn) => new Promise((res, rej) => {
  const q = fn(db.transaction(store, mode).objectStore(store));
  q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
});
const memory = {parts: [], creatures: []};
// Saved in the background: the page never waits for the browser's storage
const keep = (store, item) => { if (db) run(store, 'readwrite', s => s.put(item)).catch(() => { /* storage full or blocked */ }); };
export const Store = {
  ready: new Promise(res => {
    const done = () => res();
    setTimeout(done, 1500);
    try {
      // Version 2 starts every browser clean: the test drawings made before launch are deleted once.
      // Raise the number again only to wipe everything a second time.
      const q = indexedDB.open('dimyon', 2);
      q.onupgradeneeded = () => {
        for (const name of ['parts', 'creatures']) {
          if (q.result.objectStoreNames.contains(name)) q.result.deleteObjectStore(name);
          q.result.createObjectStore(name, {keyPath: 'id'});
        }
      };
      q.onsuccess = async () => {
        db = q.result;
        try { memory.parts = await run('parts', 'readonly', s => s.getAll()); memory.creatures = await run('creatures', 'readonly', s => s.getAll()); } catch { db = null; }
        done();
      };
      q.onerror = q.onblocked = done;
    } catch { done(); }        // private window: keep them until the page closes
  }),
  parts: part => [...STARTER, ...memory.parts].filter(p => p.part === part && p.src && !p.sample),
  creatures: () => [...memory.creatures].sort((a, b) => b.at - a.at),
  addPart(p) { memory.parts.push(p); keep('parts', p); },
  addCreature(c) { memory.creatures.push(c); keep('creatures', c); },
};

const pick = list => list[Math.floor(Math.random() * list.length)];

export function makeCreature(part, src, word, keep = true) {
  const mine = {id: newId(), part, src: src || null, word: word || WORD[part]};
  const creature = {id: newId(), at: Date.now()};
  // the other two parts come from other people; a part nobody has drawn yet stays empty
  for (const p of PARTS) creature[p] = p === part ? mine : (pick(Store.parts(p)) ?? null);
  if (src) Store.addPart(mine);
  if (keep) Store.addCreature(creature);
  return creature;
}

// ירח + ספגטי + רקיעה = ירחספגטירקיעה. Final letters open up in the middle of a word.
const OPEN = {ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ'};
export const nameOf = c => {
  const w = PARTS.map(p => real(c[p])?.word).filter(Boolean);
  return w.map((s, i) => i < 2 ? s.replace(/[ךםןףץ]$/, m => OPEN[m]) : s).join('');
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
const joined = new Map();

async function compose(c) {
  const im = {};
  for (const p of PARTS) { const part = real(c[p]); if (part?.src) im[p] = await load(part.src).catch(() => null); }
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
  return cv.toDataURL('image/png');
}
const picture = c => { if (!joined.has(c.id)) joined.set(c.id, compose(c)); return joined.get(c.id); };

export function creatureEl(c) {
  const box = document.createElement('div'); box.className = 'creature';
  const img = new Image(); img.alt = ''; img.draggable = false; img.hidden = true; box.append(img);
  picture(c).then(src => { if (src) { img.src = src; img.hidden = false; } });
  return box;
}

// Two sheets, the upper one carrying the creature
export function fillStack(el, c, beneath) {
  const under = document.createElement('div'), over = document.createElement('div');
  under.className = 'sheet under'; over.className = 'sheet over';
  if (beneath) under.append(creatureEl(beneath));
  over.append(creatureEl(c));
  el.replaceChildren(under, over);
}

// A sheet of paper with the creature on it, as a PNG
export async function creaturePng(c) {
  const k = 2, W = 516, H = 708, cv = document.createElement('canvas'); cv.width = W * k; cv.height = H * k;
  const g = cv.getContext('2d'); g.scale(k, k);
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, W, H);
  const paper = await load('assets/paper.png'), s = Math.max(W / paper.width, H / paper.height);
  g.drawImage(paper, (W - paper.width * s) / 2, (H - paper.height * s) / 2, paper.width * s, paper.height * s);
  const joinedSrc = await picture(c);
  if (joinedSrc) { g.globalAlpha = .77; g.drawImage(await load(joinedSrc), 0, 0, W, H); }
  g.globalAlpha = 1; g.strokeRect(.5, .5, W - 1, H - 1);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}

// Every part drawn in this browser, plus the starter parts already in the file, as a new starter-parts.js
export function exportParts() {
  const seen = new Set(), list = [];
  for (const p of [...STARTER, ...memory.parts]) {
    if (!p.src || p.sample || seen.has(p.id)) continue;
    seen.add(p.id); list.push({id: p.id, part: p.part, word: p.word, src: p.src});
  }
  const text = `// Starter heads, bodies and legs, so the very first visitors' drawings have something to join.
// Made by the site: open it with #export-parts at the end of the address to download a new one, and put it in js/.
// ${list.filter(p => p.part === 'head').length} heads, ${list.filter(p => p.part === 'body').length} bodies, ${list.filter(p => p.part === 'legs').length} legs
export default ${JSON.stringify(list, null, 1)};
`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type: 'text/javascript'})); a.download = 'starter-parts.js'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return list.length;
}
