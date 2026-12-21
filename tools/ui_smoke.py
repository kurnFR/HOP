"""Headless UI smoke test: loads every page in demo mode, fails on JS errors, saves screenshots."""
import sys, os, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = os.environ.get('SBS_URL') or (ROOT / 'apps/web-ui/index.html').as_uri()
OUT = pathlib.Path(os.environ.get('SBS_SHOTS', ROOT / 'shots')); OUT.mkdir(exist_ok=True)
EXE = os.environ.get('CHROME', '/opt/pw-browsers/chromium-1228/chrome-linux64/chrome')
PAGES = ['executive', 'time', 'sales', 'ownership', 'customer', 'operations', 'financial', 'transactions', 'targets', 'import', 'quality', 'admin']
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
    for name, vp in [('desktop', {'width': 1440, 'height': 1000}), ('mobile', {'width': 390, 'height': 844})]:
        ctx = b.new_context(viewport=vp, device_scale_factor=1)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(f'{name}: {e}'))
        pg.on('console', lambda m: errors.append(f'{name} console: {m.text}') if m.type == 'error' else None)
        pg.goto(URL + '#/executive'); pg.wait_for_selector('.kpis', timeout=15000)
        for page in PAGES if name == 'desktop' else ['executive', 'time', 'sales', 'transactions']:
            pg.evaluate(f"location.hash='#/{page}'"); pg.wait_for_timeout(1900)
            pg.screenshot(path=str(OUT / f'{name}-{page}.png'), full_page=(name == 'desktop'))
        if name == 'desktop':
            pg.evaluate("location.hash='#/transactions'"); pg.wait_for_timeout(600)
            pg.click('#txTbl tbody tr'); pg.wait_for_selector('.modal'); pg.wait_for_timeout(500)
            pg.screenshot(path=str(OUT / 'desktop-modal.png'))
            pg.keyboard.press('Escape')
            # comparison modes and presets
            pg.evaluate("location.hash='#/executive'"); pg.wait_for_timeout(600)
            pg.select_option('#filters select[name=compare]', 'prev'); pg.wait_for_timeout(400)
            pg.select_option('#filters select[name=preset]', 'R12M'); pg.wait_for_timeout(1500)
            assert pg.locator('.kpi .delta').count() >= 6, 'growth chips on KPIs'
            pg.screenshot(path=str(OUT / 'desktop-r12m-prev.png'))
            # auto-play: 3 s per step, dashboards rotate on their own
            pg.click('#playBtn'); pg.wait_for_selector('.play-panel')
            pg.fill('#ppSec', '3'); pg.press('#ppSec', 'Tab')
            pg.click('#ppStart'); start = pg.evaluate('location.hash')
            pg.wait_for_timeout(3600); first = pg.evaluate('location.hash')
            pg.wait_for_timeout(3200); second = pg.evaluate('location.hash')
            assert start != first != second, ('autoplay did not rotate', start, first, second)
            pg.click('[data-x]')
            h0 = pg.evaluate('location.hash')
            for _ in range(40):
                pg.wait_for_timeout(100)
                if pg.evaluate('location.hash') != h0: break
            pg.wait_for_timeout(1800)
            pg.screenshot(path=str(OUT / 'desktop-autoplay.png'))
            pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
            assert pg.evaluate("document.body.classList.contains('playing')") is False, 'Esc pauses autoplay'
            print('autoplay rotated:', start, '->', first, '->', second)
        ctx.close()
    b.close()
print('\n'.join(errors) or 'NO JS ERRORS')
sys.exit(1 if errors else 0)
