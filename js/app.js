/* =========================================================================
   app.js — wires the Figma screens: nav, choosing a part, the how-it-works
   pop-up, drawing + timer, folding, the secret word, the result on its paper
   stack, the zoom-out into everyone's creatures, saving/sharing, the about page.
   ========================================================================= */
(() => {
  const CONFIG = {
    seconds: 60,          // drawing time
    idleBackSec: 120,     // go back to the home page after this long with no touch
    starterCreatures: 14, // made-up creatures so the gallery is never empty
    mobileBelow: 760,     // window narrower than this (or portrait) = phone layout
  };
  const PART = { head: { word: 'ראש', the: 'הראש' }, body: { word: 'גוף', the: 'הגוף' }, legs: { word: 'רגליים', the: 'הרגליים' } };
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let mode = 'd', cur = 'home', partType = 'body';

  // ---------- layout: each screen is its Figma frame, scaled ----------
  const isPhone = () => innerWidth < CONFIG.mobileBelow || innerWidth / innerHeight < .75;
  function scr(name, m = mode) { return $(`.screen.${m}[data-s="${name}"]`); }
  // responsive: the Figma frame is scaled to fit and centred; things that touch an edge in Figma
  // (ticker, menu bars, background grid, the bridge, the pop-up's dark layer…) move out to the window's edge
  // or stretch along it, so nothing looks cut on wide or tall windows. Everything else keeps its exact place.
  function anchor(fr, dW, dH) {
    for (const el of fr.querySelectorAll('[data-ah],[data-av]')) {
      if (!el._o) el._o = { x: parseFloat(el.style.left) || 0, y: parseFloat(el.style.top) || 0, w: parseFloat(el.style.width) || fr._W, h: parseFloat(el.style.height) || 0 };
      const o = el._o, ah = el.dataset.ah, av = el.dataset.av;
      let x = o.x, y = o.y, w = o.w, h = o.h;
      if (ah === 'L') x -= dW / 2; else if (ah === 'R') x += dW / 2; else if (ah === 'S') { x -= dW / 2; w += dW; }
      if (av === 'T') y -= dH / 2; else if (av === 'B') y += dH / 2; else if (av === 'S') { y -= dH / 2; h += dH; } else if (av === 'X') h += dH / 2;
      if (ah) { el.style.left = x + 'px'; if (ah === 'S') el.style.width = w + 'px'; }
      if (av) { el.style.top = y + 'px'; if (av === 'S' || av === 'X') el.style.height = h + 'px'; }
      if (el.classList.contains('grid')) el.style.backgroundPosition = `${parseFloat(el.dataset.gx) - x}px ${o.y - y}px`;
    }
  }
  function fit() {
    const newMode = isPhone() ? 'm' : 'd';
    if (newMode !== mode) { mode = newMode; show(cur, true); }
    for (const s of $$('.screen')) {
      const fr = s.querySelector('.fr'); fr._W = fr._W || parseFloat(fr.style.width); fr._H = fr._H || parseFloat(fr.style.height);
      const W = fr._W, H = fr._H;
      const k = Math.min(innerWidth / W, innerHeight / H);
      fr.style.transform = `scale(${k})`; fr.style.left = (innerWidth - W * k) / 2 + 'px'; fr.style.top = (innerHeight - H * k) / 2 + 'px';
      anchor(fr, innerWidth / k - W, innerHeight / k - H);
    }
  }
  let galleryOpen = false;
  // scroll pages: only the text column scrolls; wheel anywhere on the page scrolls it
  for (const s of $$('.screen.scrollpage')) {
    const sc = s.querySelector('.scroller');
    s.addEventListener('wheel', e => {
      if (sc.contains(e.target)) return;
      e.preventDefault();
      const k = sc.getBoundingClientRect().height / sc.offsetHeight || 1;
      sc.scrollTop += (e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY) / k;
    }, { passive: false });
  }
  addEventListener('resize', fit);

  function show(name, keep) {
    cur = name;
    for (const s of $$('.screen')) s.hidden = !(s.classList.contains(mode) && s.dataset.s === name);
    if (name === 'draw') mountPaper();
    if (name === 'result' && !keep) openResult();
    else if (name === 'result') { buildTiles(); }
    if (name !== 'draw') Draw.st.enabled = false;
    if (!keep) { const s = scr(name); if (s) { s.scrollTop = 0; const sc = s.querySelector('.scroller'); if (sc) sc.scrollTop = 0; } }
    armIdle();
  }

  // ---------- small helpers ----------
  const toastEl = $('#toast'); let toastT;
  function toast(m) { toastEl.textContent = m; toastEl.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => toastEl.hidden = true, 2600); }
  const role = (r, root = scr(cur)) => $$(`[data-role="${r}"]`, root);
  function setText(el, text) { const sp = el.querySelector('span'); if (sp) { sp.textContent = text; for (const o of [...el.querySelectorAll('span')].slice(1)) o.remove(); } }
  // a role = several layers (shape + label): hovering one highlights all of them
  function hoverGroup(r) { for (const m of ['d', 'm']) for (const s of $$(`.screen.${m}`)) { const els = $$(`[data-role="${r}"]`, s);
    els.forEach(e => { e.addEventListener('mouseenter', () => els.forEach(x => x.classList.add('hov'))); e.addEventListener('mouseleave', () => els.forEach(x => x.classList.remove('hov'))); }); } }
  function on(r, fn) { document.addEventListener('click', e => { const t = e.target.closest(`[data-role="${r}"]`); if (t && !t.closest('[hidden]')) fn(e, t); }); hoverGroup(r); }

  // ---------- nav ----------
  on('nav-about', () => show(cur === 'about' ? 'home' : 'about'));
  on('nav-draw', () => show(cur === 'choose' ? 'home' : 'choose'));
  on('back', () => { stopTimer(); show('choose'); });
  for (const k of Object.keys(PART)) on(`part-${k}`, () => startDraw(k));

  // ---------- drawing ----------
  const cv = document.createElement('canvas'); cv.id = 'cv';
  const paperbox = document.createElement('div'); paperbox.className = 'paperbox'; paperbox.appendChild(cv);
  const word = document.createElement('input'); word.className = 'word'; word.maxLength = 14; word.autocomplete = 'off'; word.setAttribute('aria-label', 'מילה סודית');
  const file = document.createElement('input'); file.type = 'file'; file.accept = 'image/*'; file.hidden = true; document.body.appendChild(file);
  const sliders = {};
  function mountPaper() {
    const L = LAYOUT[mode], fr = scr('draw').querySelector('.fr'), [x, y, w, h] = L.paper;
    Object.assign(paperbox.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    fr.insertBefore(paperbox, fr.querySelector('.layer'));
    // sliders sit exactly on the Figma slider lines; the thumb moves
    for (const [tool, b] of Object.entries(L.tools.sliders)) {
      let s = sliders[tool + mode];
      if (!s) {
        const line = document.createElement('div'); line.className = 'slider-line';
        const inp = document.createElement('input'); inp.type = 'range'; inp.min = 0; inp.max = 1; inp.step = .01; inp.value = Draw.st.size[tool] ?? .5; inp.className = 'slider'; inp.setAttribute('aria-label', tool);
        inp.addEventListener('input', () => { Draw.st.size[tool] = +inp.value; Draw.st.tool = tool; Draw.st.eraser = false; for (const o of Object.values(sliders)) if (o.tool === tool) o.inp.value = inp.value; });
        s = sliders[tool + mode] = { line, inp, tool };
        fr.append(line, inp);
        for (const g of $$(`[data-role="slider-${tool}"]`, fr)) g.style.visibility = 'hidden';
      }
      const [lx, ly, lw, lh] = b;
      Object.assign(s.line.style, { left: lx + 'px', width: lw + 'px', top: (ly + lh / 2 - 1) + 'px' });
      Object.assign(s.inp.style, { left: lx + 'px', width: lw + 'px', top: ly + 'px', height: lh + 'px' }); s.inp.style.setProperty('--th', lh + 'px');
    }
    // swatches: one hotspot per circle
    if (!fr.querySelector('.hot.sw')) L.tools.swatches.forEach((b, i) => {
      const inks = ['#363636', '#111111', '#ffffff']; const bt = document.createElement('button'); bt.className = 'hot sw'; bt.setAttribute('aria-label', 'צבע ' + (i + 1));
      Object.assign(bt.style, { left: b[0] + 'px', top: b[1] + 'px', width: b[2] + 'px', height: b[3] + 'px', borderRadius: '50%' });
      bt.addEventListener('click', () => { Draw.st.ink = inks[i]; Draw.st.eraser = false; }); fr.appendChild(bt);
    });
    Draw.dirty = true;
  }
  on('tool-brush', () => { Draw.st.tool = 'brush'; Draw.st.eraser = false; });
  on('tool-marker', () => { Draw.st.tool = 'marker'; Draw.st.eraser = false; });
  on('tool-dots', () => { Draw.st.tool = 'dots'; Draw.st.eraser = false; });
  on('undo', () => Draw.undo());
  on('eraser', () => { Draw.st.eraser = !Draw.st.eraser; });
  on('upload', () => { pauseTimer(true); file.value = ''; file.click(); });
  file.addEventListener('change', async () => { const f = file.files[0]; if (f) { try { await Draw.addPhoto(f); } catch (e) { toast('לא הצלחתי לפתוח את התמונה'); } } pauseTimer(false); });
  addEventListener('focus', () => setTimeout(() => { if (paused && !file.files.length) pauseTimer(false); }, 400));

  function startDraw(k) {
    partType = k; Draw.reset(); clearFold(); word.value = '';
    show('draw');
    for (const m of ['d', 'm']) {
      const s = scr('draw', m);
      role('part-title', s).forEach(e => setText(e, `בחרתי ב: ${PART[k].the}`));
      role('pop-text', s).forEach(e => { const sp = e.querySelector('span'); sp.textContent = sp.textContent.replace(/\d+ שניות/, CONFIG.seconds + ' שניות').replace(/לצייר (ראש|גוף|רגליים)/, 'לצייר ' + PART[k].word); });
      role('timer', s).forEach(e => setText(e, fmt(CONFIG.seconds * 100)));
      $(`#${m}-pop`).hidden = false; $(`#${m}-fold`).hidden = true;
    }
    Draw.st.enabled = false;
  }
  on('start', () => { for (const m of ['d', 'm']) $(`#${m}-pop`).hidden = true; Draw.st.enabled = true; startTimer(); });

  // timer: seconds:hundredths, like "60:00"
  let left = 0, tT = null, last = 0, paused = false;
  const fmt = cs => { const s = Math.floor(cs / 100), c = cs % 100; return `${String(s).padStart(2, '0')}:${String(c).padStart(2, '0')}`; };
  function startTimer() { left = CONFIG.seconds * 100; last = performance.now(); paused = false; clearInterval(tT); tT = setInterval(tick, 50); }
  function tick() { const now = performance.now(); if (!paused) left = Math.max(0, left - Math.round((now - last) / 10)); last = now;
    for (const m of ['d', 'm']) role('timer', scr('draw', m)).forEach(e => setText(e, fmt(left)));
    if (left <= 0) { stopTimer(); fold(true); } }
  function stopTimer() { clearInterval(tT); tT = null; }
  function pauseTimer(p) { paused = p; last = performance.now(); }

  // fold: the top half folds down over the bottom half, then the card
  on('fold', () => fold(false));
  function fold(timeUp) {
    if (!Draw.st.enabled) return;
    const r = Draw.result();
    if (!r.bbox && !timeUp) { toast('הדף עוד ריק, ציירו משהו קטן לפני שמקפלים'); return; }
    stopTimer(); Draw.st.enabled = false; Draw.st.sel = null; Draw.dirty = true;
    requestAnimationFrame(() => {
      const url = cv.toDataURL('image/png'), fr = scr('draw').querySelector('.fr'), L = LAYOUT[mode];
      const paperImg = fr.querySelector('[data-role="paper"]'), pb = paperImg ? [paperImg.offsetLeft, paperImg.offsetTop, paperImg.offsetWidth, paperImg.offsetHeight] : L.paper;
      const [x, y, w, h] = L.paper, bgPos = `${pb[0] - x}px ${pb[1] - y}px`, bgSize = `${pb[2]}px ${pb[3]}px`;
      const paperBg = paperImg ? `url(${paperImg.src})` : 'none';
      clearFold();
      const half = document.createElement('div'); half.className = 'half'; half.style.backgroundImage = `url(${url}), ${paperBg}`;
      half.style.backgroundSize = `${w}px ${h}px, ${bgSize}`; half.style.backgroundPosition = `0 ${-h / 2}px, ${pb[0] - x}px ${pb[1] - y - h / 2}px`;
      const shade = document.createElement('div'); shade.className = 'fold-shade'; half.appendChild(shade);
      const flap = document.createElement('div'); flap.className = 'flap'; flap.innerHTML = '<div class="front"></div><div class="back"></div>';
      const front = flap.firstChild, back = flap.lastChild;
      front.style.backgroundImage = `url(${url}), ${paperBg}`; front.style.backgroundSize = `${w}px ${h}px, ${bgSize}`; front.style.backgroundPosition = `0 0, ${bgPos}`;
      back.style.backgroundImage = paperBg; back.style.backgroundSize = bgSize; back.style.backgroundPosition = `${pb[0] - x}px ${pb[1] - y - h / 2}px`;
      // cover the top half of the paper picture (it's folded away now)
      const gone = document.createElement('div'); gone.className = 'paper-gone';
      Object.assign(gone.style, { left: (pb[0] - x) + 'px', top: (pb[1] - y) + 'px', width: pb[2] + 'px', height: (y - pb[1] + h / 2) + 'px', background: getComputedStyle(fr).backgroundColor });
      paperbox.style.perspective = '4200px'; paperbox.append(gone, half, flap); cv.style.visibility = 'hidden';
      setTimeout(() => { $(`#${mode}-fold`).hidden = false; placeWord(); word.focus(); }, 1100);
    });
  }
  function clearFold() { paperbox.querySelectorAll('.flap,.half,.paper-gone').forEach(n => n.remove()); cv.style.visibility = ''; }
  function placeWord() {
    const layer = $(`#${mode}-fold`), box = $('[data-role="word-box"]', layer), ph = $('[data-role="word-ph"]', layer);
    if (!box || !ph) return; layer.appendChild(word);
    const sp = ph.querySelector('span'), cs = getComputedStyle(sp);
    Object.assign(word.style, { left: box.offsetLeft + 12 + 'px', top: box.offsetTop + 'px', width: (ph.offsetLeft + ph.offsetWidth - box.offsetLeft - 12) + 'px', height: box.offsetHeight + 'px',
      font: `${cs.fontWeight} ${cs.fontSize}/${box.offsetHeight}px ${cs.fontFamily}` });
    const upd = () => ph.style.visibility = word.value ? 'hidden' : ''; word.oninput = upd; upd();
  }
  word.addEventListener('keydown', e => { if (e.key === 'Enter') saveWord(); });
  on('save-word', () => saveWord());
  async function saveWord() {
    const { items, bbox } = Draw.result(); let mine = null;
    if (bbox) { mine = { id: 'p' + Date.now().toString(36), type: partType, kind: 'drawing', items, bbox, word: word.value.trim().replace(/\s+/g, '') || null, created: Date.now() };
      Creature.addPart(mine); await Store.put('parts', mine); }
    const cr = Creature.make(Creature.match(mine), mine); await Store.put('creatures', cr); saved.unshift(cr);
    list = [cr, ...galleryList().filter(c => c.id !== cr.id)]; word.blur(); show('result');
  }

  // ---------- result → zoom out into everyone (like the Brik scroll grid) ----------
  let saved = [], starters = [], list = [], tiles = [], target = 0, current = 0, gy = 0, gyT = 0, lastDir = 0, lastInput = 0;
  const galleryList = () => [...saved, ...starters];
  const clamp01 = v => Math.max(0, Math.min(1, v)), lerp = (a, b, t) => a + (b - a) * t;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const easeOutBack = t => { const c1 = 1.4, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  function openResult() { target = current = 0; gy = gyT = 0; lastDir = 0; buildTiles(); for (const m of ['d', 'm']) role('rv-name', scr('result', m)).forEach(e => setText(e, list[0].name)); }
  function slotsFor(m, n) {
    const G = LAYOUT[m].gallery, cols = G.cols, mid = Math.floor((cols.length - 1) / 2), out = [];
    const rows = Math.ceil(n / cols.length) + 1;
    const all = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols.length; c++) all.push([c, r]);
    const d = ([c, r]) => Math.hypot((c - mid) * 1.2, r);
    all.sort((a, b) => d(a) - d(b) || a[1] - b[1] || a[0] - b[0]);
    for (const [c, r] of all.slice(0, n)) out.push([cols[c], G.rows[0] + r * G.pitch]);
    return out;
  }
  function buildTiles() {
    if (!list.length) return;
    for (const m of ['d', 'm']) {
      const box = $('.tiles', scr('result', m)); box.innerHTML = ''; const G = LAYOUT[m].gallery, slots = slotsFor(m, list.length);
      const nameTpl = role('rv-name', scr('result', m))[0];
      box._tiles = list.map((cr, i) => {
        const el = document.createElement('div'); el.className = 'tile' + (i === 0 ? ' hero' : ''); el.setAttribute('aria-label', cr.name);
        const sc = i === 0 ? 1.6 : 1; const st = Stack.mount(el, cr, { w: G.card[0] * sc, h: G.card[1] * sc, play: i === 0 });
        let nm = null;
        if (i > 0 && nameTpl) { nm = nameTpl.cloneNode(true); nm.removeAttribute('data-role'); nm.className = 'tx nm'; setText(nm, cr.name);
          const sp = nm.querySelector('span'); sp.style.fontSize = G.name.fs + 'px'; sp.style.lineHeight = G.name.h + 'px'; nm.style.width = 'auto'; nm.style.left = 'auto'; nm.style.top = G.name.dy + 'px'; nm.style.right = (-G.name.dx) + 'px'; el.appendChild(nm); }
        el.addEventListener('mouseenter', () => { if (i > 0 && current > .5) st.play = true; });
        el.addEventListener('mouseleave', () => { if (i > 0) st.play = false; });
        el.addEventListener('click', () => { if (i > 0 && current > .5) { list = [cr, ...list.filter(c => c !== cr)]; openResult(); } });
        box.appendChild(el); return { el, nm, slot: slots[i] };
      });
    }
    layoutTiles();
  }
  function layoutTiles() {
    const ef = ease(current);
    for (const m of ['d', 'm']) {
      const s = scr('result', m), box = $('.tiles', s); if (!box || !box._tiles) continue; const G = LAYOUT[m].gallery, H = LAYOUT[m].hero, n = box._tiles.length, nNew = Math.max(1, n - 1);
      box.classList.toggle('grid', current > .97);
      box._tiles.forEach((t, i) => {
        const [fx, fy0] = t.slot, fy = fy0 - gy, w = G.card[0], h = G.card[1];
        if (i === 0) { const x = lerp(H[0], fx, ef), y = lerp(H[1], fy, ef), ww = lerp(H[2], w, ef), hh = lerp(H[3], h, ef);
          Object.assign(t.el.style, { width: ww + 'px', height: hh + 'px', transform: `translate(${x}px,${y}px)` }); t.el.classList.toggle('small', ef > .95); return; }
        const j = Math.min(1, (i - 1) / Math.max(1, Math.min(nNew, 12) - 1)), st = .6;
        const local = clamp01((current - st * .6 * j - (1 - st) * .15) / (1 - st * .6 - (1 - st) * .15 + 1e-6)), k = Math.max(0, easeOutBack(local));
        Object.assign(t.el.style, { width: w + 'px', height: h + 'px', transform: `translate(${fx + w / 2 * (1 - k)}px,${fy + h / 2 * (1 - k)}px) scale(${k})`, opacity: clamp01(local * 2.5) });
        t.el.classList.add('small');
      });
      // your creature's name: big → the small name above its card
      const nm = role('rv-name', s)[0], hero = box._tiles[0];
      if (nm) { const k = lerp(1, G.name.fs / parseFloat(nm.querySelector('span').style.fontSize), ef);
        const rx = nm.offsetLeft + nm.offsetWidth, ry = nm.offsetTop, tx = hero.slot[0] + G.card[0] + G.name.dx, ty = hero.slot[1] - gy + G.name.dy;
        nm.style.transformOrigin = '100% 0'; nm.style.transform = `translate(${lerp(0, tx - rx, ef)}px,${lerp(0, ty - ry, ef)}px) scale(${k})`; nm.style.zIndex = 6; }
      const o = clamp01(1 - current * 2.5);
      for (const r of ['rv-meet', 'rv-save', 'rv-share', 'rv-hint']) role(r, s).forEach(e => { e.style.opacity = o; e.style.pointerEvents = o > .5 ? '' : 'none'; });
    }
  }
  const maxGy = () => { const m = mode, G = LAYOUT[m].gallery, n = list.length, rows = Math.ceil(n / G.cols.length); const fh = LAYOUT[m].frame[1];
    return Math.max(0, G.rows[0] + rows * G.pitch - fh + 40); };
  function input(d) {
    armIdle();
    if (d > 0 && target >= 1 && current > .97) gyT = Math.min(maxGy(), gyT + d);
    else if (d < 0 && gyT > 0) gyT = Math.max(0, gyT + d);
    else target = clamp01(target + d * .0015);
    if (d) lastDir = Math.sign(d); lastInput = performance.now();
  }
  for (const m of ['d', 'm']) { const s = scr('result', m);
    s.addEventListener('wheel', e => { e.preventDefault(); input(e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY); }, { passive: false });
    let ty = null; s.addEventListener('touchstart', e => { ty = e.touches[0].clientY; }, { passive: true });
    s.addEventListener('touchmove', e => { if (ty === null) return; const y = e.touches[0].clientY; input((ty - y) * 2.5); ty = y; }, { passive: true }); }
  on('rv-hint', () => { target = 1; lastDir = 1; });
  (function loop() {
    if (cur === 'result') {
      if (performance.now() - lastInput > 160) { const to = lastDir > 0 ? (target > .05 ? 1 : 0) : lastDir < 0 ? (target < .95 ? 0 : 1) : Math.round(target); target += (to - target) * .12; if (Math.abs(to - target) < 1e-3) target = to; }
      const k = 1 - Math.pow(.75, .6) * .96; current += (target - current) * k; gy += (gyT - gy) * k; if (Math.abs(target - current) < 1e-4) current = target;
      layoutTiles();
    }
    requestAnimationFrame(loop);
  })();

  // save / share
  const fileName = cr => 'dimyon-' + (cr.name || 'creature').replace(/[^\p{L}\p{N}]+/gu, '') + '.png';
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  async function poster(cr, W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#e9e9e9'; x.fillRect(0, 0, W, H);
    const sw = W * .78, sh = sw * 458 / 350.8, st = await Stack.still(cr, Math.round(sw), Math.round(sh)); x.drawImage(st, (W - sw) / 2, H * .16);
    await document.fonts.load('100px HaimC'); x.fillStyle = '#000'; x.textAlign = 'center'; x.direction = 'rtl';
    x.font = `${Math.round(W * .1)}px HaimC`; x.fillText(cr.name, W / 2, H * .12);
    x.font = `${Math.round(W * .03)}px Frank`; x.fillText(cr.words.join(' + '), W / 2, H * .16 + sh + W * .06);
    return new Promise(r => c.toBlob(r, 'image/png'));
  }
  on('rv-save', async () => { const cr = list[0]; download(await poster(cr, 1200, 1500), fileName(cr)); toast('נשמר בהורדות'); });
  on('rv-share', async () => {
    const cr = list[0], blob = await poster(cr, 1080, 1920), f = new File([blob], fileName(cr).replace('.png', '-story.png'), { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f], title: cr.name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    download(blob, f.name); toast('תמונת סטורי נשמרה בהורדות');
  });

  // ---------- idle → home ----------
  let idleT = null;
  function armIdle() { clearTimeout(idleT); if (cur !== 'home') idleT = setTimeout(() => { stopTimer(); show('home'); }, CONFIG.idleBackSec * 1000); }
  ['pointerdown', 'keydown', 'wheel'].forEach(ev => addEventListener(ev, armIdle, { passive: true }));
  addEventListener('keydown', e => { if (e.key === 'Escape') { stopTimer(); show('home'); } });

  // ---------- boot ----------
  Store.open().then(() => Promise.all([Store.all('parts'), Store.all('creatures')])).then(([ps, crs]) => {
    Creature.init(ps);
    saved = crs.filter(c => c.parts.every(id => Creature.parts.has(id))).sort((a, b) => b.created - a.created);
    for (let i = 0; i < CONFIG.starterCreatures; i++) starters.push(Creature.make(Creature.match(null), null));
    mode = isPhone() ? 'm' : 'd'; mountPaper(); Draw.setup(); show('home'); fit();
    // debugging/tests: open a screen directly with #draw, #result, #about …
    const h = location.hash.slice(1); if (h === 'draw') startDraw('body'); else if (h === 'result') { list = galleryList(); show('result'); } else if (h) show(h);
  });
})();
