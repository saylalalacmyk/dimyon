# דמיון · site

Open `index.html` in Chrome or Safari. No internet or server needed.

## How it's built
- **Every screen is your Figma frame, 1:1.** The "Desktop" and "MOBILE" sections were read straight from Figma: same positions, sizes, fonts and texts.
  - The browser picks the phone layout when the window is narrow (under 760px) or upright.
- `index.html` — the screens, generated from Figma. Don't edit by hand. If the design changes in Figma, ask Claude to regenerate it.
- `assets/fig/` — images and vectors exported from those frames.
- `fonts/` — Haim (Condensed) and FrankRuhl (Text, Light, Italic), copied from your Mac.
- `js/layout.js` — generated; where the live parts sit (the paper, the sliders, the result stack, the gallery grid).
- `js/app.js` — what happens:
  - The nav.
  - Choosing a part.
  - The pop-up (the timer starts on מתחילים).
  - Drawing, with a 60-second timer that pauses while you pick a photo.
  - Folding, then the secret word.
  - The result on its paper stack.
  - Scrolling, which zooms out into everyone's creatures.
  - Save and share.
  - Settings are at the top of the file: `seconds`, `idleBackSec`, `starterCreatures`.
- `js/stack-preset.js` — your Motion Studio paper-stack preset.
- `parts/parts.js` — the starter drawings the creatures are made from.
- Creatures are saved in the browser on this computer (IndexedDB).

Esc = back to the home page. After 2 minutes with no touch it goes back home by itself.
