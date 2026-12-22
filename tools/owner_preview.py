"""Emit a single Code.gs for an unshared Apps Script test project."""
import json
import re
import sys
from google_entry import entry_ui, entry_core, batch_store
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API = ROOT / 'apps/google/api-project'


def read(name):
    return (API / name).read_text(encoding='utf-8')


def generate():
    blocks = {'JsApp': entry_ui(read('JsApp.html')), 'JsCore': entry_core(read('JsCore.html'))}
    html = re.sub(r"<\?!= include\('([A-Za-z]+)'\); \?>", lambda m: blocks[m[1]] if m[1] in blocks else read(m[1] + '.html'), read('Index.html'))
    if '<?' in html:
        raise ValueError('Unresolved template expression')
    html = html.replace('<title>Shipping Business System</title>', '<title>HOP | Private preview</title>')
    html = html.replace('<body>', '<body><div style="position:fixed;right:10px;bottom:4px;z-index:9999;pointer-events:none;background:#18234a;color:white;padding:4px 8px;font:12px sans-serif">HOP · TEST DATA</div>')
    source = read('Setup.gs')
    checks = source[source.index('function checkDatabase_'):source.index('/** Owner-only diagnostic')]
    setup = source.split('/** Switch between')[0].replace('function setup()', 'function createTestSheet_()')
    setup = setup.split("  console.log('AUTH_MODE=")[0] + '}\n'
    setup = setup.replace('SBS Company Database (private - do not share)', 'HOP - PRIVATE TEST DATA')
    setup = setup.replace('  assertOwner_();', '  ownerEmail_();')
    handlers = read('Main.gs')
    handle = handlers[handlers.index('function handle_'):handlers.index('function serveUi_')]
    errors = handlers[handlers.index('function parsePayload_'):handlers.index('function config_')]
    demo = (ROOT / 'apps/web-ui/js/demo-data.js').read_text(encoding='utf-8')
    entry = (ROOT / 'tools/owner_preview.gs').read_text(encoding='utf-8')
    return '\n\n'.join([entry, entry_core(read('Shared.gs')), batch_store(read('Store.gs')), setup, checks, handle, errors, demo,
                        'function previewHtml_() { return ' + json.dumps(html, ensure_ascii=True) + '; }\n'])


if __name__ == '__main__':
    sys.stdout.write(generate())
