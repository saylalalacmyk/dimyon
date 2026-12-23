"""Opens a copy of the site in a real browser, on a computer and a phone screen: every page, then one drawing
from the first line to the shared gallery. Fails on any script error or missing file."""
import json, pathlib, subprocess, sys, tempfile, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = 'http://127.0.0.1:8123'
SCREENS = {'computer': ((1440, 900), .7), 'phone': ((390, 844), .55)}
PAGES = ['home', 'choose', 'about', 'gallery']

def get(path):
    with urllib.request.urlopen(f'{SITE}/{path}', timeout=10) as r: return json.load(r)

def visit(browser, screen, size, end, problems):
    page = browser.new_page(viewport={'width': size[0], 'height': size[1]})
    where = 'start'
    note = lambda text: problems.append(f'{screen}, {where}: {text}')
    page.on('pageerror', lambda e: note(f'script error: {e}'))
    page.on('response', lambda r: r.status >= 400 and note(f'{r.status} {r.url}'))
    page.on('requestfailed', lambda r: r.failure != 'net::ERR_ABORTED' and note(f'did not load: {r.url}'))
    try:
        for where in PAGES:
            page.goto('about:blank'); page.goto(f'{SITE}/index.html#{where}')
            page.wait_for_timeout(1500)
            page.mouse.wheel(0, 3000); page.wait_for_timeout(500)
            view = {'gallery': 'result'}.get(where, where)
            if not page.locator(f'.view[data-page={view}]').is_visible(): note('the page did not appear')

        where, word = 'drawing', {'computer': 'מחשב', 'phone': 'טלפון'}[screen]
        page.goto('about:blank'); page.goto(f'{SITE}/index.html#draw-body')
        page.click('#start'); page.wait_for_timeout(500)
        b = page.locator('#canvas').bounding_box()
        page.mouse.move(b['x'] + b['width'] * .3, b['y'] + b['height'] * .3); page.mouse.down()
        page.mouse.move(b['x'] + b['width'] * end, b['y'] + b['height'] * .7, steps=8); page.mouse.up()
        page.click('#fold'); page.wait_for_selector('#name-it[open]')
        page.fill('#word', word); page.press('#word', 'Enter')
        page.wait_for_selector('.creature-name:visible')
        for _ in range(20):
            if any((c['body'] or {}).get('word') == word for c in get('api/creatures.php')['creatures']): break
            time.sleep(.5)
        else: note('the drawing did not reach the shared gallery')
    except Exception as e: note(str(e).split('\n')[0])
    page.close()

def main():
    problems = []
    with tempfile.TemporaryDirectory() as t:
        site = pathlib.Path(t, 'site'); site.mkdir()
        files = subprocess.check_output(['git', 'archive', 'HEAD'], cwd=ROOT)
        subprocess.run(['tar', 'xf', '-', '-C', site], input=files, check=True)
        log = open(pathlib.Path(t, 'log'), 'w+')
        server = subprocess.Popen(['php', '-S', SITE[7:]], cwd=site, stdout=log, stderr=log)
        try:
            for _ in range(20):
                try: status = get('api/status.php'); break
                except urllib.error.HTTPError as e: status = {'ok': False, 'problems': [e.read().decode()[:300]]}; break
                except OSError: time.sleep(.5)
            else: status = {'ok': False, 'problems': ['the PHP server did not start']}
            if not status['ok']: problems += [f'server: {p}' for p in status['problems']]
            else:
                with sync_playwright() as p:
                    browser = p.chromium.launch()
                    for screen, (size, end) in SCREENS.items(): visit(browser, screen, size, end, problems)
                    browser.close()
        finally: server.terminate(); server.wait()
        log.seek(0)
        problems += [f'PHP: {line.strip()}' for line in log if any(w in line for w in ('PHP Warning', 'PHP Fatal', 'PHP Notice', 'PHP Deprecated', 'PHP Parse', 'dimyon:'))]
    for p in dict.fromkeys(problems): print('✗', p)
    if not problems: print('✓ every page, and a drawing from start to gallery, on a computer and a phone')
    return bool(problems)

sys.exit(main())
