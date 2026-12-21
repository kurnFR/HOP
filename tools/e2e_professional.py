"""Browser E2E against a running Professional server (dev login enabled). Usage: SBS_URL=http://localhost:8765 python tools/e2e_professional.py"""
import os, pathlib, sys
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parents[1]
URL = os.environ.get('SBS_URL', 'http://localhost:8765')
EXE = os.environ.get('CHROME', '/opt/pw-browsers/chromium-1228/chrome-linux64/chrome')
OUT = ROOT / 'shots'; OUT.mkdir(exist_ok=True)
FX = ROOT / 'shared' / 'fixtures'
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
    pg = b.new_page(viewport={'width': 1440, 'height': 1000})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' and 'accounts.google.com' not in m.text and '401' not in m.text else None)
    pg.goto(URL)
    pg.wait_for_selector('#devForm'); pg.screenshot(path=str(OUT / 'pro-login.png'))
    pg.fill('#devForm input[name=email]', 'admin@company.com'); pg.click('#devForm button')
    pg.wait_for_selector('.sidebar')
    # import demo transactions through the UI
    pg.evaluate("location.hash='#/import'"); pg.wait_for_selector('#impFile', state='attached')
    # Paste and validate the trial CSV. Changing either setting must invalidate the preview.
    pg.click('#impPaste')
    pg.fill('#csvText', (FX / 'trial_transactions.csv').read_text(encoding='utf-8-sig'))
    pg.click('#useCsv')
    pg.fill('#impYear', '2026')
    pg.click('#impPreview')
    pg.wait_for_selector('#impCommit')
    assert '2 rows' in pg.inner_text('#impCommit')
    pg.select_option('#impMode', 'update')
    assert pg.locator('#impCommit').count() == 0
    pg.select_option('#impMode', 'skip')
    pg.click('#impPreview')
    pg.wait_for_selector('#impCommit')
    pg.fill('#impYear', '2025')
    assert pg.locator('#impCommit').count() == 0
    pg.fill('#impYear', '2026')
    with pg.expect_file_chooser() as choice:
        pg.click('#impFile')
    choice.value.set_files(str(FX / 'demo_transactions_2026.csv'))
    pg.click('#impPreview'); pg.wait_for_selector('#impCommit'); pg.screenshot(path=str(OUT / 'pro-import-preview.png'))
    pg.click('#impCommit'); pg.locator('.toast.ok', has_text='Imported').first.wait_for(timeout=20000)
    # import targets through the Targets page
    pg.wait_for_timeout(800)
    pg.evaluate("location.hash='#/targets'"); pg.wait_for_selector('#tgFile', state='attached')
    pg.once('dialog', lambda d: d.accept())
    pg.set_input_files('#tgFile', str(FX / 'demo_targets_2026.csv'))
    pg.locator('.toast.ok', has_text='Targets saved').first.wait_for(timeout=20000)
    pg.wait_for_timeout(1500); pg.screenshot(path=str(OUT / 'pro-targets.png'))
    for page in ['executive', 'time', 'sales', 'customer', 'financial']:
        pg.evaluate(f"location.hash='#/{page}'"); pg.wait_for_timeout(1800)
        pg.screenshot(path=str(OUT / f'pro-{page}.png'), full_page=False)
    # server time-comparison API matches what the UI shows (same engine rules)
    api = pg.request.get(URL + '/api/v1/dashboard/time?preset=YTD&year=2026&month=11&mode=yoy').json()
    assert api['label'] == 'JAN–NOV 2026' and api['compareLabel'] == 'JAN–NOV 2025' and api['change']['business'] is not None, api
    print('server YTD YoY growth: business', api['change']['business'], '% fee', api['change']['fee'], '%')
    # create a transaction through the modal
    pg.evaluate("location.hash='#/transactions'"); pg.wait_for_selector('#txAdd'); pg.click('#txAdd'); pg.wait_for_selector('#txForm')
    f = '#txForm '
    pg.fill(f + '[name=transaction_number]', 'E2E-1'); pg.fill(f + '[name=sales_pic]', 'ANDI'); pg.fill(f + '[name=vessel_name]', 'TB E2E - BG TEST')
    pg.fill(f + '[name=freight_rate]', '50000'); pg.fill(f + '[name=deadweight_df]', '8000')
    pg.fill(f + '[name=stay_pol]', '4'); pg.fill(f + '[name=stay_pod]', '4')
    pg.select_option(f + '[name=project_status]', 'DONE'); pg.fill(f + '[name=fee]', '9000000')
    assert pg.input_value(f + '[name=total_business]') == '400000000', 'auto total business'
    assert pg.input_value(f + '[name=performance_shipment]') == 'VERY GOOD', 'auto performance'
    pg.click('#txSave'); pg.locator('.toast.ok', has_text='E2E-1').first.wait_for(timeout=10000)
    pg.fill('#txSearch', 'E2E'); pg.wait_for_timeout(700)
    assert pg.locator('#txTbl tbody tr').count() == 1
    pg.screenshot(path=str(OUT / 'pro-transactions.png'))
    b.close()
print('\n'.join(errors) or 'E2E OK - no JS errors')
sys.exit(1 if errors else 0)
