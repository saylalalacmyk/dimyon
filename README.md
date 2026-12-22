# Dimyon conference website

Plain HTML, CSS and JavaScript. No build step, no libraries.

## Files to open
- `dimyon-one-file.html`: the whole site in one file. Double-click to open it, no server or internet needed.
- `animations-guide.html`: every animation, live, with its values and code.

## Run it
The scripts are modules, so open it through a web server, not by double-click:

    npx serve .

It also works on GitHub Pages: Settings › Pages › deploy from the `main` branch.
    # or: python3 -m http.server

To put it online, upload the whole folder to any static host.

## Files
- `index.html`: all pages. Each element carries its Figma numbers: `--x --y --w --h` for the 1440 frame, `--mx --my --mw --mh` for the 390 frame.
- `css/base.css`: fonts, colours, placement. `1rem` = 100 Figma pixels.
- `css/pages.css`: each page, then the mobile rules.
- `css/motion.css`: CSS animations.
- `js/main.js`: moving between pages.
- `js/chrome.js`: back grid, ticker, changing icons.
- `js/points.js`: dots behind the page.
- `js/transition.js`: grain page transition.
- `js/studio.js`: drawing, timer, photo upload, fold.
- `js/creatures.js`: joining parts, names, saving.
- `js/result.js`: result page and gallery.

`animations-guide.html` shows every animation live, with its values and code. It opens with a double-click.

## Good to know
- Creatures are saved in the visitor's own browser (IndexedDB). To share them between devices, replace the methods of `Store` in `js/creatures.js` with calls to a server.
- Mobile layout is used when the screen is taller than it is wide.
- All motion stops when the system asks for reduced motion.
- The fonts are licensed. Check the licence before publishing.
