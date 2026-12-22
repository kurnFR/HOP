    insertRows: function (rows) {
      if(!rows.length)return;
      var sh=sheet('Transactions'), start=sh.getLastRow()+1, end=start+rows.length-1;
      var cap=sh.getMaxRows(), cols=SHEETS_.Transactions;
      if(end>cap){
        sh.insertRowsAfter(cap,end-cap);
        cols.forEach(function(c,i){
          if(NUMERIC_COLS_.indexOf(c)<0 && BOOL_COLS_.indexOf(c)<0) sh.getRange(cap+1,i+1,end-cap,1).setNumberFormat('@');
        });
      }
      sh.getRange(start,1,rows.length,cols.length).setValues(rows.map(function(r){return toRow('Transactions',r);}));
      delete memo.Transactions;
    },
