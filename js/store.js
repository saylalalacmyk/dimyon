/* =========================================================================
   store.js — keeps the drawn parts and the creatures on this computer
   (IndexedDB in the browser). Nothing goes online yet.
   - parts:     { id, type: head|body|legs, kind: 'drawing', items, bbox, word, created }
   - creatures: { id, parts: [headId, bodyId, legsId], words: [w,w,w], name, badge, created }
   ========================================================================= */
window.Store = (() => {
  let db = null;
  const mem = { parts: new Map(), creatures: new Map() };   // fallback if IndexedDB is blocked

  function open() {
    return new Promise(resolve => {
      try {
        const req = indexedDB.open('dimyon', 1);
        req.onupgradeneeded = () => {
          const d = req.result;
          if (!d.objectStoreNames.contains('parts')) d.createObjectStore('parts', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('creatures')) d.createObjectStore('creatures', { keyPath: 'id' });
        };
        req.onsuccess = () => { db = req.result; resolve(); };
        req.onerror = () => resolve();
      } catch (e) { resolve(); }
    });
  }
  function all(store) {
    if (!db) return Promise.resolve([...mem[store].values()]);
    return new Promise(res => {
      const out = [], tx = db.transaction(store).objectStore(store).openCursor();
      tx.onsuccess = e => { const c = e.target.result; if (c) { out.push(c.value); c.continue(); } else res(out); };
      tx.onerror = () => res(out);
    });
  }
  function put(store, value) {
    mem[store].set(value.id, value);
    if (!db) return Promise.resolve();
    return new Promise(res => { const tx = db.transaction(store, 'readwrite'); tx.objectStore(store).put(value); tx.oncomplete = res; tx.onerror = res; });
  }
  function clearAll() {   // handy while testing: Store.clearAll() in the browser console
    mem.parts.clear(); mem.creatures.clear();
    if (!db) return Promise.resolve();
    return new Promise(res => { const tx = db.transaction(['parts', 'creatures'], 'readwrite'); tx.objectStore('parts').clear(); tx.objectStore('creatures').clear(); tx.oncomplete = res; });
  }
  return { open, all, put, clearAll };
})();
