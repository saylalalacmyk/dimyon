// Page change: the page softens, its edges break into ink grain, and the next page sharpens out of it.
// The grain is generated here; no image is loaded.
const still = matchMedia('(prefers-reduced-motion: reduce)');
const OUT = 420, HOLD = 90, IN = 560;     // milliseconds
const SIZE = 192;                         // one grain tile, repeats without a seam

function grainTile() {
  const n = SIZE * SIZE, white = Float32Array.from({length: n}, Math.random), high = new Float32Array(n);
  // Keep only the finest detail, so specks spread evenly instead of clumping
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    let sum = 0, weight = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const w = Math.exp(-(i * i + j * j) / 2.4);
      sum += w * white[((y + j + SIZE) % SIZE) * SIZE + (x + i + SIZE) % SIZE]; weight += w;
    }
    high[y * SIZE + x] = white[y * SIZE + x] - sum / weight;
  }
  // Spread the values evenly from black to white
  const order = Array.from(high.keys()).sort((a, b) => high[a] - high[b]);
  const c = document.createElement('canvas'); c.width = c.height = SIZE;
  const g = c.getContext('2d'), d = g.createImageData(SIZE, SIZE);
  order.forEach((p, rank) => { const v = rank / n * 255; d.data.set([v, v, v, 255], p * 4); });
  g.putImageData(d, 0, 0);
  return c.toDataURL();
}

const root = document.documentElement;
const pin = () => root.style.setProperty('--scrolled', scrollY + 'px');
let layer = null;
function build() {
  layer = document.createElement('div');
  layer.className = 'melt'; layer.setAttribute('aria-hidden', 'true');
  layer.innerHTML = '<i class="melt-grain"></i><i class="melt-ink"></i><i class="melt-paper"></i>';
  layer.firstChild.style.backgroundImage = `url(${grainTile()})`;
  document.body.append(layer);
}
if (!still.matches) (window.requestIdleCallback ?? setTimeout)(() => layer ?? build());

const ease = t => t * t * (3 - 2 * t);
function sweep(from, to, ms) {
  return new Promise(done => {
    setTimeout(done, ms + 400);              // a paused tab must not hold the page back
    const t0 = performance.now(); let cel = -1;
    const step = now => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms)), k = from + (to - from) * ease(t);
      root.style.setProperty('--k', k.toFixed(3));
      const c = Math.floor(now / 80);          // the grain changes about 12 times a second
      if (c !== cel) { cel = c; layer.firstChild.style.backgroundPosition = `${Math.random() * SIZE | 0}px ${Math.random() * SIZE | 0}px`; }
      t < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
}

export async function melt(change) {
  if (still.matches || document.hidden) return change();
  if (!layer) build();
  root.style.setProperty('--k', 0); pin();
  addEventListener('scroll', pin);
  root.classList.add('melting');
  try {
    await sweep(0, 1, OUT);
    change(); pin();
    await sweep(1, 1, HOLD);
    await sweep(1, 0, IN);
  } finally {
    root.classList.remove('melting');
    removeEventListener('scroll', pin);
  }
}
