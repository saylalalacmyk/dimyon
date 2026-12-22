# Dimyon conference website

Plain HTML, CSS and JavaScript. No build step, no libraries.

## Open it
- `dimyon-one-file.html`: the whole site in one file. Double-click to open it, no server or internet needed.
- `index.html`: the same site as separate files, for editing. The scripts are modules, so it needs a web server, not a double-click:

      npx serve .
      # or: python3 -m http.server

  To put it online, upload the folder to any static host, or use GitHub Pages (Settings › Pages › deploy from `main`).
- `animations-guide.html`: every animation, live, with its values and code. Opens with a double-click.

`dimyon-one-file.html` is built from the other files. After editing them, rebuild it or stop using it.

## Files
- `index.html`: all pages. Each element carries its Figma numbers: `--x --y --w --h` for the 1440 frame, `--mx --my --mw --mh` for the 390 frame.
- `css/base.css`: fonts, colours, placement. `1rem` = 100 Figma pixels.
- `css/pages.css`: each page, then the mobile rules.
- `css/motion.css`: CSS animations.
- `js/main.js`: moving between pages.
- `js/chrome.js`: back grid, ticker, changing icons.
- `js/points.js`: dots behind the Home page.
- `js/transition.js`: grain page transition.
- `js/studio.js`: drawing, timer, photo upload, fold.
- `js/creatures.js`: joining parts, names, saving.
- `js/starter-parts.js`: heads, bodies and legs that are there from the start, so the first visitors' parts have something to join. Made by the site itself, see below.
- `js/result.js`: result page, gallery (zooms out from 3 to 6 cards a row on scroll, 1 to 3 on mobile), save, share, print.
- `assets/`: images from the Figma file. `fonts/`: Haim and FrankRuhl.

## Good to know
- Creatures are saved in the visitor's own browser (IndexedDB). To share them between devices, replace the methods of `Store` in `js/creatures.js` with calls to a server.
- Mobile layout is used when the screen is taller than it is wide.
- All motion stops when the system asks for reduced motion.
- The fonts are licensed. Check the licence before publishing.
- Starter parts: draw some heads, bodies and legs on the site, then open it with `#export-parts` at the end of the address (for example `index.html#export-parts`). The browser downloads a new `starter-parts.js` with every part drawn in that browser plus the ones already in the file. Put it in `js/` in place of the old one.
- Printing: the print button prints the sheet and the name on one A4 page. On a computer at the event, start Chrome with `--kiosk --kiosk-printing` and it prints straight to the default printer, with no dialog.
