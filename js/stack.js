/* =========================================================================
   stack.js — the paper stack (same maths as the studio's Paper stack tab).
   Sheets land one after another; the creature is printed on the top sheet
   (and faintly on the sheets underneath), and its lines keep boiling.
   ========================================================================= */
window.Stack = (() => {
  const P = () => Object.assign({ size: .78, depth: 7, tilt: 3.5, shift: .018, spread: .018, speed: 2.2, landing: 'snap', backMode: 'colors', colorCount: 3,
    c1: '#f1f0ec', c2: '#dcdcd7', c3: '#c9c9c4', c4: '#dedcd6', c5: '#3b5bdb', sheetOpacity: .96, showUnder: true, underInk: .6, inkOpacity: 1, shadow: true,
    backShade: .04, jitterOn: true, jitterFps: 8, running: true, paperRGB: [242, 241, 237] },
    (window.STACK_PRESET && window.STACK_PRESET.settings) || window.STACK_PRESET || {});
  const ASPECT = 458 / 350.8;        // sheet height / width = the cards in the Figma gallery frame

  // the creature printed on one sheet: 3 boil frames, parts stacked head / body / legs
  const prints = new Map();
  async function printOf(cr) {
    if (prints.has(cr.id)) return prints.get(cr.id);
    const pr = (async () => {
      const W = 600, H = Math.round(W * ASPECT), fr = await Promise.all(cr.parts.map(id => { const p = Creature.parts.get(id); return p ? Creature.frames(p) : null; }));
      return [0, 1, 2].map(k => {
        const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.filter = 'url(#bleed)'; // ink bleed
        const padX = W * .25, padY = H * .07, slotH = (H - padY * 2) / 3;   // like Figma: the creature is a column in the middle of the sheet
        fr.forEach((f, i) => { if (!f) return; const im = f[k], bw = W - padX * 2, bh = slotH * .92, s = Math.min(bw / im.width, bh / im.height);
          x.drawImage(im, (W - im.width * s) / 2, padY + i * slotH + (slotH - im.height * s) / 2, im.width * s, im.height * s); });
        return c;
      });
    })();
    prints.set(cr.id, pr); return pr;
  }

  function seedOf(id) { let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 9973; return h; }
  function makeHash(seed) { return n => { const x = Math.sin((n + seed * .618) * 127.1 + seed * 3.7) * 43758.5453; return x - Math.floor(x); }; }

  // draw one frame of a stack. t = seconds since it started landing (Infinity = settled)
  // same maths as the studio: sheets keep landing at `speed` per second and the
  // stack always shows the last `depth` of them. t = seconds since it appeared.
  function paint(ctx, W, H, cr, print, t, k) {
    const o = P(), hash = makeHash(seedOf(cr.id)), depth = Math.max(2, Math.round(o.depth));
    const cols = [o.c1, o.c2, o.c3, o.c4, o.c5].slice(0, Math.max(1, Math.round(o.colorCount)));
    const sw = Math.min(W, H / ASPECT) * o.size / (1 + o.spread * Math.min(depth, 6) * 1.2), sh = sw * ASPECT;
    const tilt = o.tilt * Math.PI / 180, shift = o.shift * Math.min(W, H), spreadPx = o.spread * Math.min(W, H);
    const pos = (o.running ? t : 0) * o.speed + depth - 1, top = Math.floor(pos), landT = (pos - top) / o.speed;
    const colorOf = n => { let c = Math.floor(hash(n * 3.1) * cols.length); if (cols.length > 1 && c === Math.floor(hash((n - 1) * 3.1) * cols.length)) c = (c + 1 + Math.floor(hash(n * 7.7) * (cols.length - 1))) % cols.length; return cols[c]; };
    ctx.clearRect(0, 0, W, H);
    for (let n = top - depth + 1; n <= top; n++) {
      const isTop = n === top, back = top - n;
      let rot = (hash(n * 1.7) * 2 - 1) * tilt + back * o.spread * .9 * (hash(n * 4.3) > .5 ? 1 : -1);
      let dx = (hash(n * 2.3) * 2 - 1) * shift + back * spreadPx * (hash(n * 8.1) > .5 ? 1 : -1);
      let dy = (hash(n * 5.9) * 2 - 1) * shift + back * spreadPx * .7, sc = 1;
      if (isTop && o.landing !== 'snap') {
        const ee = 1 - Math.pow(1 - Math.min(1, landT / .25), 3);
        if (o.landing === 'drop') { sc = 1 + .12 * (1 - ee); rot += .12 * (1 - ee) * Math.sign(rot || 1); }
        else { dx += (1 - ee) * sw * .9 * (hash(n * 9.1) > .5 ? 1 : -1); rot += .2 * (1 - ee); }
      }
      ctx.save(); ctx.translate(W / 2 + dx, H / 2 + dy); ctx.rotate(rot); ctx.scale(sc, sc);
      if (o.shadow) { ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = Math.min(W, H) * .018; ctx.shadowOffsetY = Math.min(W, H) * .004; }
      let fill = colorOf(n);
      if (o.backMode === 'paper') { const kk = Math.max(0, 1 - back * o.backShade); fill = `rgb(${o.paperRGB.map(v => Math.round(v * kk)).join(',')})`; }
      ctx.globalAlpha = o.sheetOpacity; ctx.fillStyle = fill; ctx.fillRect(-sw / 2, -sh / 2, sw, sh); ctx.shadowColor = 'transparent';
      if (print && (isTop || o.showUnder)) {
        ctx.globalAlpha = isTop ? o.inkOpacity : o.underInk; ctx.globalCompositeOperation = 'multiply';
        ctx.drawImage(print[o.jitterOn ? k : 0], -sw / 2, -sh / 2, sw, sh); ctx.globalCompositeOperation = 'source-over';
      }
      ctx.restore();
    }
  }

  // ---------- live stacks on the page ----------
  // play: true = sheets keep landing (your result), false = still until play is turned on (hover)
  const live = new Set();
  function mount(holder, cr, { w = 603, h = 558, play = false } = {}) {
    const cv = document.createElement('canvas'); cv.className = 'stack-cv'; holder.appendChild(cv);
    const dpr = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const s = { cv, cr, print: null, play, t: 0, dirty: true };
    printOf(cr).then(p => { s.print = p; s.dirty = true; });
    live.add(s); return s;
  }
  let last = performance.now();
  function loop(now) {
    const o = P(), k = Math.floor(now / 1000 * o.jitterFps) % 3, dt = Math.min(.1, (now - last) / 1000); last = now;
    for (const s of live) {
      if (!s.cv.isConnected) { live.delete(s); continue; }
      if (!s.print || s.cv.closest('[hidden]')) continue;
      if (s.play) s.t += dt;
      const sheet = Math.floor(s.t * o.speed), kk = s.play ? k : 0;
      if ((s.play && o.landing !== 'snap') || sheet !== s.sheet || kk !== s.k || s.dirty) { paint(s.cv.getContext('2d'), s.cv.width, s.cv.height, s.cr, s.print, s.t, kk); s.k = kk; s.sheet = sheet; s.dirty = false; }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  // a still, for saving / sharing
  async function still(cr, W, H) { const c = document.createElement('canvas'); c.width = W; c.height = H; paint(c.getContext('2d'), W, H, cr, await printOf(cr), 0, 0); return c; }

  return { mount, still };
})();
