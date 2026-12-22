/* =========================================================================
   draw.js — the paper: wiggly brushes, photo cut-outs, undo, eraser.
   Every line is kept as points and redrawn with 3 slightly different
   wobbles, cycled a few times a second, so the lines "boil".
   ========================================================================= */
window.Draw = (() => {
  const CW = 726, CH = 1000;           // paper size in the design (portrait sheet, same shape on desktop and phone)
  const WIG = 2.2, MAXPHOTOS = 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const ph3 = () => [0, 1, 2].map(() => [R(0, 6.3), R(0, 6.3), R(0, 6.3), R(0, 6.3), R(.025, .05), R(.09, .16)]);

  // ---------- geometry of a wobbly line ----------
  function jp(S, i, k, a) {
    const q = S.p[i], h = S.ph[k], s = S.s[i];
    return [q[0] + a * (Math.sin(s * h[4] + h[0]) * .65 + Math.sin(s * h[5] + h[1]) * .35),
            q[1] + a * (Math.sin(s * h[4] + h[2]) * .65 + Math.sin(s * h[5] + h[3]) * .35)];
  }
  const imgCache = new Map();
  function imgEl(src, onload) {
    let im = imgCache.get(src);
    if (!im) { im = new Image(); im.onload = () => onload && onload(); im.src = src; imgCache.set(src, im); }
    return im;
  }
  function drawItem(x, S, k, a, onload) {
    if (S.t === 'img') {
      const im = imgEl(S.src, onload); if (!im.complete || !im.naturalWidth) return;
      const h = S.ph[k];
      x.save(); x.globalCompositeOperation = 'source-over';
      x.translate(S.x + a * .8 * Math.sin(h[0]), S.y + a * .8 * Math.sin(h[1])); x.rotate(S.r + a * .006 * Math.sin(h[2]));
      x.drawImage(im, -S.w / 2, -S.h / 2, S.w, S.h); x.restore(); return;
    }
    const n = S.p.length; if (!n) return;
    x.globalCompositeOperation = S.t === 'eraser' ? 'destination-out' : 'source-over';
    x.strokeStyle = x.fillStyle = S.t === 'eraser' ? '#000' : S.c; x.lineCap = x.lineJoin = 'round';
    if (S.t === 'dots') {
      const gap = Math.max(S.w * 2.4, 7); let nx = 0;
      for (let i = 0; i < n; i++) if (S.s[i] >= nx) { const P = jp(S, i, k, a); x.beginPath(); x.arc(P[0], P[1], S.w * .55 * (.85 + .3 * Math.abs(Math.sin(i * 7.3 + k * 2.1))), 0, 6.284); x.fill(); nx = S.s[i] + gap; }
      x.globalCompositeOperation = 'source-over'; return;
    }
    if (n === 1) { const P = jp(S, 0, k, a); x.beginPath(); x.arc(P[0], P[1], S.p[0][2] / 2, 0, 6.284); x.fill(); x.globalCompositeOperation = 'source-over'; return; }
    if (S.t === 'brush') {
      let A = jp(S, 0, k, a), i = 1;
      while (i < n) { const w = Math.round(S.p[i][2] * 2) / 2; x.lineWidth = w; x.beginPath(); x.moveTo(A[0], A[1]); while (i < n && Math.round(S.p[i][2] * 2) / 2 === w) { A = jp(S, i, k, a); x.lineTo(A[0], A[1]); i++; } x.stroke(); }
    } else {
      x.lineWidth = S.p[0][2]; x.beginPath(); let P = jp(S, 0, k, a); x.moveTo(P[0], P[1]);
      for (let i = 1; i < n; i++) { P = jp(S, i, k, a); x.lineTo(P[0], P[1]); } x.stroke();
    }
    x.globalCompositeOperation = 'source-over';
  }
  function drawItems(x, items, k, a, onload) { for (const S of items) drawItem(x, S, k, a, onload); x.globalCompositeOperation = 'source-over'; }

  // ---------- saving / loading ----------
  const r1 = v => Math.round(v * 10) / 10, r3 = v => Math.round(v * 1000) / 1000;
  function pack(items) {
    return items.map(S => S.t === 'img'
      ? { t: 'img', x: r1(S.x), y: r1(S.y), w: r1(S.w), h: r1(S.h), r: r3(S.r), src: S.src, ph: S.ph.map(h => h.map(r3)) }
      : { t: S.t, c: S.c, w: S.w, ph: S.ph.map(h => h.map(r3)), p: S.p.map(q => [r1(q[0]), r1(q[1]), r1(q[2])]) });
  }
  function unpack(items) {
    return (items || []).map(S => {
      if (S.t === 'img') return S;
      const s = [0]; for (let i = 1; i < S.p.length; i++) s.push(s[i - 1] + Math.hypot(S.p[i][0] - S.p[i - 1][0], S.p[i][1] - S.p[i - 1][1]));
      return { ...S, s };
    });
  }
  function bbox(items) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const S of items) {
      if (S.t === 'eraser') continue;
      if (S.t === 'img') { const r = Math.hypot(S.w, S.h) / 2; x0 = Math.min(x0, S.x - r); y0 = Math.min(y0, S.y - r); x1 = Math.max(x1, S.x + r); y1 = Math.max(y1, S.y + r); continue; }
      for (const q of S.p) { const m = q[2] / 2 + WIG + 2; x0 = Math.min(x0, q[0] - m); y0 = Math.min(y0, q[1] - m); x1 = Math.max(x1, q[0] + m); y1 = Math.max(y1, q[1] + m); }
    }
    if (!isFinite(x0)) return null;
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(CW, x1); y1 = Math.min(CH, y1);
    return { x: x0, y: y0, w: Math.max(4, x1 - x0), h: Math.max(4, y1 - y0) };
  }
  // three cropped frames of a saved drawing (used by the creatures)
  async function frames(items, box, scale = 1.6) {
    const its = unpack(items);
    await Promise.all(its.filter(S => S.t === 'img').map(S => new Promise(r => { const im = imgEl(S.src); if (im.complete) r(); else { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); } })));
    return [0, 1, 2].map(k => {
      const c = document.createElement('canvas'); c.width = Math.ceil(box.w * scale); c.height = Math.ceil(box.h * scale);
      const x = c.getContext('2d'); x.setTransform(scale, 0, 0, scale, -box.x * scale, -box.y * scale); drawItems(x, its, k, WIG); return c;
    });
  }

  // ---------- photo → photocopied cut-out ----------
  async function photoToGray(file) {
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
    catch (e) { src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = URL.createObjectURL(file); }); }
    const s = Math.min(1, 520 / Math.max(src.width, src.height)), w = Math.max(1, Math.round(src.width * s)), h = Math.max(1, Math.round(src.height * s));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.drawImage(src, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h), hist = new Array(256).fill(0);
    for (let i = 0; i < w * h; i++) { const v = (d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11) | 0; g[i] = d[i * 4 + 3] < 20 ? 255 : v; hist[g[i]]++; }
    let sum = 0, sumB = 0, wB = 0, best = 0, thr = 128;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    for (let t = 0; t < 256; t++) { wB += hist[t]; if (!wB) continue; const wF = w * h - wB; if (!wF) break; sumB += t * hist[t]; const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) ** 2; if (v > best) { best = v; thr = t; } }
    return { w, h, g, thr };
  }
  function grayToSrc(G, ink) {
    const c = document.createElement('canvas'); c.width = G.w; c.height = G.h; const x = c.getContext('2d'), o = x.createImageData(G.w, G.h), D = o.data;
    const rgb = [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16));
    for (let i = 0; i < G.w * G.h; i++) { const n = (Math.random() - .5) * 26; if (G.g[i] + n < G.thr) { D[i * 4] = rgb[0]; D[i * 4 + 1] = rgb[1]; D[i * 4 + 2] = rgb[2]; D[i * 4 + 3] = 255; } }
    x.putImageData(o, 0, 0); return c.toDataURL('image/png');
  }

  // ---------- the live paper ----------
  const st = { tool: 'marker', ink: '#111111', size: { brush: .5, marker: .5, dots: .5 }, eraser: false, items: [], sel: null, enabled: false };
  let cv, ctx, dirty = true, cur = null, drag = null, dpr = 1;
  const sizeOf = t => 2 + st.size[t] * 34;

  function setup() {
    cv = document.getElementById('cv'); ctx = cv.getContext('2d');
    const fit = () => { dpr = Math.min(2, window.devicePixelRatio || 1) * 1.25; cv.width = Math.round(CW * dpr); cv.height = Math.round(CH * dpr); dirty = true; };
    fit(); addEventListener('resize', fit);
    const toP = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * CW / r.width, (e.clientY - r.top) * CH / r.height]; };
    const hit = (S, x, y) => { const dx = x - S.x, dy = y - S.y, c = Math.cos(-S.r), s = Math.sin(-S.r); return Math.abs(dx * c - dy * s) <= S.w / 2 + 10 && Math.abs(dx * s + dy * c) <= S.h / 2 + 10; };
    cv.addEventListener('pointerdown', e => {
      if (!st.enabled) return; cv.setPointerCapture(e.pointerId); const [x, y] = toP(e);
      const photo = [...st.items].reverse().find(S => S.t === 'img' && hit(S, x, y));
      if (photo && !st.eraser) { st.sel = photo; drag = { x0: x, y0: y, sx: photo.x, sy: photo.y }; cv.classList.add('moving'); dirty = true; return; }
      st.sel = null;
      const t = st.eraser ? 'eraser' : st.tool, w = st.eraser ? sizeOf(st.tool) * 2.2 : sizeOf(t);
      cur = { t, c: st.ink, w, p: [], s: [], ph: ph3() }; addPt(cur, x, y, e); st.items.push(cur); dirty = true;
    });
    cv.addEventListener('pointermove', e => {
      if (drag && st.sel) { const [x, y] = toP(e); st.sel.x = drag.sx + x - drag.x0; st.sel.y = drag.sy + y - drag.y0; dirty = true; return; }
      if (!cur) return; (e.getCoalescedEvents?.() || [e]).forEach(ev => { const [x, y] = toP(ev); addPt(cur, x, y, ev); }); dirty = true;
    });
    const end = () => { cur = null; drag = null; cv.classList.remove('moving'); };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
    cv.addEventListener('wheel', e => {
      if (!st.sel) return; e.preventDefault();
      if (e.shiftKey || e.altKey) st.sel.r += e.deltaY * .003; else { const f = Math.exp(-e.deltaY * .0015); st.sel.w *= f; st.sel.h *= f; }
      dirty = true;
    }, { passive: false });
    addEventListener('keydown', e => {
      if (!st.enabled) return;
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); undo(); }
      if ((e.key === 'Delete' || e.key === 'Backspace') && st.sel && document.activeElement === document.body) { st.items = st.items.filter(S => S !== st.sel); st.sel = null; dirty = true; }
    });
    let lastK = -1;
    const loop = now => {
      const k = Math.floor(now / 125) % 3;
      if (k !== lastK || dirty) { lastK = k; dirty = false; paint(k); }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  function addPt(S, x, y, ev) {
    const n = S.p.length, base = S.w;
    if (!n) { S.p.push([x, y, S.t === 'brush' ? base * .6 : base]); S.s.push(0); S.tm = ev.timeStamp; return; }
    const L = S.p[n - 1], d = Math.hypot(x - L[0], y - L[1]); if (d < 1.2) return;
    let w = base;
    if (S.t === 'brush') { const sp = d / Math.max(ev.timeStamp - S.tm, 1); const tgt = ev.pointerType === 'pen' && ev.pressure ? base * (.25 + ev.pressure * 1.6) : base * Math.min(1.7, Math.max(.3, 1.7 - sp * .9)); w = L[2] * .75 + tgt * .25; }
    S.tm = ev.timeStamp; const steps = Math.ceil(d / 4), s0 = S.s[n - 1];
    for (let j = 1; j <= steps; j++) { const f = j / steps; S.p.push([L[0] + (x - L[0]) * f, L[1] + (y - L[1]) * f, L[2] + (w - L[2]) * f]); S.s.push(s0 + d * f); }
  }
  function paint(k) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); drawItems(ctx, st.items, k, WIG, () => dirty = true);
    if (st.sel) {
      const S = st.sel; ctx.save(); ctx.translate(S.x, S.y); ctx.rotate(S.r); ctx.setLineDash([7, 5]); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.strokeRect(-S.w / 2, -S.h / 2, S.w, S.h);
      ctx.setLineDash([]); ctx.fillStyle = '#000'; for (const [px, py] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(px * S.w / 2 - 6, py * S.h / 2 - 6, 12, 12); ctx.restore();
    }
  }
  function undo() { const S = st.items.pop(); if (S === st.sel) st.sel = null; dirty = true; }
  async function addPhoto(file) {
    if (st.items.filter(S => S.t === 'img').length >= MAXPHOTOS) return 'max';
    const G = await photoToGray(file), sc = Math.min(420 / G.w, 380 / G.h);
    const S = { t: 'img', x: CW / 2, y: CH / 2, w: G.w * sc, h: G.h * sc, r: 0, ph: ph3(), src: grayToSrc(G, st.ink === '#ffffff' ? '#111111' : st.ink) };
    st.items.push(S); st.sel = S; dirty = true; return 'ok';
  }
  function reset() { st.items = []; st.sel = null; st.eraser = false; dirty = true; }
  function result() { const items = pack(st.items); const box = bbox(st.items); return { items, bbox: box }; }

  return { setup, reset, undo, addPhoto, result, frames, unpack, st, set dirty(v) { dirty = v; }, CW, CH };
})();
