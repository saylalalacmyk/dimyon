// The drawing page: canvas, tools, 60-second timer, photo upload and the fold.
const $ = id => document.getElementById(id);
const PW = 516, PH = 708;          // the paper, in Figma pixels
const SECONDS = 60;
const still = matchMedia('(prefers-reduced-motion: reduce)');

// Small repeatable noise, so a stroke wobbles the same way in the same cel
const noise = (i, seed) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

export class Studio {
  constructor({onFold}) {
    this.onFold = onFold;
    this.canvas = $('canvas');
    this.canvas.width = PW * 2; this.canvas.height = PH * 2;
    this.ctx = this.canvas.getContext('2d');
    this.items = []; this.holds = new Set(); this.tool = 'brush'; this.color = '#111111'; this.erasing = false; this.cel = 0;
    this.bind(); this.mark();
  }

  /* ---------- session ---------- */
  reset() {
    this.stop(); this.items = []; this.live = null; this.left = SECONDS * 1000; this.folded = false;
    this.tool = 'brush'; this.color = '#111111'; this.erasing = false;
    document.querySelectorAll('.slider').forEach(r => { r.value = r.defaultValue; });   // every drawing starts from the middle sizes
    $('board').classList.remove('folding'); $('board').querySelectorAll('.flap,.half').forEach(n => n.remove());
    this.canvas.style.visibility = '';
    this.mark(); this.paint(); this.showTime();
  }
  start() {
    if (this.folded || this.running) return;
    this.running = true; this.last = performance.now(); this.celAt = 0;
    const tick = now => {
      if (!this.running) return;
      if (!this.holds.size) this.left = Math.max(0, this.left - Math.max(0, now - this.last));
      this.last = now;
      this.showTime();
      if (now - this.celAt > 190 && !still.matches) { this.celAt = now; this.cel = (this.cel + 1) % 3; this.stale = true; }
      if (this.stale) this.paint();             // at most once a frame, however fast the pen reports
      if (this.left <= 0) return this.fold();
      this.frame = requestAnimationFrame(tick);
    };
    this.frame = requestAnimationFrame(tick);
  }
  // The clock stands still while anything holds it: a photo being chosen, the "leave?" question
  hold(why, on) { this.holds[on ? 'add' : 'delete'](why); }
  stop() { this.running = false; this.holds.clear(); cancelAnimationFrame(this.frame); }
  showTime() {
    // minutes and seconds, 1:00 → 0:00, on every screen
    const sec = Math.ceil(this.left / 1000);
    $('timer').textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
  }

  /* ---------- input ---------- */
  bind() {
    const c = this.canvas;
    const at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * PW, (e.clientY - r.top) / r.height * PH]; };
    c.addEventListener('pointerdown', e => {
      if (!this.running || this.live || e.button > 0) return;      // one finger draws; a resting palm does not
      c.setPointerCapture(e.pointerId); this.pointer = e.pointerId;
      const size = $('size-' + this.tool).valueAsNumber / 100;
      this.live = {tool: this.erasing ? 'eraser' : this.tool, color: this.color, size, pts: [at(e)], seed: this.items.length + 1};
      this.items.push(this.live); this.stale = true;
    });
    c.addEventListener('pointermove', e => {
      if (!this.live || e.pointerId !== this.pointer) return;
      for (const ev of (e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e])) {
        const p = at(ev), q = this.live.pts.at(-1);
        if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 2.5) this.live.pts.push(p);
      }
      this.stale = true;
    });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => { if (e.pointerId === this.pointer) this.live = null; });

    document.querySelectorAll('.slider').forEach(s => {
      const pick = () => { this.tool = s.dataset.tool; this.erasing = false; this.mark(); };
      s.addEventListener('pointerdown', pick); s.addEventListener('input', pick);
    });
    document.querySelectorAll('.tool-label').forEach(l => l.addEventListener('click', () => {
      this.tool = $(l.htmlFor).dataset.tool; this.erasing = false; this.mark();
    }));
    document.querySelectorAll('.swatch').forEach(b => {
      b.addEventListener('click', () => { this.color = b.dataset.color; this.erasing = false; this.mark(); });
    });
    $('eraser').addEventListener('click', () => { this.erasing = !this.erasing; this.mark(); });
    const undo = () => { this.items.pop(); this.live = null; this.paint(); };
    $('undo').addEventListener('click', undo);
    // by the key's place, so it works with a Hebrew keyboard too
    addEventListener('keydown', e => { if (this.running && (e.metaKey || e.ctrlKey) && !e.shiftKey && e.code === 'KeyZ') { e.preventDefault(); undo(); } });
    $('fold').addEventListener('click', () => this.fold());

    // The clock waits while a photo is being chosen
    const file = $('upload');
    file.addEventListener('click', () => this.hold('photo', true));
    file.addEventListener('cancel', () => this.hold('photo', false));
    addEventListener('focus', () => setTimeout(() => { if (!this.loading) this.hold('photo', false); }, 600));
    file.addEventListener('change', async () => {
      const f = file.files[0], items = this.items; file.value = '';
      this.loading = true;
      try { if (f) { items.push({tool: 'photo', image: await loadPhoto(f)}); this.stale = true; } }     // items: this drawing, even if another has begun
      catch { /* not an image the browser can read: leave the page as it was */ }
      this.loading = false; this.hold('photo', false);
    });
  }
  // The active tool is the one that jitters
  mark() {
    document.querySelectorAll('.slider').forEach(s => s.classList.toggle('is-on', !this.erasing && s.dataset.tool === this.tool));
    document.querySelectorAll('.tool-label').forEach(l => l.classList.toggle('is-on', !this.erasing && l.htmlFor === 'size-' + this.tool));
    document.querySelectorAll('.swatch').forEach(b => { const on = !this.erasing && b.dataset.color === this.color; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', on); });
    $('eraser').classList.toggle('is-on', this.erasing); $('eraser').setAttribute('aria-pressed', this.erasing);
  }

  /* ---------- drawing ---------- */
  paint() {
    const g = this.ctx; this.stale = false;
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, PW, PH);
    for (const it of this.items) DRAW[it.tool](g, it, this.cel);
    g.globalCompositeOperation = 'source-over';
  }

  /* ---------- fold ---------- */
  async fold() {
    if (this.folded || !this.running) return;
    this.folded = true; this.live = null; this.stop();
    const paper = document.querySelector('.board-paper');
    if (!still.matches) {
      const url = this.canvas.toDataURL();
      const face = (cls, pos) => { const d = document.createElement('div'); d.className = cls; d.style.cssText = `background-image:url(${url}),url(assets/paper.webp);background-size:100% 200%,cover;background-position:50% ${pos},50%;background-color:var(--sheet)`; return d; };
      const half = face('half', '0');
      const flap = document.createElement('div'); flap.className = 'flap';
      const back = document.createElement('div'); back.className = 'back sheet';
      flap.append(face('front', '100%'), back);
      this.canvas.style.visibility = 'hidden';
      $('board').classList.add('folding'); paper.append(half, flap);
      await Promise.race([flap.getAnimations()[0]?.finished.catch(() => {}), new Promise(r => setTimeout(r, 1200))]);
      await new Promise(r => setTimeout(r, 250));
      half.remove(); flap.remove(); $('board').classList.remove('folding');
    }
    this.canvas.style.visibility = 'hidden';   // nobody sees what was drawn
    if (document.documentElement.dataset.view === 'draw') this.onFold();
  }

  // The drawing without its empty margins, as a transparent PNG file (null if nothing was drawn)
  export() {
    this.cel = 0; this.paint();
    const {width: w, height: h} = this.canvas, px = this.ctx.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < x0) return null;
    const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(this.canvas, -x0, -y0);
    return new Promise(res => out.toBlob(res, 'image/png'));
  }
}

const wobble = (it, cel, amount) => it.pts.map(([x, y], i) => {
  // neighbouring points share noise, so the line bends rather than shakes
  const k = i / 3, a = Math.floor(k), t = k - a, s = it.seed * 7 + cel;
  const mix = o => noise(a + o, s) * (1 - t) + noise(a + 1 + o, s) * t;
  // plus a finer, smaller wobble on top, so the line trembles as well as bends
  const k2 = i / 1.4, a2 = Math.floor(k2), t2 = k2 - a2;
  const fine = o => noise(a2 + o, s + 40) * (1 - t2) + noise(a2 + 1 + o, s + 40) * t2;
  return [x + (mix(0) + fine(0) * .4) * amount, y + (mix(900) + fine(900) * .4) * amount];
});
function trace(g, pts) {
  g.beginPath(); g.moveTo(...pts[0]);
  if (pts.length === 1) g.lineTo(pts[0][0] + .1, pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) g.quadraticCurveTo(...pts[i], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2);
  if (pts.length > 1) g.lineTo(...pts.at(-1));
}
const DRAW = {
  // Brush: thick when slow, thin when fast
  brush(g, it, cel) {
    const pts = wobble(it, cel, 3.6), max = 2 + it.size * 24;
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = g.fillStyle = it.color; g.lineCap = 'round';
    let w = max * .7;
    if (pts.length === 1) { g.beginPath(); g.arc(...pts[0], w / 2, 0, 7); g.fill(); }
    for (let i = 1; i < pts.length; i++) {
      const v = Math.hypot(it.pts[i][0] - it.pts[i - 1][0], it.pts[i][1] - it.pts[i - 1][1]);
      w += (max * Math.max(.22, 1 - v / 26) - w) * .25;
      g.lineWidth = w; g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke();
    }
  },
  // Marker: one even line
  marker(g, it, cel) {
    g.globalCompositeOperation = 'source-over'; g.strokeStyle = it.color; g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 1 + it.size * 9; trace(g, wobble(it, cel, 3.2)); g.stroke();
  },
  // Dots: a spray of ink specks
  dots(g, it, cel) {
    g.globalCompositeOperation = 'source-over'; g.fillStyle = it.color;
    const r = 5 + it.size * 40;
    it.pts.forEach(([x, y], i) => {
      for (let k = 0; k < 7; k++) {
        const n = i * 7 + k, a = noise(n, it.seed) * Math.PI, d = Math.abs(noise(n, it.seed + 50)) * r;
        g.beginPath(); g.arc(x + Math.cos(a) * d + noise(n, cel + 90) * 1.2, y + Math.sin(a) * d + noise(n, cel + 95) * 1.2, .8 + Math.abs(noise(n, it.seed + 70)) * 1.7, 0, 7); g.fill();
      }
    });
  },
  eraser(g, it) {
    g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.lineCap = g.lineJoin = 'round';
    g.lineWidth = 30; trace(g, it.pts); g.stroke();
  },
  photo(g, it) {
    const s = Math.min(PW * .86 / it.image.width, PH * .86 / it.image.height), w = it.image.width * s, h = it.image.height * s;
    g.globalCompositeOperation = 'source-over'; g.drawImage(it.image, (PW - w) / 2, (PH - h) / 2, w, h);
  },
};

// Photos join the black-and-white world of the page
async function loadPhoto(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const k = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.max(1, img.naturalWidth * k); c.height = Math.max(1, img.naturalHeight * k);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = .299 * p[i] + .587 * p[i + 1] + .114 * p[i + 2];
    g.putImageData(d, 0, 0);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
