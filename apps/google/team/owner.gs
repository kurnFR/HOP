/*
 HOP Google Edition 0.3.1 | Team build based on 6004f3d
 OWNER PROJECT. Keep both projects private. Install the matching manifest first.
 Run startHop once as owner. No spreadsheet IDs or staff records are bundled.
*/
function startHop() {
  return locked_(function () {
    var p = props_(), me = owner_();
    if (!p.getProperty('TEAM_OWNER')) {
      if (p.getProperty('DB_SPREADSHEET_ID') || p.getProperty('HOP_PREVIEW_OWNER') || p.getProperty('HOP_CLIENT_OWNER') || p.getProperty('HOP_KEY'))
        throw new Error('Start in a new, empty project.');
      p.setProperty('TEAM_OWNER', me);
    }
    if (!p.getProperty('HOP_KEY')) {
      if (p.getProperty('READY')) throw new Error('Missing HOP_KEY. Restore the value from the dashboard project.');
      p.setProperty('HOP_KEY', [Utilities.getUuid(),Utilities.getUuid(),Utilities.getUuid()].join('').replace(/-/g,''));
    }
    if (p.getProperty('BACKUP_RETENTION_DAYS') === null) p.setProperty('BACKUP_RETENTION_DAYS','30');
    if (!p.getProperty('READY')) {
      if (!p.getProperty('DB_SPREADSHEET_ID')) {
        var created = Drive.Files.create({name:'HOP - Team Database',mimeType:'application/vnd.google-apps.spreadsheet',parents:['root']},null,{fields:'id',ignoreDefaultVisibility:true});
        p.setProperty('DB_SPREADSHEET_ID', created.id);
      }
      privateFile_(p.getProperty('DB_SPREADSHEET_ID'));
      initializeSheets_();
      SpreadsheetApp.flush();
      var h = checkDatabase_(me);
      if (!h.ok) throw new Error(h.issues.join(' '));
      p.setProperty('READY','yes');
    }
    var id = p.getProperty('DB_SPREADSHEET_ID');
    privateFile_(id);
    console.log('Database ready: ' + db_().getUrl());
    if (!p.getProperty('LAST_BACKUP_ID')) copyNow_();
    install_();
    return healthCheck();
  });
}
function props_() { return PropertiesService.getScriptProperties(); }
function locked_(fn) {
  var l = LockService.getScriptLock();
  if (!l.tryLock(25000)) throw new Error('BUSY: Another action is running. Retry shortly.');
  try { return fn(); } finally { l.releaseLock(); }
}
function clocks_() {
  return ScriptApp.getProjectTriggers().filter(function(t){
    return t.getHandlerFunction()==='backupDatabase' && t.getEventType()===ScriptApp.EventType.CLOCK;
  });
}
function owner_(e) {
  var me = String(Session.getEffectiveUser().getEmail()||'').toLowerCase();
  var active = String(Session.getActiveUser().getEmail()||'').toLowerCase();
  var owner = props_().getProperty('TEAM_OWNER');
  if (!me || (owner && me!==owner)) throw new Error('Owner account required.');
  if (e && e.triggerUid && owner===me && clocks_().some(function(t){return String(t.getUniqueId())===String(e.triggerUid);})) return me;
  if (active!==me) throw new Error('Open the editor as owner.');
  return me;
}
function privateFile_(id) {
  if (!id || !/^[\w-]+$/.test(id)) throw new Error('Check DB_SPREADSHEET_ID.');
  var f = Drive.Files.get(id,{fields:'id,mimeType,ownedByMe,trashed,permissions(type,role)'});
  if (!f || f.id!==id || !f.ownedByMe || f.trashed || f.mimeType!=='application/vnd.google-apps.spreadsheet' ||
      !f.permissions || f.permissions.length!==1 || f.permissions[0].role!=='owner') throw new Error('Check file ownership and sharing. Use a private file in My Drive.');
}
function install_() {
  var p=props_(), old=clocks_();
  if (old.length===1 && String(old[0].getUniqueId())===p.getProperty('DAILY_ID')) return;
  var t=ScriptApp.newTrigger('backupDatabase').timeBased().everyDays(1).atHour(2).inTimezone('Asia/Jakarta').create();
  p.setProperty('DAILY_ID',String(t.getUniqueId()));
  old.forEach(function(prior){ScriptApp.deleteTrigger(prior);});
}
function backupDatabase(e) {
  owner_(e);
  return locked_(copyNow_);
}
function copyNow_() {
  var p=props_(), id=p.getProperty('DB_SPREADSHEET_ID');
  if (p.getProperty('READY')!=='yes') throw new Error('Complete setup first.');
  privateFile_(id);
  var days=retentionDays_();
  if (days===null) throw new Error('Invalid BACKUP_RETENTION_DAYS.');
  var stamp=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd HHmmss');
  var copy=Drive.Files.copy({name:'HOP Backup '+stamp,parents:['root'],appProperties:{hopBackupOf:id}},id,{fields:'id',ignoreDefaultVisibility:true});
  if (!copy || !copy.id || copy.id===id) throw new Error('Copy failed.');
  privateFile_(copy.id);
  var now=Date.now(), last=p.getProperty('LAST_BACKUP_ID');
  p.setProperty('LAST_BACKUP_ID',copy.id);
  p.setProperty('LAST_BACKUP_UTC',new Date(now).toISOString());
  console.log('Backup ready: https://docs.google.com/spreadsheets/d/'+copy.id+'/edit');
  var count=0;
  if (days>0) {
    var cutoff=now-days*86400000, token, expired=[];
    do {
      var result=Drive.Files.list({q:"trashed = false and 'me' in owners and appProperties has { key='hopBackupOf' and value='"+id+"' }",
        fields:'nextPageToken,files(id,appProperties,createdTime,ownedByMe,mimeType,trashed)',pageToken:token,pageSize:100});
      (result.files||[]).forEach(function(f){
        if (f.id && f.id!==id && f.id!==copy.id && f.id!==last && f.ownedByMe && !f.trashed &&
            f.mimeType==='application/vnd.google-apps.spreadsheet' && f.appProperties &&
            f.appProperties.hopBackupOf===id && Date.parse(f.createdTime)<cutoff) expired.push(f.id);
      });
      token=result.nextPageToken;
    } while(token);
    expired.forEach(function(fid){ privateFile_(fid); Drive.Files.update({trashed:true},fid,null,{fields:'id'}); count++; });
  }
  console.log('Expired copies moved to Trash: '+count);
  return {ok:true,pruned:count};
}
function healthCheck() {
  var me=owner_(), p=props_(), r=checkDatabase_(me);
  r.dailyTriggers=clocks_().length;
  r.lastBackupUTC=p.getProperty('LAST_BACKUP_UTC');
  r.retentionDays=retentionDays_();
  if (!r.lastBackupUTC || !(Date.parse(r.lastBackupUTC)>Date.now()-36*3600000)) r.issues.push('No recent backup within 36 hours.');
  if (r.dailyTriggers!==1 || String(clocks_()[0].getUniqueId())!==p.getProperty('DAILY_ID')) r.issues.push('Check backup trigger. Run startHop.');
  if (r.retentionDays===null) r.issues.push('Invalid retention.');
  if (!/^[\da-f]{96}$/i.test(p.getProperty('HOP_KEY')||'')) r.issues.push('Missing or invalid project key.');
  try {privateFile_(p.getProperty('DB_SPREADSHEET_ID'));privateFile_(p.getProperty('LAST_BACKUP_ID'));}
  catch(e){r.issues.push('Check the database and latest backup in My Drive.');}
  r.ok=!r.issues.length;
  console.log('Health check: '+JSON.stringify(r));
  return r;
}
function doGet() { return json_({service:'HOP Team',ok:true}); }
function doPost(e) {
  try {
    var msg=verifyRequest_(e);
    var result=locked_(function(){
      var p=props_();
      if (p.getProperty('READY')!=='yes' || p.getProperty('PAUSED')==='yes') throw new Error('UNAVAILABLE: Service paused or setup incomplete.');
      var now=Date.now();
      if (Math.abs(now-msg.at)>120000) deny_();
      // Short-lived replay records are kept in bounded, private property buckets.
      var bucket='SEEN_'+msg.nonce[0], seen=JSON.parse(p.getProperty(bucket)||'{}');
      Object.keys(seen).forEach(function(k){if(seen[k]<now)delete seen[k];});
      if (seen[msg.nonce]) deny_();
      if (Object.keys(seen).length>=150) throw new Error('BUSY: Please try again shortly.');
      seen[msg.nonce]=msg.at+120000;
      p.setProperty(bucket,JSON.stringify(seen));
      return teamRequest_(msg,p.getProperty('TEAM_OWNER'));
    });
    return json_(result);
  } catch(err) {return json_({ok:false,error:publicError_(err)});}
}
function deny_(){throw new Error('UNAUTHENTICATED: Check the project connection.');}
function verifyRequest_(e){
  var env,msg,raw=e && e.postData && e.postData.contents;
  if (!raw || raw.length>6000000) deny_();
  try {env=JSON.parse(raw);}catch(_){deny_();}
  if (!env || typeof env.body!=='string' || typeof env.sig!=='string') deny_();
  var key=props_().getProperty('HOP_KEY');
  if (!/^[\da-f]{96}$/i.test(key||'')) deny_();
  var expected=signature_(env.body,key);
  if (expected.length!==env.sig.length) deny_();
  var diff=0;
  for(var i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^env.sig.charCodeAt(i);
  if(diff)deny_();
  try {msg=JSON.parse(env.body);}catch(_){deny_();}
  if(!msg || !Number.isSafeInteger(msg.at) || Math.abs(Date.now()-msg.at)>120000 ||
    !/^[a-f0-9]{32}$/.test(msg.nonce) || typeof msg.email!=='string' || !msg.email || typeof msg.action!=='string' ||
    !msg.payload || typeof msg.payload!=='object' || Array.isArray(msg.payload))deny_();
  return msg;
}
function teamRequest_(msg,owner){
  var store=createSheetsStore_(), email=msg.email.toLowerCase(), action=msg.action, payload=msg.payload;
  var found=store.getUsers().filter(function(u){return String(u.email).toLowerCase()===email;});
  if(found.length!==1 || !found[0].active)throw new Error('FORBIDDEN: Account not registered or inactive. Contact the owner.');
  var u=found[0];
  if(!owner || (u.role==='ADMIN')!==(owner===email) || !SBSRbac.policy(u.role) || (u.role==='SALES'&&!String(u.sales_pic||'').trim()))
    throw new Error('FORBIDDEN: Check the account role.');
  if(action==='saveUser'){
    var staff=payload.user||{};
    if(email!==owner || ['MANAGEMENT','SALES','OPERATIONS'].indexOf(staff.role)<0 ||
       String(staff.email||'').trim().toLowerCase()===owner || typeof staff.active!=='boolean')
      throw new Error('FORBIDDEN: Only the owner may manage staff. The owner role is fixed.');
  }
  if(action==='bootstrap')privateFile_(props_().getProperty('DB_SPREADSHEET_ID'));
  var data=SBSCore.create(store).dispatch(u,action,payload);
  return {ok:true,data:data};
}
