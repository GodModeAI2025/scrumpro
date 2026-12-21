let pendingClient="",pendingWeb=null;
let account=null,serviceCaps=null,gateTimer=null,parked=null,waitingInvite="",transit=false;
const serviceLocation=()=>/^https?:$/.test(location.protocol)&&location.hostname!=="godmodeai2025.github.io"&&["/","/index.html"].includes(location.pathname);
async function gatewayCall(path,data,signal){
  if(!serviceLocation())throw Error("Öffne die Adresse deines eigenen Webdienstes.");
  const answer=await fetch("/api/"+path,{method:data===undefined?"GET":"POST",headers:{"X-Scrumpro":"1",...(data===undefined?{}:{"Content-Type":data instanceof Uint8Array?"application/octet-stream":"application/json"})},
    body:data===undefined?undefined:data instanceof Uint8Array?data:JSON.stringify(data),credentials:"same-origin",redirect:"error",cache:"no-store",signal:signal||AbortSignal.timeout(60000)});
  if(answer.ok&&answer.headers.get("content-type")?.includes("application/octet-stream"))return new Uint8Array(await answer.arrayBuffer());
  const result=await answer.json().catch(()=>({error:"Kein eingerichteter Webdienst an dieser Adresse."}));
  if(!answer.ok||result?.error)throw Object.assign(Error(clean(result?.error,300)||"Webdienst meldet HTTP "+answer.status),{status:answer.status,conflict:result?.conflict});
  return result;
}
const cloudReadFile=digest=>gatewayCall("projects/"+P.id+"/files/"+digest);
const cloudSaveFile=(digest,bytes)=>gatewayCall("projects/"+P.id+"/files/"+digest,bytes);
async function cloudBatch(batch){
  const past=P,entry=gate,result=await gatewayCall("projects/"+P.id+"/batch",batch);
  if(gate!==entry)return;
  const next=D.checked(result.project);if(next.rev>P.rev)adopt(next);
  return {past,next};
}
async function cloudMenu(){
  if(localMeet)return toast("Beende den Live-Raum vor der Anmeldung.");
  if(!serviceLocation())return showHosting();
  try{
    const status=await gatewayCall("status");
    if(status.app!=="scrumpro")return showHosting();
    serviceCaps=status.services;
    try{account=await gatewayCall("session")}catch(e){if(e.status===401)account=null;else throw e}
    return account?accountPanel():loginForm();
  }catch{return showHosting()}
}
function showHosting(){
  modal("Eigener Webdienst",`<p>Diese HTML-Datei läuft ohne Konto. Verwende den Live-Raum für spontane Zusammenarbeit oder lade eine Projektdatei.</p>
    <div class="row">${action("teamPanel","Teamraum")}${action("data","Sichern und importieren")}</div>
    <h3>Für dauerhafte Zusammenarbeit</h3>
    <p>Konten, permanente Projekte, befristete Einladungen sowie REST und MCP benötigen den optionalen Webdienst. Öffne anschließend dessen Adresse im Browser. Hier ist kein Dienst hinterlegt.</p>
    <a class="button" rel="noopener noreferrer" target="_blank" href="https://github.com/GodModeAI2025/scrumpro/tree/main/gateway">Einrichtung auf GitHub</a>
    ${action("apiTools","Werkzeugkatalog ansehen")}`);
}
function loginForm(create=false){
  if(create&&!serviceCaps.signup)return;
  edit(create?"Konto anlegen":"Beim Webdienst anmelden",`
    <p class="note">Dienst · ${esc(location.host)}. Deine lokalen Projekte bleiben getrennt. Nur ein expliziter Upload teilt ein Projekt.</p>
    ${create?lineField("Anzeigename, optional","userHandle","","maxlength=64"):""}
    <label>E-Mail<input type="email" id="loginMail" required autocomplete="username"></label>
    <label>Passwort · mindestens 12 Zeichen<input type="password" id="loginSecret" required minlength="12" maxlength="512" autocomplete="${create?"new-password":"current-password"}"></label>
    ${checkField("Passwort anzeigen","showSecret",false)}
    <div class="row">${serviceCaps.signup?action("loginMode",create?"Bereits registriert":"Konto anlegen",create?"login":"create"):""}
    ${serviceCaps.smtp?action("forgotPassword","Passwort vergessen"):""}</div>
    ${serviceCaps.providers.map(p=>action("loginSSO","Mit "+(p==="google"?"Google":"Microsoft")+" fortfahren",p)).join("")}`,async()=>{
      const payload={name:create?textOf("userHandle"):"",email:textOf("loginMail"),password:$("loginSecret").value};
      let result=await gatewayCall(create?"signup":"login",payload);
      if(result.disabledUntil){
        if(!await askConfirm("Löschung zurücknehmen?","Das Konto wird am "+dateText(result.disabledUntil)+" gelöscht. Mit der Anmeldung nimmst du es wieder in Betrieb.","Reaktivieren",false))return false;
        result=await gatewayCall("login",{...payload,cancelRemoval:true});
      }
      $("loginSecret").value="";account=result;
      if(waitingInvite)await previewInvite(waitingInvite);else if(pendingOrg)await previewOrgInvite(pendingOrg);else if(pendingClient)await clientForm(pendingClient);else if(pendingWeb)await returnWeb();else accountPanel();return false;
  },{cta:create?"Registrieren":"Anmelden"});
  on("showSecret","change",()=>{$("loginSecret").type=$("showSecret").checked?"text":"password"});
}
async function inviteStatus(){
  if(!gate||!manager())throw Error("Projektverwaltung erforderlich.");
  const key=P.id,entries=await gatewayCall("projects/"+key+"/invitations");
  if(!gate||key!==P.id)return;
  const labels={accepted:"Angenommen",pending:"Offen",declined:"Abgelehnt",revoked:"Zurückgezogen",expired:"Abgelaufen"};
  edit("Einladungen verwalten",`<p class="note">Der persönliche Link ist 30 Tage lang einmal nutzbar. Besitz des Links und ein aktives Konto reichen aus. Eine eingegebene Adresse ist das Versandziel und keine Beschränkung auf dieses Konto.</p>
    ${selectField("Zugang","inviteRole",Object.entries(E.roles).filter(([k])=>["viewer","editor"].includes(k)||role()==="owner"&&k==="admin"),"viewer")}
    ${serviceCaps.smtp&&account?.verified?'<label>Empfänger für E-Mail, optional<input id="mailInvite" type="email" autocomplete="off"></label>':""}
    <details><summary>Bisherige Einladungen · ${entries.length}</summary>${entries.map(i=>`<div class="rowItem">
      <div class="fill"><b>${esc(i.address||"Direktlink")} · ${E.roles[i.role]}</b>
      <p>${labels[i.status]} · ${dateText(i.created)}</p><p class="note">${i.opened?"Geöffnet "+dateText(i.opened):"Bisher ungeöffnet"}</p></div>
      ${i.status==="pending"?action("cancelInvite","Zurückziehen",i.id,"",named("Zurückziehen · Einladung "+(entries.indexOf(i)+1)+" · "+(i.address||"Direktlink"))):""}</div>`).join("")}</details>`,async()=>{
      const email=$("mailInvite")&&textOf("mailInvite");
      if(email&&!await askConfirm("Einladung jetzt senden?",email+" erhält einen persönlichen Link zu „"+P.meta.title+"“.","Senden",false))return false;
      const result=await gatewayCall("projects/"+key+"/invitations",{role:textOf("inviteRole"),email:email||"",send:!!email});
      modal(result.sent?"An den Mailserver übergeben":"Persönlicher Einladungslink",lineField("Nur einmal sichtbar","invitationURL",result.link,"readonly")+
        '<button id="invitationCopy">Link kopieren</button>'+action("inviteStatus","Einladungen verwalten"));
      click("invitationCopy",()=>copyText(result.link,"Link kopiert.",$("invitationURL")));return false;
  },{cta:"Einladung erstellen"});
}
async function previewInvite(key){
  const info=await gatewayCall("invitation",{key});
  if(info.status!=="pending"){waitingInvite="";return modal("Einladung nicht aktiv","<p>Diese Einladung ist abgelaufen, zurückgezogen oder bereits verwendet.</p>")}
  waitingInvite=key;pendingOrg="";
  modal("Einladung von "+info.by,`<h3>${esc(info.title)}</h3><p>Rolle · ${E.roles[info.role]} · gültig bis ${dateText(info.expires)}</p>
    <p>${account?"Du trittst mit "+esc(account.email)+" bei.":"Für den Beitritt ist ein Konto bei diesem Dienst nötig."}</p>
    <div class="row">${action("declineInvite","Ablehnen")}${account?action("acceptInvite","Beitreten","","primary"):action("loginMode","Anmelden","login","primary")+(serviceCaps.signup?action("loginMode","Konto anlegen","create"):"")}</div>`);
}
function accountPanel(){
  if(!account){
    if(gate)return modal("Öffentliches Projekt",'<p>Du liest eine öffentliche Freigabe. Die lokale Kopie bleibt getrennt.</p>'+action("localView","Zu meinen lokalen Projekten")+action("loginMode","Anmelden","login"));
    return cloudMenu();
  }
  modal("Mein Webkonto",`<div class="line"><div><h3>${esc(account.name)}</h3><p class="note">${esc(account.email)} · ${account.verified?"Bestätigt":"Unbestätigt"}</p></div>
    ${action("logout","Abmelden")}</div>
    <div class="row">${!account.verified&&serviceCaps.smtp?action("verifyEmail","Bestätigung anfordern"):""}
      ${action("orgs","Organisationen und Bereiche")}${action("userEdit","Kontoeinstellungen")}${action("apiTokens","API-Token und MCP")}</div>
    <div class="well stack"><h3>${esc(P.meta.title)}</h3>
      ${gate?`<div class="row">${action("localView","Zur lokalen Arbeit")}${manager()?action("inviteStatus","Einladungen","","primary")+action("accountVersions","Sicherungen"):""}
        ${role()==="owner"?action("transfer","Leitung übergeben"):""}
        ${action("serviceNotes","Meldungen und Verbrauch")}${action("projectURL","Projektlink")}${P.meta.template?action("copyTemplate","Aus Vorlage starten"):""}</div>`:
          role()==="owner"?action("pushCloud","Kopie in den Webdienst übertragen","","primary"):""}
    </div>
    <div class="line"><h3>Webprojekte</h3>${action("cloud","Neu laden")}</div>
    ${account.projects.map(p=>'<div class="rowItem"><div class="fill"><b>'+esc(p.title)+'</b><p class="note">'+E.roles[p.role]+' · Stand '+p.revision+'</p></div>'+action("webOpen","Öffnen",p.id,"",named("Öffnen · "+distinguish(account.projects,p)))+'</div>').join("")||"<p>Noch kein Webprojekt. Wähle lokal ein Projekt aus und übertrage eine Kopie.</p>"}`,{wide:true});
}
async function leaveGateway(){
  clearInterval(gateTimer);gate=null;
  if(parked){
    const prefs=parked;parked=null;
    if(storeOK)await changeProject(prefs.id,prefs.route);
    else{P=prefs.doc;me=profile.id;resetChoice();route="board";dismiss();render()}
  }
  renderOnline();
}
async function enterGateway(result){
  if(localMeet)throw Error("Beende zuerst den Raum.");
  const doc=D.checked(result.project);
  if(!gate)parked={id:P.id,route,doc:P};
  clearInterval(gateTimer);dismiss();
  gate={online:true,name:doc.meta.title,services:result.services||{},actor:result.actor};
  P=doc;me=result.actor||"visitor";resetChoice();route="board";remembered=null;show("dismissBanner",false);
  render();renderOnline();fileCache.clear();
  const g=gate;
  if(g.actor)try{
    const reminders=await gatewayCall("projects/"+P.id+"/reminders");
    if(gate===g){
      pref("reminders",Object.fromEntries(reminders.map(x=>[x.item,x.at])));
      pref("reminderNotes",Object.fromEntries(reminders.map(x=>[x.item,x.note||""])));
      indicator();
    }
  }catch{}
  const tick=async()=>{
    if(gate!==g||g.busy||document.hidden)return;
    g.busy=true;
    try{
      const data=await gatewayCall("projects/"+P.id+"?since="+P.rev+"&who="+encodeURIComponent(g.actor||""));
      if(g!==gate)return;
      if(data.actor!==undefined&&g.actor!==data.actor)throw Object.assign(Error("Berechtigung hat sich geändert."),{status:403});
      if(g.actor&&(!g.check||Date.now()-g.check>12000)){
        g.check=Date.now();
        const reminders=await gatewayCall("projects/"+P.id+"/reminders");
        if(g!==gate)return;
        const values=Object.fromEntries(reminders.map(x=>[x.item,x.at]));
        const notes=Object.fromEntries(reminders.map(x=>[x.item,x.note||""]));
        if(!D.same(values,flag("reminders",{}))||!D.same(notes,flag("reminderNotes",{}))){
          pref("reminders",values);
          pref("reminderNotes",notes);
          indicator();if(route==="inbox")showInbox();
        }
      }
      const offline=!g.online;g.online=true;
      if(!data.unchanged&&data.project?.rev>P.rev)adopt(D.checked(data.project),true);
      else if(offline)render();
      if(offline)renderOnline();
    }catch(e){
      if(g!==gate)return;
      if([401,403,404].includes(e.status)){await leaveGateway();return toast("Kein Zugriff mehr. Du bist wieder im lokalen Projekt.")}
      if(g.online){g.online=false;render();renderOnline()}
    }finally{g.busy=false}
  };
  if(gate===g)gateTimer=setInterval(tick,1800);
}
async function loadCloud(id){
  const data=await gatewayCall("projects/"+id);
  if(account)account.projects=await gatewayCall("projects");
  await enterGateway(data);
}
async function uploadCloud(){
  const local=P;
  if(!myArea()||role()!=="owner"||!await askConfirm("Privates Webprojekt anlegen?",local.meta.title+" mit Mitgliedern, Kommentaren, Verlauf, Zeiten und allen Anhängen an "+location.host+" übertragen? Eine eigene Kopie bleibt auf dem Gerät. Änderungen in beiden Projekten sind unabhängig.","Kopie übertragen",false))return;
  const files={},doc=structuredClone(local);let total=0;doc.meta.visibility="private";
  for(const f of doc.files)if(!files[f.digest]){
    total+=f.size;if(total>30e6)throw Error("Maximal 30 MB Anhänge beim ersten Upload.");
    files[f.digest]=pack64(await fileData(f));
  }
  const result=await gatewayCall("projects",{project:doc,files});
  account.projects=await gatewayCall("projects");await enterGateway(result);
}
async function apiTokens(){
  const list=await gatewayCall("tokens",{});
  if(!account.projects.length)return modal("Projektzugang erforderlich","<p>Öffne oder erstelle zuerst ein Webprojekt.</p>"+action("cloud","Zurück"));
  edit("API-Token und MCP",`<p class="note">Gib jedem Werkzeug ein eigenes Token. Es gilt für ein Projekt. Der Wert wird nur einmal gezeigt. Schreibzugriff bei einer Vorlage erlaubt der Projektleitung auch das Erstellen eigener Kopien. Für die Kopie brauchst du ein neues Token.</p>
    ${lineField("Verwendungszweck","tokenName","","required maxlength=90")}
    ${selectField("Projekt","tokenProject",choices(account.projects),P.id)}
    <div class="two">${selectField("Umfang","tokenMode",[["read","Lesen"],["write","Lesen und Bearbeiten"]],"read")}
    ${numberField("Tage gültig","tokenLife",30,1,365)}</div>
    ${action("apiTools","Werkzeuge ansehen")}
    <h3>Erteilte Zugänge</h3>${list.map(t=>`<div class="rowItem"><div class="fill"><b>${esc(t.name)}</b><p class="note">${esc(t.project.split(",").map(k=>account.projects.find(v=>v.id===k)?.title||"Ehemaliges Projekt").join(", "))} · ${t.scope==="write"?"Ändern":"Lesen"} · bis ${dateText(t.expires)}</p>
      <p class="note">${t.last?"Zuletzt "+dateText(t.last):"Unbenutzt"}</p></div>${action("revokeToken","Widerrufen",t.h,"",named("Widerrufen · Zugang "+(list.indexOf(t)+1)+" · "+t.name))}</div>`).join("")||"<p>Keine aktiven Token.</p>"}`,async()=>{
    const result=await gatewayCall("tokens",{project:textOf("tokenProject"),name:textOf("tokenName"),days:+textOf("tokenLife"),scope:textOf("tokenMode")});
    modal("Token jetzt sichern",'<p>Niemals in Chatnachrichten oder Projektdateien einfügen. Am MCP-Endpunkt mit Bearer-Authentifizierung verwenden.</p>'+
      lineField("Endpunkt","tokenEnd",location.origin+"/mcp","readonly")+'<label>Zugangstoken<input id="tokenValue" value="'+esc(result.value)+'" type="password" readonly autocomplete="off"></label><button id="copyToken">Token kopieren</button>'+action("apiTokens","Zur Verwaltung"));
    click("copyToken",()=>copyText(result.value,"Token kopiert.",$("tokenValue")));return false;
  },{cta:"Token erstellen"});
}
async function serviceNotes(){
  const [prefs,usage]=await Promise.all([gatewayCall("projects/"+P.id+"/alerts",{}),gatewayCall("projects/"+P.id+"/usage",{})]);
  const yes=k=>prefs.some(p=>p.kind===k),f=gate.services,targets=f.channels||[],prev=prefs.find(p=>p.kind==="activity");
  const events=[["cards","Karten und Aufgaben"],["comments","Kommentare"],["planning","Planung und Einstellungen"],["files","Dateien"],["team","Team"]].map(([id,name])=>({id,name}));
  edit("Meldungen und Verbrauch",`<p>Kontingent dieses Projekts · ${usage.calls} von ${usage.limit} Anfragen im UTC-Monat. Enthalten sind bestätigte und noch laufende Aufrufe des Webdienstes.</p>${usage.org?"<p>Organisation · "+usage.org.calls+" von "+usage.org.limit+" Anfragen.</p>":""}
    ${tableGrid(["Person","Modell","Anfragen","Tokens"],usage.members.map(r=>[person(r.actor),r.model,r.calls,r.tokens]))}
    ${checkField("Fällige Arbeit per E-Mail ab 8 Uhr","notifyDue",yes("due"),f.smtp&&account.verified||yes("due")?"":"disabled")}
    ${checkField("Slack · tägliche Übersicht als Direktnachricht","notifyDaily",yes("daily"),f.direct||yes("daily")?"":"disabled")}
    ${checkField("Slack · meine Aufgaben und Änderungen","notifyPersonal",yes("personal"),f.direct||yes("personal")?"":"disabled")}
    ${role()==="owner"?checkField("Projektaktivität in Slack veröffentlichen","notifyRoom",!!prev,targets.length||prev?"":"disabled")+
      `<div id="slackOptions" ${prev?"":"hidden"}><fieldset><legend>Freigegebene Kanäle</legend>
      ${targets.length?fields(targets,prev?.channels||[targets[0].id],"slackChannels"):"Kein freigegebener Kanal. Bitte Verbindung prüfen."}</fieldset>
      <fieldset><legend>Ereignisse</legend>${fields(events,prev?.events||events.map(t=>t.id),"slackEvents")}</fieldset>
      <p class="note">Alle Mitglieder dieser Kanäle können Namen, Kartentitel und Änderungsmeldungen lesen, auch ohne Projektzugang.</p></div>`:""}
    <p class="note">Für E-Mail sind Absenderprüfung und Mailserver nötig. Für Slack muss die Verwaltung das Projekt mit einem Kanal und für Direktnachrichten dein Konto mit Slack verbinden. Zeitzone · ${esc(profile.tz)}</p>`,
  async()=>{
    const args={save:true,zone:profile.tz,due:$("notifyDue").checked,daily:$("notifyDaily").checked,personal:$("notifyPersonal").checked};
    if($("notifyRoom")){
      args.activity=$("notifyRoom").checked;
      if(args.activity){
        args.channels=checkValues("slackChannels");args.events=checkValues("slackEvents");
        if(!args.channels.length||!args.events.length)throw Error("Mindestens einen Kanal und ein Ereignis auswählen.");
        const names=targets.filter(t=>args.channels.includes(t.id)).map(t=>t.name).join(", ");
        if(!await askConfirm("Projektaktivität weitergeben?","Änderungen werden automatisch in folgenden Slack-Kanälen veröffentlicht. "+names,"Freigeben",false))return false;
      }
    }
    await gatewayCall("projects/"+P.id+"/alerts",args);
  });
  if($("notifyRoom"))on("notifyRoom","change",e=>{$("slackOptions").hidden=!e.target.checked});
}

function accountSettings(){
  const required=account.projects.filter(p=>p.role==="owner");
  edit("Konto verwalten",`${lineField("Anzeigename","displayName",account.name,'required maxlength="64"')}
    <details><summary>Konto löschen</summary>
      <p>Der Zugang wird gesperrt. Die Löschung erfolgt nach 14 Tagen. Erneute Anmeldung mit Bestätigung hebt die Vormerkung auf. Geteilte Inhalte bleiben unter „Früheres Mitglied“ erhalten. Lokale Projekte und heruntergeladene Kopien bleiben unberührt.</p>
      ${required.length?"<p>Leitung vorher übertragen · "+required.map(r=>esc(r.title)).join(", ")+"</p>":
        lineField("Eigene E-Mail bestätigen","deleteEmail","","autocomplete=off")+'<label>Passwort, falls eingerichtet<input type="password" id="deleteProof" autocomplete="current-password"></label>'+action("deleteAccount","Löschung vormerken","","danger")}</details>`,
  async()=>{account=await gatewayCall("account/name",{name:textOf("displayName")})},{after:accountPanel});
}
function loginProof(action,key){
  const valid=["reset","verify","remove","cancel"].includes(action);
  if(!valid)return;
  const title={reset:"Passwort neu setzen",verify:"Adresse bestätigen",remove:"Löschung vormerken",cancel:"Löschung zurücknehmen"}[action];
  edit(title,action==="reset"?'<label>Neues Passwort<input type="password" minlength="12" maxlength="512" id="resetPass" required autocomplete="new-password"></label>':'<p>Aktion bei '+esc(location.host)+' bestätigen.</p>',async()=>{
    await gatewayCall("proof",{proof:key,kind:action,password:$("resetPass")?.value||""});
    toast("Bestätigt.");if(action==="remove"){account=null;await leaveGateway()}
  },{cta:title,after:cloudMenu});
}
async function handleCloud(act,id){
  switch(act){
    case "loginMode":return loginForm(id==="create");
    case "loginSSO":{
      if(waitingInvite)setLocal("ssoInvite",waitingInvite,true);else if(pendingOrg)setLocal("ssoOrg",pendingOrg,true);else if(pendingClient)setLocal("ssoMcp",pendingClient,true);else if(pendingWeb)setLocal("ssoWeb",pendingWeb,true);
      const data=await gatewayCall("auth/"+id+"/start",{});
      const target=new URL(data.redirect);if(target.protocol==="https:")location.href=target.href;return;
    }
    case "logout":await gatewayCall("logout",{});account=null;orgState=null;webOrg=null;waitingInvite=pendingOrg="";await leaveGateway();dismiss();return toast("Abgemeldet.");
    case "verifyEmail":await gatewayCall("verify",{});return toast("Bestätigung beim Maildienst angefordert.");
    case "forgotPassword":return edit("Passwort zurücksetzen",'<label>E-Mail<input type="email" required id="lostMail"></label>',async()=>{
      await gatewayCall("forgot",{email:textOf("lostMail")});toast("Für passende Adressen wird ein Rücksetzlink angefordert.");
    });
    case "pushCloud":return uploadCloud();
    case "webOpen":return loadCloud(id);
    case "localView":return leaveGateway();
    case "userEdit":return accountSettings();
    case "deleteAccount":{
      if(!await askConfirm("Konto sperren und später löschen?","Die Frist beträgt 14 Tage. Geteilte Beiträge bleiben erhalten.","Löschung vormerken"))return;
      const result=await gatewayCall("account/delete",{email:textOf("deleteEmail"),password:$("deleteProof").value});
      if(result.sent)return toast("Bestätigung per E-Mail angefordert.");
      account=null;await leaveGateway();dismiss();return toast("Löschung vorgemerkt.");
    }
    case "serviceNotes":return serviceNotes();
    case "apiTokens":return apiTokens();
    case "revokeToken":if(await askConfirm("Token widerrufen?","Das zugehörige Werkzeug verliert sofort den Zugriff.","Widerrufen")){await gatewayCall("tokens",{revoke:id});await apiTokens()}return;
    case "inviteStatus":return inviteStatus();
    case "cancelInvite":if(await askConfirm("Einladung zurückziehen?","Dieser Link wird sofort ungültig.","Zurückziehen")){await gatewayCall("projects/"+P.id+"/invitations",{revoke:id});await inviteStatus()}return;
    case "acceptInvite":case "declineInvite":{
      const result=await gatewayCall("invitation",{key:waitingInvite,action:act==="declineInvite"?"decline":"accept"});
      waitingInvite="";dismiss();if(result.status==="accepted")await loadCloud(result.id);else toast("Einladung abgelehnt.");return;
    }
    case "projectURL":{
      const url=location.origin+"/#web="+P.id;
      modal("Projektlink",'<p>'+(P.meta.visibility==="public"?"Jeder mit dem Link kann den Inhalt lesen.":"Nur bestehende Mitglieder können das Projekt öffnen.")+"</p>"+
        lineField("Webprojekt","publicProject",url,"readonly")+'<button id="copyCloud">Kopieren</button>');
      click("copyCloud",()=>copyText(url,"Link kopiert.",$("publicProject")));return;
    }
    case "accountVersions":{
      const list=await gatewayCall("projects/"+P.id+"/archive");
      return modal("Frühere Webstände",'<p>Eine Version wird als privates, neues Webprojekt geöffnet. Bestehende Mitglieder erhalten keinen automatischen Zugang.</p>'+
        (list.map(o=>action("accountRestore","Stand "+o.rev+" kopieren",o.rev)).join("")||"<p>Noch keine früheren Stände.</p>"));
    }
    case "accountRestore":{
      const next=await gatewayCall("projects/"+P.id+"/archive",{rev:+id});account.projects=await gatewayCall("projects");return enterGateway(next);
    }
    case "copyTemplate":return edit("Projekt aus Vorlage",lineField("Name","copyName","","required maxlength=100")+lineField("Kürzel","copyCode","","required maxlength=10")+dateField("Start","copyDay",day(),"required"),async()=>{
      const next=await gatewayCall("projects/"+P.id+"/template",{title:textOf("copyName"),code:textOf("copyCode").toUpperCase(),start:textOf("copyDay")});account.projects=await gatewayCall("projects");return enterGateway(next);
    });
    case "transfer":{
      const data=await gatewayCall("projects/"+P.id+"/users"),list=data.map(v=>member(v.actor)).filter(v=>v&&!v.archived&&v.id!==me);
      if(!list.length)return toast("Zuerst ein weiteres Mitglied per Link aufnehmen.");
      return edit("Leitung übertragen",selectField("Neue Leitung","newLeader",choices(list))+'<p>Du bleibst in der Projektverwaltung. Persönliche Projekte wechseln in den persönlichen Bereich der neuen Leitung. Für ein Organisationsprojekt wähle eine Person aus der Organisationsleitung. Offene Einladungen verfallen. Die neue Leitung kann Aktivitätsmeldungen für Slack wieder aktivieren.</p>',async()=>{
        const actor=textOf("newLeader");
        if(!await askConfirm("Leitung übergeben?",person(actor)+" übernimmt die Verantwortung für das Projekt.","Übertragen"))return false;
        const next=await gatewayCall("projects/"+P.id+"/owner",{actor});account.projects=await gatewayCall("projects");return enterGateway(next);
      });
    }
    default:return false;
  }
}
async function openIncoming(){
  const qs=new URLSearchParams(location.hash.slice(1)),room=consumeLink();
  if(room)return teamPanel(room);
  const local=qs.get("projekt"),card=qs.get("karte"),web=qs.get("web"),invite=qs.get("einladung"),proof=qs.get("nachweis"),accountAction=qs.get("konto");
  const orgLink=qs.get("orglink"),client=qs.get("zugriff");
  if(!local&&!web&&!invite&&!proof&&!accountAction&&!orgLink&&!client)return;
  try{history.replaceState(null,"",location.href.split("#")[0])}catch{}
  await actSafely(async()=>{
    if((web||invite||accountAction||orgLink||client)&&serviceLocation()){
      const status=await gatewayCall("status");serviceCaps=status.services;
      try{account=await gatewayCall("session")}catch{account=null}
      if(invite)return previewInvite(invite);
      if(orgLink)return previewOrgInvite(orgLink);
      if(client)return clientForm(client);
      if(accountAction==="angemeldet"){
        const secret=getLocal("ssoInvite","",true);setLocal("ssoInvite",null,true);
        const orgPass=getLocal("ssoOrg","",true);setLocal("ssoOrg",null,true);
        const mcp=getLocal("ssoMcp","",true);setLocal("ssoMcp",null,true);
        pendingWeb=getLocal("ssoWeb",null,true);setLocal("ssoWeb",null,true);
        if(secret)return previewInvite(secret);if(orgPass)return previewOrgInvite(orgPass);if(mcp)return clientForm(mcp);if(pendingWeb)return returnWeb();return accountPanel();
      }
      if(proof)return loginProof(accountAction,proof);
      if(web&&validId(web)){
        try{await loadCloud(web)}catch(e){if(!account&&[401,403].includes(e.status)){pendingWeb={id:web,card};return loginForm()}throw e}
      }
    }else if(projectRow(local)){if(local!==P.id)await changeProject(local)}
    else return toast("Dieses Projekt ist hier nicht vorhanden.");
    if(validId(card)&&getItem(card))details(getItem(card));
  });
}
async function returnWeb(){
  const {id,card}=pendingWeb;pendingWeb=null;await loadCloud(id);
  if(validId(card)&&getItem(card))details(getItem(card));
}
async function clientForm(request){
  pendingClient=request;
  if(!account)return loginForm();
  const data=await gatewayCall("consent",{request});
  const options=data.projects.filter(p=>data.scope==="read"||p.role!=="viewer");
  modal("MCP-Zugang prüfen",`<h3>${esc(data.name)}</h3>
    <p>Registriert bei ${esc(location.host)} · ${esc(data.client)} · Rückkehr zu ${esc(data.origin)}</p>
    <p>${esc(account.email)} · ${data.scope==="write"?"Lesen und Bearbeiten von Arbeitseinträgen":"Lesen"} für eine Stunde.</p>
    <p class="notice">Dazu gehören Anhänge, Diskussionen, private Erinnerungen und Zeiterfassung der ausgewählten Projekte. Erlaube den Zugriff nur vertrauenswürdigen Diensten. Du kannst ihn unter „API-Token und MCP“ widerrufen.</p>
    ${options.length?fields(options,[],"mcpProject"):"<p>Keine passenden Projekte verfügbar.</p>"}
    <div class="row end"><button id="clientNo">Ablehnen</button><button id="clientYes" class="primary" disabled>Projekte freigeben</button></div>`);
  for(const entry of $$("input[name=mcpProject]",box))entry.onchange=()=>$("clientYes").disabled=!checkValues("mcpProject").length;
  const decideLink=decision=>actSafely(async()=>{
    const result=await gatewayCall("consent",{request,decision,projects:checkValues("mcpProject")});
    if(new URL(result.redirect).origin!==data.origin)throw Error("Rückkehradresse hat sich geändert.");
    pendingClient="";location.assign(result.redirect);
  });
  click("clientYes",()=>decideLink("allow"));click("clientNo",()=>decideLink("deny"));
}
