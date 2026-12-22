"""Shared overlays for the Google team package and the owner-only preview.

Keep these separate from the Professional edition's Excel and import policies.
Fail the build if a shared source boundary has moved.
"""
from pathlib import Path

TEAM = Path(__file__).resolve().parents[1] / 'apps/google/team'


def cut(source, left, right, replacement=''):
    start = source.index(left)
    return source[:start] + replacement + source[source.index(right, start):]


def entry_core(source):
    return cut(source, '    function importTable(', '    function listUsers(',
               (TEAM / 'import.js').read_text(encoding='utf-8') + '\n')


def batch_store(source):
    index = source.index('    insertRow: function (r)')
    return source[:index] + (TEAM / 'batch.gs').read_text(encoding='utf-8') + source[index:]


def entry_ui(app):
    app = app.replace('Import transactions from Excel/CSV', 'Import transactions from CSV')
    app = app.replace("fee: r ? r.fee : 0", "fee: 0")
    marker = "if (!p.seeFee) { delete data.fee;"
    index = app.index(marker)
    # Disabled form controls are absent from the submitted values.
    app = app[:index] + """if (p.scope === 'OWN') data.sales_pic = S.me.sales_pic;
          if (!p.seeFee && !r && C.isDone(data)) return toast('Sales or the owner must enter the fee for DONE shipments.', 'error');
          """ + app[index:]
    return cut(app, '  function viewImport(', '  /* ================= DATA QUALITY',
               (TEAM / 'view-import.js').read_text(encoding='utf-8') + '\n')
