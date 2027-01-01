  function viewImport(v) {
    var st = S.imp, owner = S.me.role === 'ADMIN';
    var modes=[{v:'skip',l:'Skip (keep existing)'}];
    if(owner)modes.push({v:'update',l:'Update existing'});
    var tips = owner ? 'Skip matches by transaction number and year. Update existing changes only the columns in your file; a blank cell clears that value.' :
      policy().scope==='OWN' ? 'New records only. Use your assigned Sales PIC: '+h(S.me.sales_pic)+'. Existing numbers in the same year are skipped.' :
      'New records only. Leave FEE and PAYMENT FEE blank. Sales or the owner completes DONE shipments.';
    v.innerHTML = '<div class="grid"><section class="card span-5"><div class="card-h"><div><h3>1 · Choose file</h3><p>' + tips + '</p></div></div>' +
      '<label class="drop" id="drop">' + ic('import') + '<p><b>Drop CSV' + (S.mode === 'rest' ? ' or Excel (.xlsx)' : '') + ' here</b> or click to browse</p><p class="muted" id="fileName">' + (st && st.file ? h(st.file.name) : 'No file selected') + '</p>' +
      '<input type="file" id="impFile" aria-label="Choose import file" accept=".csv' + (S.mode === 'rest' ? ',.xlsx' : '') + '"></label>' +
      '<div class="form-grid" style="margin-top:12px"><label class="f">Default year (if file has no YEAR column)<input class="inp" type="number" id="impYear" value="' + (st ? st.year : S.filters.year) + '"></label>' +
      '<label class="f">Existing transaction numbers<select class="inp" id="impMode">' + opts(modes, st ? st.mode : owner ? 'update' : 'skip') + '</select></label></div>' +
      '<div class="toolbar" style="margin-top:12px"><button class="btn primary" id="impPreview"' + (st && st.file ? '' : ' disabled') + '>Preview & validate</button><button class="btn" id="impTpl">' + ic('download') + 'Blank CSV</button><button class="btn" id="impExamples">CSV with examples</button><button class="btn" id="impCurrent">' + ic('download') + 'Download current data</button><button class="btn" id="impPaste">Paste CSV</button></div>' +
      '<p class="note">To change records, use Download current data, edit the rows, then upload. New transaction numbers are added. Only changed rows are updated, and a blank cell clears that value. Do not let Excel drop leading zeros from transaction numbers (001).</p>' +
      (S.mode !== 'rest' ? '<p class="note">Replace all fictional rows before a real upload. Excel: open the workbook, <b>File › Save As › CSV (UTF-8)</b> for the data sheet, then import the CSV. Year is taken from the YEAR column or the default above.</p>' : '') +
      '</section><section class="card span-7"><div class="card-h"><div><h3>2 · Review</h3><p>Nothing is saved until you commit</p></div></div><div id="impResult">' +
      (st && st.result ? '' : '<div class="empty">Preview results appear here</div>') + '</div></section></div>';
    var inp = $('#impFile'), drop = $('#drop');
    function setFile(f) { if (S.imp && S.imp.busy) return; S.imp = { file: f, year: Number($('#impYear').value), mode: $('#impMode').value }; viewImport(v); }
    inp.addEventListener('change', function () { if (this.files[0]) setFile(this.files[0]); });
    $('#impPaste').addEventListener('click', function () {
      modal('Paste CSV', '<label class="f">CSV text with column headers<textarea id="csvText" class="inp" rows="10" spellcheck="false"></textarea></label><p class="note">Use comma-separated text with a header row. Review the preview before committing.</p>',
        '<button class="btn" data-close>Cancel</button><button class="btn primary" id="useCsv">Use CSV</button>',
        function (m) {
          $('#useCsv', m).addEventListener('click', function () {
            var text = $('#csvText', m).value;
            var table = C.parseCSV(text);
            if (table.length < 2 || C.mapHeaders(table[0]).indexOf('transaction_number') < 0)
              return toast('Include a transaction number column and at least one data row.', 'error');
            closeModal();
            setFile(new File([text], 'pasted-transactions.csv', { type: 'text/csv' }));
          });
        });
      $('#csvText').focus();
    });
    ['dragover', 'dragenter'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function () { drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); });
    // This download is a teaching aid. The installer never writes these rows.
    var headers = ["NUMBER OF TRANSACTION", "NUMBER OF SHIPMENT", "YEAR", "PERIODE", "PIC SALES", "NAMA KAPAL", "SIZE", "DF", "OWNERSHIP COMPANY", "OWNERSHIP NAME", "RUTE", "POL", "POD", "FREIGHT DESCRIPTION", "FREIGHT RATE", "CUSTOMER COMPANY", "CUSTOMER NAME", "FEE", "PAYMENT FEE", "STATUS PROJECT", "TOTAL BUSINESS", "PRORATE", "DEMURRAGE", "STAY POL", "STAY POD", "TOTAL STAY", "PERFORMANCE SHIPMENT", "ISSUE", "KETERANGAN"];
    $('#impTpl').addEventListener('click',function(){
      download('transactions-template.csv',headers.join(',')+'\r\n');
    });
    $('#impExamples').addEventListener('click',function(){
      var keys=C.mapHeaders(headers), cols=headers.map(function(label,i){return {key:keys[i],label:label};});
      var finance=policy().seeFee, pic=policy().scope==='OWN' ? S.me.sales_pic : 'DEMO SALES';
      var rows=[
        {transaction_number:'EXAMPLE-001',number_of_shipment:1,month:1,vessel_name:'MV Example One',deadweight_df:2000,freight_rate:50000,pol:'Surabaya',pod:'Makassar',project_status:finance?'DONE':'ON GOING',fee:finance?2000000:null,payment_fee_status:finance?'YES':'',stay_pol:1,stay_pod:2},
        {transaction_number:'EXAMPLE-002',number_of_shipment:0.5,month:2,vessel_name:'MV Example Two',deadweight_df:1500,freight_rate:60000,pol:'Jakarta',pod:'Medan',project_status:'ON GOING',stay_pol:1},
        {transaction_number:'EXAMPLE-003',number_of_shipment:1,month:3,vessel_name:'MV Example Three',deadweight_df:1000,freight_rate:75000,pol:'Semarang',pod:'Balikpapan',project_status:'PENDING'}
      ];
      rows.forEach(function(r,i){
        r.year=Number($('#impYear').value)||NOW.getFullYear(); r.sales_pic=pic;
        r.route=r.pol+' - '+r.pod; r.freight_description='General cargo';
        r.ownership_company='DEMO OWNER';r.customer_company='DEMO CUSTOMER '+(i+1);
        r.notes='Fictional example, replace before use';
      });
      download('transactions-examples.csv',C.toCSV(rows,cols)+'\r\n');
    });
    $('#impCurrent').addEventListener('click', function () {
      if (!S.rows.length) return toast('There are no records yet. Start with the template.', 'error');
      var cols = SBSCore.TX_FIELDS.filter(function (k) { return policy().seeFee || (k !== 'fee' && k !== 'payment_fee_status'); })
        .map(function (k) { return { key: k, label: k.toUpperCase().replace(/_/g, ' ') }; });
      download('transactions-current.csv', C.toCSV(S.rows, cols));
    });
    $('#impPreview').addEventListener('click', function () { run(false); });
    function invalidatePreview() {
      if (!S.imp || S.imp.busy) return;
      S.imp.year = Number($('#impYear').value);
      S.imp.mode = $('#impMode').value;
      S.imp.result = null;
      $('#impResult').textContent = 'Settings changed. Preview again before importing.';
    }
    $('#impYear').addEventListener('input', invalidatePreview);
    $('#impMode').addEventListener('change', invalidatePreview);
    function setBusy(busy) {
      ['#impYear', '#impMode', '#impFile', '#impPaste', '#impPreview', '#impCommit'].forEach(function (id) {
        var input = $(id);
        if (input) input.disabled = busy;
      });
    }
    if (st && st.busy) setBusy(true);
    function run(commit) {
      var s = S.imp;
      if (!s || s.busy) return;
      var year = Number($('#impYear').value), mode = $('#impMode').value;
      if (commit && (!s.result || s.year !== year || s.mode !== mode)) return invalidatePreview();
      if (commit && s.result.preview.some(function(r){return /^EXAMPLE-/i.test(r.transaction_number);}) &&
          !confirm('This file contains example records. Only import them into a test database. Continue?')) return;
      if (!commit) {
        s.result = null;
        s.year = year;
        s.mode = mode;
        $('#impResult').textContent = 'Validating…';
      }
      s.busy = true;
      setBusy(true);
      A.importFile(s.file, s.year, s.mode, commit).then(function (res) {
        s.busy = false;
        if (commit) {
          toast('Imported: ' + res.committed.insert + ' new, ' + res.committed.update + ' updated', 'ok'); S.imp = null; load(true); return;
        }
        s.result = res;
        if (S.page === 'import' && S.imp === s) viewImport(v);
      }).catch(function (e) {
        s.busy = false; s.result = null;
        if (S.page === 'import' && S.imp === s) viewImport(v);
        toast(errMsg(e), 'error');
      });
    }
    function renderResult() {
      var res = S.imp.result, sm = res.summary, box = $('#impResult');
      box.innerHTML = '<div class="stat-row"><div class="stat"><b class="ok-text">' + sm.insert + '</b><span>new</span></div><div class="stat"><b>' + sm.update + '</b><span>update</span></div>' +
        '<div class="stat"><b class="faint">' + sm.skip + '</b><span>unchanged / skipped</span></div><div class="stat"><b class="err-text">' + sm.reject + '</b><span>rejected</span></div><div class="stat"><b class="faint">' + sm.skippedNonData + '</b><span>summary/blank rows</span></div></div>' +
        '<div class="table-wrap" style="margin-top:12px;max-height:420px"><table class="tbl"><thead><tr><th>Row</th><th>Action</th><th>No</th><th>Period</th><th>Sales</th><th>Status</th>' + (policy().seeFee ? '<th class="num">Fee</th>' : '') + '<th class="num">Total business</th><th>Messages</th></tr></thead><tbody>' +
        res.preview.map(function (r) {
          var changed = r._changes && r._changes.length ? ['<span>changes: ' + h(r._changes.join(', ').replace(/_/g, ' ')) + '</span>'] : [];
          var msgs = changed.concat((r._errors || []).map(function (e) { return '<span class="err-text">' + h(e.field + ': ' + e.message) + '</span>'; }))
            .concat((r._warnings || []).map(function (e) { return '<span class="warn-text">' + h(e.message) + '</span>'; }))
            .concat((r._flags || []).map(function (f) { return '<span class="faint">' + h(f.replace(/_/g, ' ').toLowerCase()) + '</span>'; }));
          return '<tr class="' + (r._action === 'reject' ? 'err-row' : '') + '"><td>' + r.source_row + '</td><td><span class="badge ' + ({ insert: 'done', update: 'ongoing', skip: '', reject: 'cancel' }[r._action]) + '">' + r._action + '</span></td><td>' + h(r.transaction_number) + '</td><td>' + (r.month ? monthName(r.month) : '?') + ' ' + h(r.year) + '</td><td>' + h(r.sales_pic) + '</td><td>' + h(r.project_status) + '</td>' + (policy().seeFee ? '<td class="num">' + money(r.fee) + '</td>' : '') + '<td class="num">' + money(r.total_business) + '</td><td class="wrap">' + msgs.join('<br>') + '</td></tr>';
        }).join('') + '</tbody></table></div><div class="toolbar" style="margin-top:12px"><button class="btn primary" id="impCommit"' + (sm.insert + sm.update ? '' : ' disabled') + '>Commit import (' + (sm.insert + sm.update) + ' rows)</button><span class="muted">Rejected rows are not imported.</span></div>';
      $('#impCommit').addEventListener('click', function () { run(true); });
    }
    if (st && st.result) renderResult();
  }
