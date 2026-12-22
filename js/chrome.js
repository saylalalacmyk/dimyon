// The fixed layers: back grid, ticker, and the changing icons.
const root = document.documentElement;
const portrait = matchMedia('(max-aspect-ratio: 1/1)');
export const isMobile = () => portrait.matches;
const unit = () => parseFloat(getComputedStyle(root).fontSize) / 100; // one Figma pixel, in CSS pixels

/* ---------- Back grid ---------- */
export function drawGrid() {
  const u = unit(), W = innerWidth / u, H = innerHeight / u;
  const about = root.dataset.view === 'about';
  let lefts, gap, pitch, frame, top, bottom;
  if (isMobile()) {
    lefts = [0, 97.13, 192.55, 287.98, 383.41];
    gap = 6.587; pitch = 95.43; frame = 390; top = 0; bottom = H;
  } else {
    lefts = Array.from({length: 12}, (_, i) => 54 + i * 120.2836);
    gap = 8.28; pitch = 120.2836; frame = 1440;
    top = about ? 0 : 57; bottom = H;
  }
  const shift = (W - frame) / 2;
  for (let x = lefts[0] - pitch; x > -shift - gap; x -= pitch) lefts.push(x);
  for (let x = Math.max(...lefts) + pitch; x < frame + shift; x += pitch) lefts.push(x);
  const flip = isMobile();      // the mobile lines are mirrored in Figma
  const d = lefts.map(x => {
    let a = (x + shift).toFixed(2), b = (x + shift + gap).toFixed(2);
    if (flip) [a, b] = [b, a];
    return `M${a} ${bottom}V${top + 3.2}M${b} ${bottom - 3.2}V${top}`;
  }).join('');
  document.querySelectorAll('.grid').forEach(svg => {
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<path d="${d}"/>`;
  });
}

/* ---------- Ticker ---------- */
// Two sentences, an icon after each, one text size. Repeated so the loop has no seam.
const TICKER = `<div class="ticker-unit">
  <span>כנס של בית הספר לתקשורת חזותית · 28/12/26 · 10:00–16:00 · אודיטוריום ראסל ברי · בצלאל אקדמיה לאמנות ועיצוב ירושלים</span>
  <img alt="" src="assets/logo.svg">
  <span>אוצרות הכנס: יעל בורשטיין ונעמי גיגר</span>
  <img alt="" src="assets/icon-face.png">
</div>`;
export function buildTicker() {
  document.querySelector('.ticker-track').innerHTML = TICKER.repeat(3);
}

/* ---------- Icons ---------- */
// width / height of each drawing. Every icon gets the same visual weight inside the same square.
const ICONS = {face: 1.01, ghost: 1, arch: 1.274, hands: 1.548, mitten: .721, mask: .792, hand: .871, rock: 1.727};
const CUT = 170;    // milliseconds per picture
const still = matchMedia('(prefers-reduced-motion: reduce)');

function picture(name) {
  const r = ICONS[name], k = Math.min(1, 1 / Math.sqrt(.74 * Math.max(r, 1 / r)));
  const img = new Image(); img.alt = ''; img.src = `assets/icon-${name}.png`; img.dataset.name = name;
  img.style.width = Math.sqrt(.74 * r) * k * 100 + '%';
  img.style.height = Math.sqrt(.74 / r) * k * 100 + '%';
  return img;
}
// Slots marked data-gif cut hard between pictures, all loaded in advance. The others never change.
export function startIcons() {
  const gifs = [];
  document.querySelectorAll('.icon').forEach(slot => {
    const own = slot.dataset.icon;
    slot.append(picture(own));
    if (!('gif' in slot.dataset) || still.matches) return;
    const row = slot.closest('[data-row]') ?? slot.parentElement;
    const taken = [...row.querySelectorAll('.icon:not([data-gif])')].map(s => s.dataset.icon);
    Object.keys(ICONS).filter(n => n !== own && !taken.includes(n)).forEach(n => { const i = picture(n); i.hidden = true; slot.append(i); });
    gifs.push(slot);
  });
  if (!gifs.length) return;
  setInterval(() => {
    if (document.hidden) return;
    const showing = new Set();
    for (const slot of gifs) {
      if (!slot.getClientRects().length) continue;
      const all = [...slot.children], now = all.find(i => !i.hidden);
      const next = all.filter(i => i !== now && !showing.has(i.dataset.name));
      const pick = next[Math.floor(Math.random() * next.length)];
      now.hidden = true; pick.hidden = false; showing.add(pick.dataset.name);
    }
  }, CUT);
}

/* ---------- Hover ---------- */
// Each black button gets a paper-coloured copy of itself on top, shown through a circle that grows from the pointer
export function inkHover() {
  if (!matchMedia('(hover: hover)').matches) return;
  const at = (el, e) => {
    const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    el.style.setProperty('--ix', x + 'px'); el.style.setProperty('--iy', y + 'px');
    el.style.setProperty('--ir', Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y)) + 2 + 'px');
  };
  document.querySelectorAll('.tab,.part-btn,.solid,.chip').forEach(el => {
    const ink = document.createElement('i'); ink.className = 'ink'; ink.setAttribute('aria-hidden', 'true');
    el.querySelectorAll(':scope>span,:scope>svg').forEach(n => ink.append(n.cloneNode(true)));
    el.append(ink);
    el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { at(el, e); el.classList.add('inked'); } });
    el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') { at(el, e); el.classList.remove('inked'); } });
  });
}
