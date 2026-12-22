// Point textures from the home frame: behind everything, on every page, and cut away around text.
import {isMobile} from './chrome.js';
const root = document.documentElement, canvas = document.querySelector('.points'), g = canvas.getContext('2d');
const load = n => { const i = new Image(); i.src = `assets/points-${n}.png`; i.onload = () => cutPoints(); return i; };
const trail = load('trail'), cloud = load('cloud');
const PAD = 16;                // clear space around text, in Figma pixels
let u = 1, W = 0, H = 0, holes = [], drawn = null;

export function cutPoints() {
  u = parseFloat(getComputedStyle(root).fontSize) / 100; W = innerWidth; H = innerHeight;
  const dpr = Math.min(2, devicePixelRatio || 1);
  canvas.width = W * dpr; canvas.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  holes = [];
  const view = document.querySelector('.view:not([hidden])');
  // The conference title keeps the points around it, as in Figma
  view?.querySelectorAll('.haim,.frank,.icon,.item h2,img.boil').forEach(el => {
    if (el.closest('.title,.part-btn,.solid,.upload') || !el.getClientRects().length) return;
    const pinned = !!el.closest('.aside');
    let boxes = [el.getBoundingClientRect()];
    if (!el.matches('.icon,img')) { const r = document.createRange(); r.selectNodeContents(el); boxes = [r.getBoundingClientRect()]; }  // whole paragraph, so nothing shows between lines
    for (const b of boxes) if (b.width > 1) holes.push([b.left, b.top + (pinned ? 0 : scrollY), b.width, b.height, pinned]);
  });
  drawn = null; draw();
}
function draw() {
  if (drawn === scrollY) return;
  drawn = scrollY;
  g.clearRect(0, 0, W, H);
  const put = (img, x, y, w, h) => img.complete && img.naturalWidth && g.drawImage(img, x, y, w * u, h * u);
  if (isMobile()) {
    put(trail, 0, 150 * u, 244, 205);
    put(cloud, W - 238 * u, H - 491 * u, 238, 368);
  } else {
    put(trail, 0, 64 * u, 443, 373);
    put(cloud, W - 457 * u, H - 876 * u, 457, 707);
  }
  const p = PAD * u;
  for (const [x, y, w, h, pinned] of holes) {
    const top = pinned ? y : y - scrollY;
    if (top < H && top + h > 0) g.clearRect(x - p, top - p, w + 2 * p, h + 2 * p);
  }
}
addEventListener('scroll', draw, {passive: true});
addEventListener('resize', cutPoints);
document.fonts.ready.then(cutPoints);
