    function importTable(user, table, defaultYear, mode, commit) {
      requireUser(user);
      if (!R.policy(user.role).importData) fail('FORBIDDEN', 'You cannot import data');
      if (mode !== 'skip' && mode !== 'update') fail('VALIDATION', 'Select Skip or Update existing.');
      if (user.role !== 'ADMIN' && mode !== 'skip') fail('FORBIDDEN', 'Only the owner can replace existing records by CSV.');
      if (!Array.isArray(table) || !table.every(Array.isArray) || table.length < 2) fail('VALIDATION', 'The file has no data rows');
      if (table.length > 5001) fail('VALIDATION', 'Import limited to 5000 rows per file');
      var mapped = C.mapImportRows(table, defaultYear);
      var cols = mapped.mapping.filter(Boolean);
      if (cols.some(function(k,i){return cols.indexOf(k)!==i;})) fail('VALIDATION','Duplicate columns. Check the CSV header.');
      ['transaction_number','number_of_shipment','month','sales_pic','project_status'].forEach(function(k){
        if(cols.indexOf(k)<0) fail('VALIDATION','Missing '+k+' column. Use the comma-separated CSV template.');
      });
      if (mapped.mapping.indexOf('transaction_number') < 0) fail('VALIDATION', 'Missing transaction number column. Check the header row.');
      var unmapped = mapped.mapping.filter(function (m) { return !m; }).length;
      // Re-read the matching rows inside the write lock, including their versions.
      return commit ? store.withLock(applyImport) : applyImport();

      function applyImport() {
        var existing = store.getRows().filter(function (r) { return !r.deleted; });
        var seen = Object.create(null), plan = [], byKey = Object.create(null);
        existing.forEach(function(x){byKey[C.normalizeKey(x.transaction_number)+'|'+x.year]=x;});
        mapped.rows.forEach(function (r) {
          var key = C.normalizeKey(r.transaction_number) + '|' + r.year;
          // An update is judged on the merged record below, not on the file's partial row.
          var isUpdate = mode === 'update' && existing.some(function (x) { return C.normalizeKey(x.transaction_number) + '|' + x.year === key; });
          var errors = isUpdate ? [] : (r._errors || []).filter(function (e) { return e.severity === 'error'; });
          var warnings = (r._errors || []).filter(function (e) { return e.severity !== 'error'; });
          var action;
          if (seen[key]) { action = 'reject'; errors.push({ field: 'transaction_number', message: 'Duplicate within file' }); }
          seen[key] = true;
          var match = byKey[key];
          if (user.role === 'SALES' && C.normalizeKey(r.sales_pic) !== C.normalizeKey(user.sales_pic))
            errors.push({field:'sales_pic',message:'Use your assigned Sales PIC.'});
          if (user.role === 'OPERATIONS') {
            if (r.fee != null || r.payment_fee_status) errors.push({field:'fee',message:'Leave both fee columns empty for Operations.'});
            if (C.isDone(r)) errors.push({field:'project_status',message:'Ask Sales or the owner to record DONE with its fee.'});
            r.fee=null; r.payment_fee_status=null;
          }
          if (table[r.source_row-1].length>table[0].length) errors.push({field:'columns',message:'Extra values. Check commas and column positions.'});
          if (!action) action = errors.length ? 'reject' : match ? (mode === 'update' ? 'update' : 'skip') : 'insert';
          var record = stripInternal(r), changes = [];
          if (action === 'insert' || action === 'update') {
            // Validate what will be stored: merged with the existing row and limited by the user's role.
            if (action === 'update') record = C.mergeRecord(match, r, mapped.mapping);
            record = C.derive(R.authorizeWrite(user, action === 'update' ? match : null, record));
            if (action === 'update') {
              changes = TX_FIELDS.filter(function (f) {
                var a = match[f], b = record[f];
                return String(a === null || a === undefined ? '' : a) !== String(b === null || b === undefined ? '' : b);
              });
              // An identical row is left alone, so its version and audit trail stay as they are.
              if (!changes.length && !(r._malformed || []).length) action = 'skip';
            }
            var found = C.validateImport(record, r._malformed);
            warnings = found.filter(function (e) { return e.severity !== 'error'; });
            errors = action === 'skip' ? [] : found.filter(function (e) { return e.severity === 'error'; });
            if (errors.length) action = 'reject';
          }
          plan.push({ row: r, record: record, changes: changes, match: match, action: action, errors: errors, warnings: warnings });
        });
        var summary = { insert: 0, update: 0, skip: 0, reject: 0, skippedNonData: mapped.rejected.length, unmappedColumns: unmapped };
        plan.forEach(function (p) { summary[p.action]++; });
        var preview = plan.map(function (p) {
          var o = stripInternal(R.scopeRows(user, [p.record])[0] || p.record); o.source_row = p.row.source_row; o._changes = p.changes; o._action = p.action; o._errors = p.errors; o._warnings = p.warnings; o._flags = p.row._flags; return o;
        });
        if (!commit) return { summary: summary, preview: preview, nonData: mapped.rejected };
        var now = store.now(), pending = [], done = { insert: 0, update: 0 };
        plan.forEach(function (p) {
          if (p.action !== 'insert' && p.action !== 'update') return;
          var rec = stripInternal(p.record);
          delete rec.source_no; delete rec.source_row;
          rec.updated_at = now; rec.updated_by = user.email;
          if (p.action === 'update') {
            rec.id = p.match.id; rec.version = Number(p.match.version) + 1; rec.created_at = p.match.created_at; rec.created_by = p.match.created_by;
            store.updateRow(rec); done.update++;
          } else {
            rec.id = store.uuid(); rec.version = 1; rec.created_at = now; rec.created_by = user.email;
            pending.push(rec); done.insert++;
          }
        });
        if (pending.length) { if (store.insertRows) store.insertRows(pending); else pending.forEach(function(r){store.insertRow(r);}); }
        audit(user, 'IMPORT', 'transaction', '', 'Imported: ' + done.insert + ' inserted, ' + done.update + ' updated, ' + summary.reject + ' rejected, ' + summary.skip + ' skipped');
        return { summary: summary, committed: done };
      }
    }
