/* HOP Team | DASHBOARD. Execute as user accessing the web app.
   Set API_URL and HOP_KEY in private project settings. Never paste keys into this file. */
function doGet(){
  return HtmlService.createHtmlOutput(dashboardHtml_()).setTitle('HOP | Google Edition')
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}
function apiCall(action,payloadJson){
  try{
    var email=String(Session.getActiveUser().getEmail()||'').toLowerCase();
    if(!email || email!==String(Session.getEffectiveUser().getEmail()||'').toLowerCase())
      return JSON.stringify({ok:false,error:'FORBIDDEN: Sign in and authorize the dashboard as yourself.'});
    var p=PropertiesService.getScriptProperties(),url=p.getProperty('API_URL')||'',key=p.getProperty('HOP_KEY')||'';
    if(!/^https:\/\/script\.google\.com\/macros\/s\/[a-zA-Z0-9_-]+\/exec$/.test(url) || !/^[a-fA-F0-9]{96}$/.test(key))
      return JSON.stringify({ok:false,error:'SETUP: Check API_URL and HOP_KEY in dashboard properties.'});
    var data=JSON.parse(payloadJson||'{}');
    if(!data || typeof data!=='object' || Array.isArray(data) || typeof action!=='string')throw new Error();
    var body=JSON.stringify({email:email,action:action,payload:data,at:Date.now(),nonce:Utilities.getUuid().replace(/-/g,'').toLowerCase()});
    var r=UrlFetchApp.fetch(url,{method:'post',contentType:'application/json',muteHttpExceptions:true,followRedirects:true,
      payload:JSON.stringify({body:body,sig:signature_(body,key)})});
    if(r.getResponseCode()!==200)throw new Error();
    var result=JSON.parse(r.getContentText());
    if(!result || typeof result.ok!=='boolean')throw new Error();
    return JSON.stringify(result);
  } catch(_){return JSON.stringify({ok:false,error:'UNAVAILABLE: Check connection and reload before retrying a save.'});}
}
