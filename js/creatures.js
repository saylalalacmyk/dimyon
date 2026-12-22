// Parts, creatures and where they are kept.
// To share creatures between computers, replace the four Store methods with calls to a server.
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
export const PARTS = ['head', 'body', 'legs'];
const SAMPLE = {
  head: {id: 'sample-head', part: 'head', word: 'ירח', src: 'assets/part-head.png', sample: true},
  body: {id: 'sample-body', part: 'body', word: 'ספגטי', src: 'assets/part-body.png', sample: true},
  legs: {id: 'sample-legs', part: 'legs', word: 'רקיעה', src: 'assets/part-legs.png', sample: true},
};
export const sampleCreature = {id: 'sample', head: SAMPLE.head, body: SAMPLE.body, legs: SAMPLE.legs};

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
      const q = indexedDB.open('dimyon', 1);
      q.onupgradeneeded = () => { q.result.createObjectStore('parts', {keyPath: 'id'}); q.result.createObjectStore('creatures', {keyPath: 'id'}); };
      q.onsuccess = async () => {
        db = q.result;
        try { memory.parts = await run('parts', 'readonly', s => s.getAll()); memory.creatures = await run('creatures', 'readonly', s => s.getAll()); } catch { db = null; }
        done();
      };
      q.onerror = q.onblocked = done;
    } catch { done(); }        // private window: keep them until the page closes
  }),
  parts: part => memory.parts.filter(p => p.part === part),
  creatures: () => [...memory.creatures].sort((a, b) => b.at - a.at),
  addPart(p) { memory.parts.push(p); keep('parts', p); },
  addCreature(c) { memory.creatures.push(c); keep('creatures', c); },
};

const pick = list => list[Math.floor(Math.random() * list.length)];

export function makeCreature(part, src, word) {
  const mine = src ? {id: newId(), part, src, word: word || SAMPLE[part].word} : {...SAMPLE[part], word: word || SAMPLE[part].word};
  const creature = {id: newId(), at: Date.now()};
  for (const p of PARTS) creature[p] = p === part ? mine : pick([...Store.parts(p), SAMPLE[p]]);
  if (src) Store.addPart(mine);
  Store.addCreature(creature);
  return creature;
}

// ירח + ספגטי + רקיעה = ירחספגטירקיעה. Final letters open up in the middle of a word.
const OPEN = {ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ'};
export const nameOf = c => {
  const w = PARTS.map(p => c[p].word);
  return w.map((s, i) => i < 2 ? s.replace(/[ךםןףץ]$/, m => OPEN[m]) : s).join('');
};

export function creatureEl(c) {
  const box = document.createElement('div'); box.className = 'creature';
  for (const p of PARTS) {
    const img = new Image(); img.alt = ''; img.draggable = false; img.src = c[p].src;
    img.className = p + (c[p].sample ? ' sample' : ''); box.append(img);
  }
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
  const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  g.fillStyle = '#d9d9d9'; g.fillRect(0, 0, W, H);
  const paper = await load('assets/paper.png'), s = Math.max(W / paper.width, H / paper.height);
  g.drawImage(paper, (W - paper.width * s) / 2, (H - paper.height * s) / 2, paper.width * s, paper.height * s);
  g.globalAlpha = .77;
  const slots = {head: [166.38, 51.21, 183, 257, 1], body: [150.43, 283.25, 217.26, 208, .5], legs: [155.37, 462.2, 205, 192, 0]};
  for (const p of PARTS) {
    const [x, y, w, h, align] = slots[p], im = await load(c[p].src), f = Math.min(w / im.width, h / im.height), iw = im.width * f, ih = im.height * f;
    g.drawImage(im, x + (w - iw) / 2, y + (h - ih) * align, iw, ih);
  }
  g.globalAlpha = 1; g.strokeRect(.5, .5, W - 1, H - 1);
  return new Promise(r => cv.toBlob(r, 'image/png'));
}
