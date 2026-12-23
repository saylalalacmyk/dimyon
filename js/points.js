// Point texture from the desktop Home frame: behind everything, cut away around text. Other pages have none.
import {isMobile} from './chrome.js';
const root = document.documentElement, canvas = document.querySelector('.points'), g = canvas.getContext('2d');
const PAD = 16;                // clear space around text, in Figma pixels
let trail = null;

export function cutPoints() {
  const on = !isMobile() && root.dataset.view === 'home';
  canvas.hidden = !on;
  if (!on) return;
  if (!trail) { trail = new Image(); trail.onload = cutPoints; trail.src = 'assets/points-trail.webp'; }     // phones never download it
  if (!trail.naturalWidth) return;
  const u = parseFloat(getComputedStyle(root).fontSize) / 100, dpr = Math.min(2, devicePixelRatio || 1), p = PAD * u;
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.drawImage(trail, -162 * u, 182 * u, 571.5 * u, 374 * u);
  // The conference title keeps the points around it, as in Figma
  document.querySelectorAll('.home :is(.haim,.frank,.icon,img.boil)').forEach(el => {
    if (el.closest('.title') || !el.getClientRects().length) return;
    let b = el.getBoundingClientRect();
    if (!el.matches('.icon,img')) { const r = document.createRange(); r.selectNodeContents(el); b = r.getBoundingClientRect(); }  // whole paragraph, so nothing shows between lines
    if (b.width > 1) g.clearRect(b.left - p, b.top - p, b.width + 2 * p, b.height + 2 * p);
  });
}
addEventListener('resize', cutPoints);
document.fonts.ready.then(cutPoints);
