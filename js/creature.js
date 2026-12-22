/* =========================================================================
   creature.js — the parts pool, random matching, and drawing a creature
   as three paper sheets stacked on top of each other.
   ========================================================================= */
window.Creature = (() => {
  const TYPES = ['head', 'body', 'legs'];
  const WORDS = ['ירח', 'ספגטי', 'רקיעה', 'זיכרון', 'ענן', 'נעל', 'כפית', 'לילה', 'שקט', 'פרפר', 'בועה', 'מפתח', 'ערפל', 'כוכב', 'זנב', 'גשר', 'שוקו',
    'נוצה', 'מגירה', 'רוח', 'סוס', 'כיס', 'חלון', 'קפיצה', 'עוגה', 'צל', 'ברק', 'דבש', 'סולם', 'שעון', 'מדורה', 'כף', 'אצבע', 'גחלת', 'חלום', 'מראה'];
  const parts = new Map();          // id -> part (starter icons + parts drawn here)
  const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const rnd = a => a[Math.floor(Math.random() * a.length)];

  function init(userParts) {
    for (const p of window.STARTER_PARTS || []) parts.set(p.id, { ...p, kind: 'icon', word: WORDS[hash(p.id) % WORDS.length] });
    for (const p of userParts) parts.set(p.id, p);
  }
  const addPart = p => parts.set(p.id, p);
  const ofType = (t, exclude) => [...parts.values()].filter(p => p.type === t && p.id !== exclude);
  const icons = () => [...parts.values()].filter(p => p.kind === 'icon');

  // pick the other two parts: prefer parts other people drew, otherwise starter icons
  function match(mine) {
    const pick = t => {
      if (mine && t === mine.type) return mine;
      const drawn = ofType(t, mine && mine.id).filter(p => p.kind === 'drawing');
      return drawn.length && Math.random() < .6 ? rnd(drawn) : rnd(ofType(t, mine && mine.id));
    };
    return TYPES.map(pick);
  }
  function make(ps, mine) {
    const words = ps.map(p => (p.word || rnd(WORDS)).replace(/\s+/g, ''));
    return { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), parts: ps.map(p => p.id), words, name: words.join(''),
      badge: rnd(icons()).id, mine: mine ? mine.id : null, created: Date.now() };
  }

  // ---------- 3 boiling frames per part ----------
  const frameCache = new Map();
  const imgP = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  function partFrames(p) {
    if (frameCache.has(p.id)) return frameCache.get(p.id);
    let pr;
    if (p.kind === 'drawing') pr = p.bbox ? Draw.frames(p.items, p.bbox) : Promise.resolve(null);
    else pr = imgP(p.src).then(im => {
      if (!im) return null;
      const pad = 8, s = Math.min(1, 360 / Math.max(im.width, im.height)), w = im.width * s, h = im.height * s;
      return [0, 1, 2].map(k => {                 // icons jitter a little, like the posters
        const c = document.createElement('canvas'); c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(h + pad * 2); const x = c.getContext('2d');
        const j = hash(p.id + k); x.translate(c.width / 2 + ((j % 5) - 2) * .7, c.height / 2 + (((j >> 3) % 5) - 2) * .7); x.rotate((((j >> 6) % 7) - 3) * .004);
        x.drawImage(im, -w / 2, -h / 2, w, h); return c;
      });
    });
    frameCache.set(p.id, pr); return pr;
  }

  // ---------- boil loop: every canvas cycles through its 3 frames ----------
  const live = new Set(); let k = 0;
  setInterval(() => {
    k = (k + 1) % 3;
    for (const b of live) {
      if (!b.cv.isConnected) { live.delete(b); continue; }
      const f = b.frames[k]; const x = b.cv.getContext('2d'); x.clearRect(0, 0, b.cv.width, b.cv.height); x.drawImage(f, 0, 0);
    }
  }, 125);

  // ---------- a creature as DOM: three sheets ----------
  function sheetsLayout(seed, w, h) {
    const gap = h * .025, sh = (h - gap * 2) / 3, out = [];
    for (let i = 0; i < 3; i++) {
      const j = hash(seed + i), sw = w * (.8 + (j % 9) / 100);
      out.push({ x: (w - sw) / 2 + ((j >> 4) % 15 - 7) * w / 300, y: i * (sh + gap) + ((j >> 8) % 5 - 2), w: sw, h: sh, r: ((j >> 12) % 31 - 15) / 10 });
    }
    return out;
  }
  function el(cr, { w, h, landing = false } = {}) {
    const box = document.createElement('div'); box.className = 'creature' + (landing ? ' landing' : '');
    box.style.width = w + 'px'; box.style.height = h + 'px';
    sheetsLayout(cr.id, w, h).forEach((L, i) => {
      const s = document.createElement('div'); s.className = 'sheet';
      Object.assign(s.style, { left: L.x + 'px', top: L.y + 'px', width: L.w + 'px', height: L.h + 'px', transform: `rotate(${L.r}deg)` });
      s.style.setProperty('--r', L.r + 'deg'); s.style.setProperty('--r0', (L.r * -3 + (i % 2 ? 4 : -4)) + 'deg');
      const cv = document.createElement('canvas'); s.appendChild(cv); box.appendChild(s);
      const p = parts.get(cr.parts[i]);
      if (p) partFrames(p).then(fr => { if (!fr) return; cv.width = fr[0].width; cv.height = fr[0].height; cv.getContext('2d').drawImage(fr[0], 0, 0); live.add({ cv, frames: fr }); });
    });
    return box;
  }
  // card = grey paper + badge + words + creature (gallery and reveal)
  function card(cr, { w, h, cw, ch, top, landing } = {}) {
    const c = document.createElement('div'); c.className = 'c-card';
    const badge = parts.get(cr.badge); if (badge) { const im = document.createElement('img'); im.className = 'c-badge'; im.alt = ''; im.src = badge.src; c.appendChild(im); }
    const cre = el(cr, { w: cw, h: ch, landing }); cre.style.left = (w - cw) / 2 + 'px'; cre.style.top = (top != null ? top : (h - ch) / 2) + 'px'; c.appendChild(cre);
    const words = document.createElement('div'); words.className = 'c-words'; words.textContent = cr.words.join(' + '); c.appendChild(words);
    return c;
  }

  // ---------- export: PNG of the creature (save) and a story-sized image (share) ----------
  async function exportPNG(cr, W, H, story) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(0,0,0,.5)'; for (let y = 6; y < H; y += 110 * W / 1440) for (let xx = 0; xx < W; xx += 10.5 * W / 1440) { x.beginPath(); x.arc(xx, y, 1.5 * W / 1440, 0, 6.29); x.fill(); }
    const top = story ? H * .14 : H * .06, cw = W * .62, ch = H * (story ? .62 : .72), left = (W - cw) / 2;
    const L = sheetsLayout(cr.id, cw, ch);
    for (let i = 0; i < 3; i++) {
      const s = L[i]; x.save(); x.translate(left + s.x + s.w / 2, top + s.y + s.h / 2); x.rotate(s.r * Math.PI / 180);
      x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = 10; x.shadowOffsetY = 3; x.fillStyle = '#f1f0ec'; x.fillRect(-s.w / 2, -s.h / 2, s.w, s.h); x.shadowColor = 'transparent';
      const p = parts.get(cr.parts[i]); const fr = p && await partFrames(p);
      if (fr) { const f = fr[0], bw = s.w * .88, bh = s.h * .84, sc = Math.min(bw / f.width, bh / f.height); x.drawImage(f, -f.width * sc / 2, -f.height * sc / 2, f.width * sc, f.height * sc); }
      x.restore();
    }
    await document.fonts.ready.catch(() => {});
    x.fillStyle = '#111'; x.textAlign = 'center'; x.direction = 'rtl';
    x.fontStretch = "condensed"; let fs = W * .1; x.font = `${fs}px HaimC, "Haim Variable TRIAL", sans-serif`; while (x.measureText(cr.name).width > W * .9 && fs > 20) { fs -= 4; x.font = `${fs}px HaimC, "Haim Variable TRIAL", sans-serif`; }
    x.fillText(cr.name, W / 2, top + ch + fs * 1.05);
    x.font = `${W * .028}px Frank, "FrankRuhl_Universal", serif`; x.fillText(cr.words.join(' + ') + '  ·  כנס דמיון 28.12.26', W / 2, top + ch + fs * 1.05 + W * .05);
    return new Promise(res => c.toBlob(res, 'image/png'));
  }

  return { init, addPart, match, make, el, card, exportPNG, parts, TYPES, WORDS, frames: partFrames };
})();
