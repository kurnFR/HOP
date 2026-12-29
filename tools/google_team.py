"""Assemble the clean, two-project Apps Script distribution without user data."""
import argparse
import json
import re
from pathlib import Path
from shutil import copyfile
from zipfile import ZipFile, ZIP_DEFLATED

from google_entry import TEAM, batch_store, cut, entry_core, entry_ui

ROOT = Path(__file__).resolve().parents[1]
src = TEAM.parent / 'api-project'
DOCS = ROOT / 'docs/deploy/team'
FILES = ('START-HERE.txt', 'HOP-Google-Setup-Guide.pdf', '01-Owner/Code.gs',
         '01-Owner/appsscript.json', '02-Dashboard/Code.gs', '02-Dashboard/appsscript.json',
         'transactions-template.csv', 'transactions-examples.csv', 'STAFF-ACCESS.txt')


def read(name):
    return (src / name).read_text(encoding='utf-8')


def segment(s, left, right):
    start = s.index(left)
    return s[start:s.index(right, start)]


def policy(s):
    return s.replace('return POLICIES[role] || null;', 'return typeof role==="string" && Object.prototype.hasOwnProperty.call(POLICIES,role) ? POLICIES[role] : null;').replace("'time', 'operations', 'transactions', 'targets'], scope: 'OWN'", "'time', 'operations', 'transactions', 'targets', 'import'], scope: 'OWN'").replace("remove: false, importData: false, editTargets: false, targetTypes: ['SALES']", "remove: false, importData: true, editTargets: false, targetTypes: ['SALES']")


def build(dest_root):
    dest_root.mkdir(parents=True,exist_ok=True)
    setup=read('Setup.gs')
    init="""function initializeSheets_() {
  var ss = db_();
  var initial=ss.getSheets()[0];
"""+segment(setup,'  Object.keys(SHEETS_)','  var def =')+"""  if (initial && !Object.prototype.hasOwnProperty.call(SHEETS_,initial.getName()) && !initial.getLastRow()) ss.deleteSheet(initial);
"""+segment(setup,'  var me = Session','  console.log(\'Database ready')+'}\n'
    setup=init+segment(setup,'function retentionDays_','/** Create a private copy')+segment(setup,'function checkDatabase_','/** Owner-only diagnostic')
    main=read('Main.gs')
    server=segment(main,'function json_','function parsePayload_')+segment(main,'function publicError_','function config_')
    store=read('Store.gs').replace('Run setup()', 'Run startHop()')
    store=cut(store,'      var lock = LockService','    },\n    now:',"""      // teamRequest_ holds the project lock from identity lookup through flush.
      memo={}; try { return fn(); } finally { SpreadsheetApp.flush(); }
""")
    store=store.replace('index = {};','index = Object.create(null);')
    sign=(TEAM/'sign.gs').read_text()
    owner='\n\n'.join([(TEAM/'owner.gs').read_text(),sign,entry_core(policy(read('Shared.gs'))),batch_store(store),setup,server])
    a=dest_root/'01-Owner'
    b=dest_root/'02-Dashboard'
    a.mkdir(exist_ok=True)
    b.mkdir(exist_ok=True)
    (a/'Code.gs').write_text(owner)
    for dest,manifest,drop in [(a,src/'appsscript.json','https://www.googleapis.com/auth/script.external_request'),(b,src.parent/'ui-project/appsscript.json','openid')]:
        m = json.loads(manifest.read_text())
        m['oauthScopes'].remove(drop)
        (dest/'appsscript.json').write_text(json.dumps(m,indent=2)+'\n')
    # Omit REST login and the demo adapter from the Apps Script dashboard.

    api=read('JsApi.html')
    api=cut(api,'/**','  function googleCall',"""var SBSApi = (function () {
  'use strict';
  var mode = 'google';
""")
    api=cut(api,'  /* ---------------- rest','  function readFileText','  var call = googleCall;\n')
    api=cut(api,'  /** Import:', '  function importFile')
    api=cut(api,"    if (mode === 'rest')",r'    if (/\.xlsx')
    api=cut(api,'  function init()', '  return {\n    init: init,',"""  function init() { return Promise.resolve({mode:mode}); }
""")

    api=cut(api,'    loginGoogle:', '})();', '  };\n' ).replace("return call('listAudit'); },","return call('listAudit'); }")
    app=read('JsApp.html').replace("mode: 'demo'","mode: 'google'").replace("if (S.mode !== 'demo') setInterval", "setInterval")
    app=cut(app,'    var demoSwitch','    document.getElementById')
    app=cut(app,"' + (S.mode === 'google' ? 'Google Edition'",'</small>', 'Google Edition')
    app=cut(app,'      demoSwitch +',"</div></aside>", "      '")
    app=cut(app,"    var demo = $('#demoRole');",'  }\n  function isSidebarHidden')

    app=cut(app,"      if (e.status === 401", "      loader('<b>Access")
    app=cut(app,'  function showLogin','  function start()')

    app=app.replace("opts(Object.keys(SBSRbac.POLICIES), u.role)", "opts(['SALES','MANAGEMENT','OPERATIONS'], u.role)")
    app=app.replace("editUser(users.filter", "if (tr.getAttribute('data-u') === S.me.email) return toast('The owner account is fixed.','ok'); editUser(users.filter")
    app=app.replace('Only registered, active Google accounts can open the app','Share only the dashboard link. Select an account to change its role or status.')

    app=app.replace("A.bootstrap().then(function (d) { S.rows = d.rows; S.targets = d.targets; S.loadedAt = new Date(); renderPage(); }).catch(function () { /* keep current data */ });", """A.bootstrap().then(function (d) {
          if (d.me.role !== S.me.role || d.me.sales_pic !== S.me.sales_pic || d.me.email !== S.me.email) return location.reload();
          S.rows=d.rows; S.targets=d.targets; S.loadedAt=new Date();renderPage();
        }).catch(function(e){if (/^FORBIDDEN:/.test(e.message)) {document.getElementById('root').textContent='Access revoked. Close this tab.'; S.rows=[]; S.targets=[]; S.me=null;} });""")
    blocks={'JsApi':api,'JsApp':entry_ui(app),'JsCore':entry_core(read('JsCore.html')),'JsRbac':policy(read('JsRbac.html'))}
    html=re.sub(r"<\?!= include\('([A-Za-z]+)'\); \?>",lambda m:blocks.get(m[1],read(m[1]+'.html')),read('Index.html')).replace('<title>Shipping Business System</title>','<title>HOP | Google Edition</title>')
    assert '<?' not in html and 'SBSDemo' not in html and 'A.saveUser' in html
    (b/'Code.gs').write_text((TEAM/'ui.gs').read_text()+sign+'\nfunction dashboardHtml_(){return '+json.dumps(html,ensure_ascii=True)+';}\n')

    for name in FILES:
        if '/' not in name:
            copyfile((TEAM if name.endswith('.csv') else DOCS) / name, dest_root / name)
    with ZipFile(dest_root / 'HOP-Google-Edition-v0.3.1-Clean.zip', 'w',
                 compression=ZIP_DEFLATED, compresslevel=9) as package:
        for name in FILES:
            package.write(dest_root / name, name)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT / 'build/google-team')
    build(parser.parse_args().out)
