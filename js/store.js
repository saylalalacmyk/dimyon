// Where parts and creatures are kept: on the server (api/), so everyone shares them.
// A drawing first waits in this browser, then goes up in the background. If the server cannot be reached,
// the visitor notices nothing: the starter parts fill in, and the drawing is sent later.
export const PARTS = ['head', 'body', 'legs'];
// A part whose author left the name empty gets one of these at random. The same lists are in api/lib.php
const WORDS = {
  head: ['דלעת', 'קומקום', 'אגוז', 'פעמון', 'ענן', 'כפתור', 'תפוח', 'מנורה', 'כובע', 'שעון'],
  body: ['חבית', 'פסנתר', 'כרית', 'מזוודה', 'צנצנת', 'סיר', 'אוהל', 'אגרטל', 'בקבוק', 'שק'],
  legs: ['מגף', 'גלגל', 'שורש', 'מקל', 'סנפיר', 'קביים', 'נוצה', 'עקב', 'חוט', 'צפרדע'],
};
// Only for when the server does not answer; the server has its own copy (assets/starter)
const STARTER = [
  ['head-mxyzbv3ellkt23u80a9', 'בלון'], ['head-mxyzf4csmkyzzvywy8h', 'כרובית'], ['head-mxyzi1kdq9xf0y46wsc', 'נורה'],
  ['body-mxyzd1bbg5hqjor18qp', 'מקרר'], ['body-mxyzfx5hm3ajesyq4nb', 'קקטוס'], ['body-mxyzji4pqtkrtsrpfb', 'ארגז'],
  ['legs-mxyzdvgxh7vvg16eejo', 'קפיץ'], ['legs-mxyzgvvhunq7ccboi8o', 'שבלול'], ['legs-mxyzk590645ntwo3tey', 'מזלג'],
].map(([n, word]) => { const [part, id] = n.split('-'); return {id, part, word, src: `assets/starter/${n}.webp`}; });

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2);
const pick = list => list[Math.floor(Math.random() * list.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function ask(name, fields) {
  let body;
  if (fields) { body = new FormData(); for (const k in fields) if (fields[k] != null) body.append(k, fields[k]); }
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), body ? 45000 : 12000);
  try {
    const r = await fetch('api/' + name, {method: body ? 'POST' : 'GET', body, signal: stop.signal, cache: 'no-store'});
    const data = await r.json();          // a server without PHP answers something else, and that counts as no answer
    if (!r.ok) throw Object.assign(new Error(data.error), {status: r.status});
    return data;
  } finally { clearTimeout(timer); }
}

/* ---------- Drawings on their way to the server ---------- */
// Kept in IndexedDB until the server has them, so closing the page loses nothing
let db = null;
const run = (mode, fn) => new Promise((res, rej) => {
  const r = fn(db.transaction('queue', mode).objectStore('queue'));
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const keep = item => { if (db) run('readwrite', s => s.put(item)).catch(() => { /* storage full or blocked */ }); };
const queue = new Map();
const drop = item => { queue.delete(item.key); if (db) run('readwrite', s => s.delete(item.key)).catch(() => {}); };
let browser = newId();
try { browser = localStorage.dimyon ??= browser; } catch { /* private window */ }

const mine = new Map();                    // item key → the creature made here, shown at once
function creatureOf(item) {
  const c = {id: item.id, at: item.at};
  for (const p of PARTS) c[p] = p === item.part ? {id: item.id, part: p, word: item.word, src: URL.createObjectURL(item.image)} : item.mates[p] ?? null;
  return c;
}

let sending = false, later = 0;
async function send() {
  if (sending) return;
  sending = true; clearTimeout(later);
  try {
    for (let item; (item = [...queue.values()].find(i => !i.tried)); ) {
      item.tried = true;
      try {
        if (!item.pass) {                  // the server was away when this drawing began
          const p = await ask('start.php', {part: item.part});
          Object.assign(item, {id: p.id, pass: p.pass, opens: Date.now() + p.wait * 1000});
          const c = mine.get(item.key); if (c) c.id = p.id;
        }
        await sleep(Math.min(5000, Math.max(0, item.opens + 500 - Date.now())));
        await ask('save.php', {pass: item.pass, part: item.part, word: item.word, browser, image: item.image,
          ...Object.fromEntries(PARTS.filter(p => p !== item.part).map(p => [p, item.mates[p]?.id]))});
        drop(item);
      } catch (e) {
        // an old pass: once more with a new one
        if (e.message === 'pass' && !item.renewed) Object.assign(item, {pass: null, renewed: true, tried: false});
        else if (e.message === 'early' && !item.early) Object.assign(item, {opens: Date.now() + 3000, early: true, tried: false});
        // the server looked and said no: asking again will not help
        else if ([400, 403, 409, 413, 415, 422].includes(e.status)) drop(item);
      }
    }
  } finally { sending = false; }
  for (const i of queue.values()) i.tried = false;
  if (queue.size) later = setTimeout(send, 45000 + Math.random() * 30000);    // spread out, so everyone does not return at once
}
addEventListener('online', send);

try {
  const q = indexedDB.open('dimyon', 3);
  q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('queue')) q.result.createObjectStore('queue', {keyPath: 'key'}); };
  q.onsuccess = async () => {
    db = q.result;
    db.onversionchange = () => { db.close(); db = null; };
    try { for (const i of await run('readonly', s => s.getAll())) if (!queue.has(i.key)) { i.tried = i.early = false; queue.set(i.key, i); mine.set(i.key, creatureOf(i)); } } catch { /* unreadable: start empty */ }
    for (const i of queue.values()) keep(i);     // anything drawn before the storage opened
    if (queue.size) send();
  };
} catch { /* private window: drawings wait in memory only */ }

/* ---------- What the pages use ---------- */
let shared = [], next = null, round = 0;
let session = null;
export const Store = {
  // Someone starts to draw: ask for a pass and two parts to join, so the result is ready the moment they finish
  begin(part) {
    const s = session = {part, pass: null, mates: null};
    ask('start.php', {part}).then(d => {
      Object.assign(s, {id: d.id, pass: d.pass, mates: d.mates, opens: Date.now() + d.wait * 1000});
      for (const p in d.mates) if (d.mates[p]) new Image().src = d.mates[p].src;
    }).catch(() => { /* no server: the starter parts fill in */ });
  },
  // One drawing becomes a creature. An empty paper (no image) is shown but kept nowhere
  add(part, image, word) {
    const s = session?.part === part ? session : null; session = null;
    const spare = p => pick([...STARTER, ...this.creatures().map(c => c[p]).filter(Boolean)].filter(x => x.part === p));
    const mates = s?.mates ?? Object.fromEntries(PARTS.filter(p => p !== part).map(p => [p, spare(p)]));
    const item = {key: newId(), id: s?.id ?? newId(), pass: s?.pass ?? null, opens: s?.opens ?? 0, at: Date.now(), part, word: word || pick(WORDS[part]), mates, image};
    if (!image) return {id: item.id, at: item.at, ...mates, [part]: {id: item.id, part, word: item.word, src: null}};
    const c = creatureOf(item);
    mine.set(item.key, c); queue.set(item.key, item); keep(item); send();
    return c;
  },
  // Newest first; those made here lead until the server lists them
  creatures() {
    const listed = new Set(shared.map(c => c.id));
    return [...[...mine.values()].filter(c => !listed.has(c.id)), ...shared].sort((a, b) => b.at - a.at);
  },
  get hasMore() { return next !== null; },
  async refresh() {
    const mark = ++round, d = await ask('creatures.php?t=' + Date.now());     // t: no cache on the way may answer instead
    if (mark === round) { shared = d.creatures; next = d.next; }
  },
  async more() {
    if (next === null) return;
    const mark = round, d = await ask(`creatures.php?before=${next}&t=${Date.now()}`);
    if (mark !== round) return;            // the list was refreshed meanwhile
    const have = new Set(shared.map(c => c.id));
    shared = [...shared, ...d.creatures.filter(c => !have.has(c.id))]; next = d.next;
  },
};
