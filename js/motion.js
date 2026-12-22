/* Motion from the Figma notes ("bird motion / icons changing / jitter to title and elements"):
   1. boil: title + icons wobble like a hand-drawn loop (3 times a second, like the paper stack's jitterFps)
   2. ticker: the icon between the texts changes each time it comes round; hover: letters hop, buttons flip, an icon pops out
   3. the bird sits in its place and watches the mouse; come close and it takes off, then flies back
      (mirrored when it heads left, as in Figma "Frame 160").
   Everything stops for people who ask their system for reduced motion. */
(function () {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const TAU = Math.PI * 2;
  const rnd = (a, b) => a + Math.random() * (b - a);

  // ---------- 1. boil ----------
  const noise = document.getElementById('boil-noise');
  const FPS = (window.STACK_PRESET && STACK_PRESET.settings && STACK_PRESET.settings.jitterFps) || 3;
  let seed = 0;
  if (noise) setInterval(() => { seed = (seed + 1) % 3; noise.setAttribute('seed', 1 + seed * 7); }, 1000 / FPS);

  const ICONS = { i05: [267, 264], i09: [318, 249], i14: [219, 276], i21: [315, 309], i28: [342, 198], i32: [381, 246], i34: [198, 279], i46: [246, 282] };
  const ICON_KEYS = Object.keys(ICONS);
  for (const k of ICON_KEYS) { const im = new Image(); im.src = `assets/icons2/${k}.png`; }   // preload
  const pickIcon = not => { let k; do k = ICON_KEYS[Math.floor(Math.random() * ICON_KEYS.length)]; while (k === not); return k; };
  const frameXY = (fr, e) => { const r = fr.getBoundingClientRect(), sc = r.width / fr.offsetWidth; return [(e.clientX - r.left) / sc, (e.clientY - r.top) / sc]; };

  // ---------- 2. ticker: the icon between the texts changes now and then (each time it comes round) ----------
  for (const tr of document.querySelectorAll('.tk-track')) {
    const segs = [...tr.querySelectorAll('.tk-seg')].sort((p, q) => q.dataset.j - p.dataset.j);   // j = 1, 0, -1, -2
    const ims = segs.map(sg => sg.querySelector('img.el')); if (ims.some(i => !i)) continue;
    const box = ['left', 'top', 'width', 'height'].map(p => parseFloat(ims[0].style[p]));
    const orig = ims[0].getAttribute('src');
    const set = (im, k) => {
      if (k === 'orig') { im.src = orig; Object.assign(im.style, { left: box[0] + 'px', top: box[1] + 'px', width: box[2] + 'px', height: box[3] + 'px' }); }
      else { const [nw, nh] = ICONS[k], H = box[3] * 1.25, W = H * nw / nh;
        im.src = `assets/icons2/${k}.png`; Object.assign(im.style, { left: box[0] + (box[2] - W) / 2 + 'px', top: box[1] + (box[3] - H) / 2 + 'px', width: W + 'px', height: H + 'px' }); }
      im.dataset.k = k;
    };
    ims.forEach(i => i.dataset.k = 'orig');
    // each loop the track jumps back one segment: every segment takes over the icon of the one that was in its place,
    // and the segment about to slide in from the left gets a new icon (so nothing changes in view)
    tr.addEventListener('animationiteration', () => {
      for (let j = 0; j < ims.length - 1; j++) set(ims[j], ims[j + 1].dataset.k);
      set(ims[ims.length - 1], Math.random() < .2 ? 'orig' : pickIcon(ims[ims.length - 1].dataset.k));
    });
  }

  // ---------- 2b. hover: letters hop, the button flips, and a little icon pops out ----------
  if (matchMedia('(hover: hover)').matches) {
    const split = el => {
      if (el.dataset.split) return; el.dataset.split = 1; let i = 0;
      const walk = n => { for (const c of [...n.childNodes]) {
        if (c.nodeType === 3) { const f = document.createDocumentFragment();
          for (const ch of c.textContent) { if (/\s/.test(ch)) { f.appendChild(document.createTextNode(ch)); continue; }
            const sp = document.createElement('span'); sp.className = 'ch'; sp.textContent = ch;
            sp.style.setProperty('--i', i++); sp.style.setProperty('--r', (Math.random() * 16 - 8).toFixed(1) + 'deg'); f.appendChild(sp); }
          c.replaceWith(f); }
        else if (c.nodeType === 1) walk(c); } };
      walk(el);
    };
    const groups = new Map();
    for (const el of document.querySelectorAll('.screen [data-role]')) {
      const r = el.dataset.role; if (!/^(nav-|part-|start|fold|save-word|rv-save|rv-share|back|upload)/.test(r)) continue;
      const key = el.closest('.fr').dataset.fid + '|' + r; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(el);
    }
    for (const els of groups.values()) {
      const shaped = els.some(e => !e.classList.contains('tx'));     // has a shape behind the label -> flip colours
      els.forEach(e => { if (e.classList.contains('tx')) split(e); if (shaped) e.classList.add('flip'); });
      els.forEach(e => e.addEventListener('mouseenter', ev => {
        if (els.some(x => x.classList.contains('hov2'))) return;
        els.forEach(x => { x.classList.remove('hov2'); void x.offsetWidth; x.classList.add('hov2'); });
        pop(e.closest('.fr'), ev);
      }));
      els.forEach(e => e.addEventListener('mouseleave', ev => { if (!els.includes(ev.relatedTarget)) els.forEach(x => x.classList.remove('hov2')); }));
    }
    function pop(fr, ev) {
      const [x, y] = frameXY(fr, ev), k = pickIcon(), [nw, nh] = ICONS[k], H = fr.offsetWidth < 600 ? 34 : 54, W = H * nw / nh;
      const im = document.createElement('img'); im.className = 'pop-icon'; im.src = `assets/icons2/${k}.png`; im.alt = '';
      im.style.cssText = `left:${x - W / 2}px;top:${y - H - 14}px;width:${W}px;height:${H}px;--rot:${(Math.random() * 50 - 25).toFixed(0)}deg;--dx:${(Math.random() * 60 - 30).toFixed(0)}px`;
      fr.appendChild(im); setTimeout(() => im.remove(), 1000);
    }
  }

  // ---------- 3. the bird: sits in its place, watches the mouse, gets startled and flies off, then comes back ----------
  const R = window.BIRD_RIG;
  function Bird(img) {
    const fr = img.closest('.fr');
    const W = fr.offsetWidth, H = fr.offsetHeight;
    const ex = parseFloat(img.style.left), ey = parseFloat(img.style.top), ew = parseFloat(img.style.width);
    const s = ew / R.bw;                                  // bitmap px -> frame px
    const rig = document.createElement('div'); rig.className = 'bird-rig';
    rig.style.width = R.W * s + 'px'; rig.style.height = R.H * s + 'px';
    rig.style.transformOrigin = `${R.c[0] * s}px ${R.c[1] * s}px`;
    const mk = (n, piv) => { const i = document.createElement('img'); i.src = `assets/bird/${n}.png`; i.alt = '';
      if (piv) i.style.transformOrigin = `${piv[0] * s}px ${piv[1] * s}px`; rig.appendChild(i); return i; };
    const wu = mk('wing-up', R.pu), wd = mk('wing-down', R.pd); mk('body');
    img.after(rig);                                        // same layer as the design bird
    const home = { x: ex + R.bc[0] * s, y: ey + R.bc[1] * s }, ox = home.x - R.c[0] * s, oy = home.y - R.c[1] * s;
    const k = ew / 358;                                   // desktop 1, phone smaller
    const A0 = R.a0 * Math.PI / 180, RAD = 230 * k;       // how close the mouse can come before it takes off
    const st = { x: home.x, y: home.y, a: A0, turn: 0, speed: 0, sy: 1, t: 0, mode: 'sit', modeT: 0,
                 flapLeft: 0, flapT: 0, flapE: 0, nextFlap: rnd(3, 6), look: 0 };
    let mouse = null, lastMove = 0;
    fr.addEventListener('pointermove', e => { mouse = frameXY(fr, e); lastMove = performance.now(); });
    fr.addEventListener('pointerleave', () => { mouse = null; });
    fr.addEventListener('pointerdown', e => { mouse = frameXY(fr, e); if (Math.hypot(mouse[0] - st.x, mouse[1] - st.y) < RAD * 1.3) startle(); });
    const wrap = d => { d %= TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
    function flap(n, e) { st.flapLeft = n * .28; st.flapT = 0; st.flapE = e; }
    function startle() {
      if (st.mode === 'flee') return;
      st.mode = 'flee'; st.modeT = rnd(1.3, 2); st.speed = Math.max(st.speed, 160 * k); flap(99, 1);
      const away = mouse ? Math.atan2(st.y - mouse[1], st.x - mouse[0]) : st.a;
      st.fleeA = away + rnd(-.6, .6);
    }
    function steer(to, max, dt, gain = 2.2) { const want = Math.max(-max, Math.min(max, wrap(to - st.a) * 2)); st.turn += (want - st.turn) * Math.min(1, dt * gain); st.a += st.turn * dt; }
    function step(dt) {
      st.t += dt;
      const md = mouse ? Math.hypot(mouse[0] - st.x, mouse[1] - st.y) : 1e9;
      if (st.mode === 'sit') {
        // hovers in place: drifts a little, turns its head a touch toward the mouse, lazy flaps now and then
        const lookTo = mouse && md < RAD * 3 ? Math.max(-.3, Math.min(.3, wrap(Math.atan2(mouse[1] - st.y, mouse[0] - st.x) - A0) * .35)) : 0;
        st.look += (lookTo - st.look) * Math.min(1, dt * 3);
        st.a += (A0 + st.look - st.a) * Math.min(1, dt * 4); st.turn *= .9;
        st.x += (home.x - st.x) * Math.min(1, dt * 3); st.y += (home.y + Math.sin(st.t * 1.4) * 5 * k - st.y) * Math.min(1, dt * 3);
        st.speed = 0;
        st.nextFlap -= dt; if (st.nextFlap <= 0 && st.flapLeft <= 0) { flap(Math.round(rnd(2, 3)), .55); st.nextFlap = rnd(3.5, 7); }
        if (md < RAD && performance.now() - lastMove < 400) startle();
      } else if (st.mode === 'flee') {
        // shoots off away from the mouse, flapping hard; bends away from the page edges
        const m = 120 * k; let to = st.fleeA;
        const nx = st.x + Math.cos(to) * 200 * k, ny = st.y + Math.sin(to) * 200 * k;
        if (nx < m || nx > W - m || ny < m || ny > H - m) to = Math.atan2(H / 2 - st.y, W / 2 - st.x) + (mouse ? Math.sign(wrap(Math.atan2(st.y - mouse[1], st.x - mouse[0]) - to)) * .8 : 0);
        st.fleeA = st.fleeA + wrap(to - st.fleeA) * Math.min(1, dt * 2);
        steer(st.fleeA, 3.2, dt, 4);
        st.speed += (430 * k - st.speed) * Math.min(1, dt * 3);
        st.modeT -= dt; if (st.modeT <= 0) { st.mode = 'back'; st.flapLeft = Math.min(st.flapLeft, .56); }
      } else {
        // glides back home (or waits off to the side while the mouse is sitting on its spot)
        const hm = mouse ? Math.hypot(mouse[0] - home.x, mouse[1] - home.y) : 1e9;
        let tx = home.x, ty = home.y;
        if (hm < RAD * 1.2) { const aw = Math.atan2(home.y - mouse[1], home.x - mouse[0]); tx = Math.max(80 * k, Math.min(W - 80 * k, mouse[0] + Math.cos(aw) * RAD * 1.8)); ty = Math.max(80 * k, Math.min(H - 80 * k, mouse[1] + Math.sin(aw) * RAD * 1.8)); }
        const d = Math.hypot(tx - st.x, ty - st.y);
        steer(Math.atan2(ty - st.y, tx - st.x), 2.2, dt);
        const want = Math.min(230 * k, 40 * k + d * 1.4);
        st.speed += (want - st.speed) * Math.min(1, dt * 2);
        if (st.flapLeft <= 0 && Math.random() < dt * .5) flap(3, .8);
        if (md < RAD * .8 && performance.now() - lastMove < 400) startle();
        else if (hm >= RAD * 1.2 && d < 30 * k) { st.mode = 'sit'; st.look = wrap(st.a - A0) * .5; flap(2, .6); }
      }
      if (st.mode !== 'sit') { st.x += Math.cos(st.a) * st.speed * dt; st.y += Math.sin(st.a) * st.speed * dt; }
      // wings
      let e = 0, ph = 0;
      if (st.flapLeft > 0) { st.flapLeft -= dt; st.flapT += dt; ph = st.flapT / (st.mode === 'flee' ? .2 : .28) * TAU;
        e = st.flapE * Math.min(1, st.flapT / .2, Math.max(0, st.flapLeft) / .2 + .0001); }
      // mirrored side when heading left (Figma "Frame 160"); rolls over smoothly
      const c = Math.cos(st.a), side = c > .2 ? 1 : c < -.2 ? -1 : (st.sy >= 0 ? 1 : -1);
      st.sy += (side - st.sy) * Math.min(1, dt * 4);
      const beat = .5 - .5 * Math.cos(ph);
      let span = 1 - .62 * beat * e; const sweep = .28 * Math.sin(ph) * e;
      const bank = Math.max(-1, Math.min(1, st.turn / 1.6)), rightIsDown = st.sy >= 0;
      const inner = 1 - .32 * Math.abs(bank), outer = 1 + .05 * Math.abs(bank);
      const bu = (bank > 0) !== rightIsDown ? inner : outer, bd = (bank > 0) === rightIsDown ? inner : outer;
      wu.style.transform = `rotate(${sweep.toFixed(3)}rad) scaleY(${Math.max(.2, span * bu).toFixed(3)})`;
      wd.style.transform = `rotate(${(-sweep).toFixed(3)}rad) scaleY(${Math.max(.2, span * bd).toFixed(3)})`;
      const lift = 1 + .035 * Math.sin(ph) * e, sy = (st.sy < 0 ? -1 : 1) * Math.max(.12, Math.abs(st.sy));
      rig.style.transform = `translate(${(ox + st.x - home.x).toFixed(1)}px,${(oy + st.y - home.y).toFixed(1)}px) rotate(${st.a.toFixed(4)}rad) scale(${lift.toFixed(3)},${(sy * lift).toFixed(3)})`;
      img.style.visibility = 'hidden';
    }
    return { step };
  }
  const birds = [...document.querySelectorAll('img[data-role="bird"]')].map(el => ({ el, b: null }));
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    for (const o of birds) if (!o.el.closest('.screen').hidden) { if (!o.b) o.b = Bird(o.el); o.b.step(dt); }
    requestAnimationFrame(frame);
  }
  if (R) requestAnimationFrame(frame);
})();
