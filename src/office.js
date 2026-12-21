let personalMode="open",activityScope="",activityPage=1,seenReminders=0;
function settingsView(){
  const m=P.meta,areas=[["Board","editBoard",P.boards],["Backlog-Bereich","bucketEdit",P.buckets],["Label","label",P.labels]];
  const isLead=role()==="owner",can=D.access[role()]>=2&&(!onlineGuest()||localMeet.ready);
  return `<div class="stack"><div class="panel stack">
    <div class="line"><h2>${esc(m.title)} · ${esc(m.code)}</h2>${manager()?action("projectSettings","Bearbeiten","","primary"):""}</div>
    <p>${esc(m.description||"Keine Beschreibung")}</p>
    <div class="row">${tag(E.types[m.mode])}${tag(m.visibility==="public"?(gate?"Öffentlich":"Für Veröffentlichung markiert"):"Privat","mint")}${m.template?tag("Vorlage","amber"):""}${m.closed?tag("Archiv","rose"):""}</div>
    <p class="note">Lokale Projekte sind nur im aktuellen Browserprofil verfügbar. Öffentlich markierte Projekte brauchen zur Veröffentlichung einen eigenen Webdienst und einen ausdrücklichen Upload.</p>
    <div class="row">${action("data","Sichern und importieren")}${myArea()?action("place","Arbeitsbereich ändern",P.id):""}${can&&!localMeet?action("closeProject",m.closed?"Projekt reaktivieren":"Projekt archivieren","",m.closed?"soft":"danger"):""}</div>
    </div><div class="visual"><section class="panel stack">
    <h2>Struktur</h2>${areas.map(([title,act,list])=>`<div><div class="line"><h3>${title}</h3>
      ${(act==="bucketEdit"?writeOK():manager())?action(act,"+ "+title):""}</div>
      ${list.map(r=>'<div class="line">'+tag(r.title,r.tone||"stone")+((act==="bucketEdit"?writeOK():manager())?miniButton(act,"Bearbeiten · "+r.title,r.id,"edit"):"")+'</div>').join("")}</div>`).join("")}</section>
    <div class="stack"><section class="panel stack"><h2>Arbeitsweise</h2>
      ${[["Zeiterfassung",m.trackHours],["Beziehungen erkennen",m.autoDeps],["Dokumente lokal kürzen",m.autoSummary]].map(([k,b])=>'<p class="line">'+k+tag(b?"Aktiv":"Aus",b?"mint":"stone")+'</p>').join("")}
      ${manager()?action("days","Freie Tage"):""}${action("navigate","Team und Zugriff","team")}${action("navigate","Integrationen","code")}
    </section>
    <section class="panel stack"><h2>Mein Profil</h2>${action("alertSetup","Hinweise und Erinnerung")}${myArea()?action("profile","Profil anpassen"):""}${isLead?action("cloud","Dauerhafte Zusammenarbeit"):""}</section></div></div></div>`;
}
function projectSettings(){
  const m=P.meta;
  edit("Projekteinstellungen",`<div class="two">${lineField("Projekttitel","pTitle",m.title,'required maxlength="100"')}${lineField("Kürzel","pCode",m.code,'required maxlength="10" pattern="[A-Za-z][A-Za-z0-9]{1,9}"')}</div>
    ${textField("Beschreibung","pDesc",m.description,3,'maxlength="8000"')}
    ${selectField("Arbeitsweise","pMode",Object.entries(E.types),m.mode)}
    ${selectField("Sichtbarkeit im Webdienst","pVisibility",[["private","Nur für Mitglieder"],["public","Öffentlich lesbar"]],m.visibility,gate&&role()!=="owner"?"disabled":"")}
    <p class="note">Die öffentliche Leseansicht im eigenen Webdienst enthält Karten, Anhänge, Mitgliedernamen und Verlauf. Auf diesem Gerät bleibt das Projekt lokal.</p>
    ${checkField("Als wiederverwendbare Vorlage anbieten","pTemplate",m.template)}
    ${checkField("Arbeitszeiten erfassen","pTrack",m.trackHours)}
    ${checkField("Verweise in Texten lokal einordnen, etwa „blockiert durch #12“","pDepends",m.autoDeps)}
    ${checkField("Kernsätze neuer Anhänge automatisch lokal zusammenfassen","pDocuments",m.autoSummary)}
    <p class="note">Beide Hilfen arbeiten lokal und benötigen kein KI-Budget. Du entscheidest separat über jeden externen KI-Aufruf.</p>`,async()=>{
      const values={title:textOf("pTitle"),code:textOf("pCode").toUpperCase(),description:textOf("pDesc"),mode:textOf("pMode"),visibility:textOf("pVisibility"),template:$("pTemplate").checked,trackHours:$("pTrack").checked,autoDeps:$("pDepends").checked,autoSummary:$("pDocuments").checked};
      if(gate&&m.visibility!==values.visibility&&values.visibility==="public"&&!await askConfirm("Projekt für alle freigeben?","Jede Person mit Link kann alle Projektinhalte und Dateien lesen.","Veröffentlichen"))return false;
      return commit(patch("meta",m,values));
    });
}
function activityHTML(rows,links=true){
  return rows.map(v=>`<div class="rowItem">${avatar(v.by)}<div class="fill">
    <p><b>${esc(v.name)}</b> · ${esc(v.summary)}</p>
    <span class="note">${dateText(v.at)} · Stand ${Number(v.rev)}${v.rule?" · Regel":""}</span></div>
    ${links&&getItem(v.target)?miniButton("card","Karte zu dieser Änderung öffnen · "+labelItem(getItem(v.target)),v.target,"forward"):""}</div>`).join("")||'<p class="note">Keine passenden Änderungen.</p>';
}
function activityView(){
  const filtered=P.history.filter(h=>!activityScope||(activityScope==="rules"?!!h.rule:activityScope==="mine"?h.by===me:h.area===activityScope));
  return `<section class="panel stack"><div class="line">${selectField("Einträge","subStatus",[["","Alles"],["mine","Meine Aktionen"],["rules","Regelläufe"],...Object.entries(D.names).filter(([a])=>a!=="rules")],activityScope)}${action("historyCsv","Verlauf als CSV")}</div>
    ${activityHTML(filtered.slice(0,activityPage*50))}${filtered.length>activityPage*50?action("moreHistory","Mehr anzeigen"):""}</section>`;
}
function myWorkView(){
  return `<section class="panel stack"><div class="line"><h2>${myArea()?"Alle lokalen Projekte":gate?.actor?"Meine Webprojekte":"Aktuelles Projekt"}</h2>
    ${selectField("Auswahl","workType",[["open","Mir zugewiesen · offen"],["due","Heute und überfällig"],["upcoming","Kommende Termine"],["watch","Von mir verfolgt"],["started","Von mir erstellt"],["closed","Erledigt"]],personalMode)}</div>
    <div class="stack tight" id="myCards" role="status">Projekte werden gelesen …</div></section>`;
}
async function populateMine(){
  const target=$("myCards"),id=me,kind=personalMode;allTasks=[];
  try{
    let docs;
    const actors=new Map();
    if(gate?.actor){
      const ids=await gatewayCall("projects");if(target!==$("myCards"))return;
      docs=[P];
      for(const row of ids.filter(v=>!v.closed&&v.id!==P.id)){
        const result=await gatewayCall("projects/"+row.id);
        if(target!==$("myCards"))return;
        if(!result.actor)continue;
        actors.set(row.id,result.actor);docs.push(D.checked(result.project));
      }
    }else docs=myArea()&&storeOK?await Promise.all(library.filter(x=>!x.closed).map(p=>p.id===P.id?P:docLocal(p.id))):[P];
    if(target!==$("myCards"))return;
    for(const p of docs.filter(Boolean)){
      const id=actors.get(p.id)||me;
      const cards=D.activeItems(p).filter(c=>{
        if(kind==="watch")return c.followers.includes(id);
        if(kind==="started")return c.author===id;
        if(kind==="upcoming")return c.owners.includes(id)&&!done(c,p)&&!!c.due&&c.due>day();
        return c.owners.includes(id)&&(kind==="closed"?done(c,p):!done(c,p)&&(kind!=="due"||c.due&&c.due<=day()));
      });
      allTasks.push(...cards.map(c=>({p,c})));
    }
    allTasks.sort((a,b)=>(a.c.due||"9").localeCompare(b.c.due||"9")||D.order(a.c,b.c));
    target.innerHTML=allTasks.map(({p,c},i)=>`<article class="rowItem">
      <div class="fill"><span class="note">${esc(p.meta.title)} · ${esc(obj("boards",c.board,p).title)}</span>
      ${action("crossCard",labelItem(c,p),p.id+"."+c.id,"bigLink")}</div>${dateTag(c,p)}${tag(col(c,p).title,col(c,p).tone)}</article>`).join("")||empty("Keine Treffer","Wähle einen anderen Zeitraum oder weise dir eine Karte zu.");
  }catch(e){if(target)target.textContent=safeError(e)}
}
function alertRows(){
  const reminders=flag("reminders",{}),notes=flag("reminderNotes",{}),settings=flag("alerts",{}),tz=profile.tz;
  const now=Date.now(),today=zoneDay(now,tz);
  let beforeEight=false;
  try{beforeEight=Number(new Intl.DateTimeFormat("en-GB",{timeZone:tz,hour:"2-digit",hourCycle:"h23"}).format(new Date(now)))<8}catch{}
  const messages=[];
  for(const c of D.activeItems(P)){
    const mine=c.owners.includes(me),watch=c.followers.includes(me);
    if(!done(c)&&c.due&&mine&&!settings.muteDue&&c.due<=plusDay(today,1)&&(!beforeEight||c.due<today)){
      const label=c.due<today?"Überfällig":c.due===today?"Heute fällig":"Morgen fällig";
      messages.push({id:"due:"+today+c.id,item:c.id,what:label+" · "+labelItem(c),at:now,kind:"due"});
    }
    if(!done(c)&&Number.isFinite(reminders[c.id]))messages.push({id:"rem:"+c.id+reminders[c.id],item:c.id,what:"Erinnerung · "+labelItem(c)+(notes[c.id]?" – "+notes[c.id]:""),at:reminders[c.id],kind:"rem"});
    if(settings.muteActivity)continue;
    for(const h of P.history.filter(h=>h.target===c.id&&h.by!==me&&h.at>now-30*864e5)){
      if(mine||watch||h.summary.includes("@"+person(me)))messages.push({id:h.id,item:c.id,what:h.name+" · "+h.summary,at:h.at,kind:"activity"});
    }
    for(const ct of P.comments.filter(t=>t.item===c.id&&t.author!==me&&t.text.includes("@"+person(me)))){
      if(!mine&&!watch&&!messages.some(x=>x.item===c.id&&x.at===ct.changed))messages.push({id:ct.id,item:c.id,what:"Erwähnt in "+keyOf(c)+" · "+clip(ct.text,120),at:ct.changed,kind:"mention"});
    }
  }
  return messages.sort((a,b)=>b.at-a.at);
}
function indicator(){
  if(!P)return;
  const read=new Set(flag("read",[])),n=alertRows().filter(x=>x.at<=Date.now()&&!read.has(x.id)).length;
  say("unread",n);show("unread",n>0);
  const el=document.querySelector('#mobileTabs [data-go="inbox"]');
  el.setAttribute("aria-label",n?"Postfach · "+n+" ungelesen":"Postfach");
}
function inboxView(){
  return `<section class="panel stack"><div class="line"><div class="row">${action("alertSetup","Hinweise einstellen")}${action("readAll","Alles als gelesen markieren")}</div>
    <span class="note">${esc(profile.tz)}</span></div><div id="allNoticesSP" class="stack tight"></div>
    <h2>Spätere Erinnerungen</h2><div id="upcomingNotices" class="stack tight"></div></section>`;
}
function showInbox(){
  const all=alertRows(),read=flag("read",[]),now=Date.now();
  const list=a=>a.map(v=>`<div class="rowItem"><div class="fill"><span class="note">${dateText(v.at)} · ${v.at>now?"Geplant":read.includes(v.id)?"Gelesen":"Neu"}</span>
      ${action("alertCard",v.what,v.id,"bigLink")}</div>
      ${v.kind==="rem"?action("remind","Erinnerung ändern",v.item):""}
      ${v.at<=now?action("readMark",read.includes(v.id)?"Ungelesen":"Gelesen",v.id):""}</div>`).join("")||'<p class="note">Keine Hinweise.</p>';
  html("allNoticesSP",list(all.filter(x=>x.at<=now)));html("upcomingNotices",list(all.filter(x=>x.at>now)));
}
function remindDialog(c){
  const values=flag("reminders",{}),old=values[c.id];
  edit("Erinnerung · "+keyOf(c),`<p>${esc(c.title)}</p><label>Erinnern am<input type="datetime-local" value="${localDate(old||Date.now()+3600e3,true)}" id="alertTime" required></label>
    ${textField("Private Notiz","personalNote",flag("reminderNotes",{})[c.id]||"",2,'maxlength="400"')}
    <div class="row"><button id="snooze" type="button">In 15 Minuten</button><button id="nextDay" type="button">Morgen um 9 Uhr</button></div>
    <p class="note">${gate?.actor?"Wird für dein Konto beim Webdienst und in diesem Browserprofil gesichert.":"Nur in diesem Browserprofil sichtbar."} Bei geöffneter Seite erscheint der Hinweis bis zum Abschluss der Karte.</p>`,async()=>{
      const value=+new Date(textOf("alertTime"));if(!Number.isFinite(value)||value<=Date.now())throw Error("Wähle eine Zeit in der Zukunft.");
      const note=textOf("personalNote");
      if(gate?.actor)await gatewayCall("projects/"+P.id+"/reminders",{item:c.id,at:value,note});
      pref("reminderNotes",{...flag("reminderNotes",{}),[c.id]:note});
      pref("reminders",{...flag("reminders",{}),[c.id]:value});signal("alerts");render();
    },{left:old?action("forgetAlert","Entfernen",c.id,"danger"):""});
  click("snooze",()=>{$("alertTime").value=localDate(Date.now()+900000,true)});
  click("nextDay",()=>{$("alertTime").value=plusDay(day(),1)+"T09:00"});
}
function alertSetup(){
  const opts=flag("alerts",{}),can=typeof Notification==="function";
  edit("Hinweise",`<p class="note">Fälligkeiten erscheinen ab 8 Uhr im Postfach in deiner Profilzeitzone. Private Erinnerungen verwenden die Gerätezeit. Der Tab muss für Systemhinweise geöffnet sein.</p>
    ${checkField("Eigene Fälligkeiten anzeigen","sendDue",!opts.muteDue)}
    ${checkField("Kommentare, Erwähnungen und verfolgte Karten","sendActivity",!opts.muteActivity)}
    ${checkField("Auch im System anzeigen · ohne Kartentext","sendAlert",opts.send&&can,can?"":"disabled")}
    ${can?"":'<p class="note">Dieser Browser unterstützt keine Benachrichtigungen.</p>'}`,async()=>{
    const send=$("sendAlert").checked;
    if(send&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error("Die Benachrichtigungen sind gesperrt. Deaktiviere die Systemoption oder ändere die Browserfreigabe.");
    pref("alerts",{send,muteDue:!$("sendDue").checked,muteActivity:!$("sendActivity").checked});render();
  });
}
function startReminders(){
  seenReminders=Date.now();
  setInterval(()=>{
    if(!P)return;
    const now=Date.now(),list=alertRows().filter(v=>v.at<=now),announced=flag("notified",[]);
    const more=list.filter(v=>!announced.includes(v.id)&&!flag("read",[]).includes(v.id));
    if(more.length){
      if(more.some(x=>x.at>seenReminders))toast("Neue Hinweise im Postfach.");
      if(flag("alerts",{}).send&&globalThis.Notification?.permission==="granted"){
        try{new Notification("scrumpro",{body:"Du hast neue Hinweise im Postfach.",tag:"scrumpro-"+P.id})}catch{}
      }
      pref("notified",[...new Set([...more.map(x=>x.id),...announced])].slice(0,1000));
    }
    seenReminders=now;indicator();
    if(route==="inbox"&&!$("allNoticesSP")?.contains(document.activeElement))showInbox();
    if(day()!==latestDay){latestDay=day();render()}
  },30000);
}

function openBackup(){
  modal("Sichern und importieren",`<section class="stack tight">
    <h3>${esc(P.meta.title)}</h3><p class="note">Projekt mit allen Karten, Kommentaren, Zeiten, Anhängen und Verlauf. Zugriffscodes, persönliche Einstellungen und Zugangsdaten sind ausgenommen. Sicherungen vertraulich behandeln.</p>
    <div class="row">${action("exportBackup","Projekt als ZIP","","primary")}${action("exportDoc","Projekt als JSON")}</div>
    ${myArea()&&storeOK?'<div class="well stack"><label>Projekt als neue Kopie öffnen<input type="file" id="openBundle" accept=".zip,.json"></label><p class="note">Es wird kein Projekt überschrieben. Du übernimmst die Leitung der lokalen Kopie.</p>'+action("restoreProject","Frühere Stände ansehen")+'</div>':""}
    <p role="status" id="fileStatus"></p></section>
    <section class="stack tight"><h3>Datenaustausch</h3>
      <div class="row">${action("allCSV","Alle Karten als CSV")}${action("historyCsv","Verlauf als CSV")}${action("calendarExport","Boardkalender laden")}</div>
      ${writeOK()?'<label>Karten aus CSV oder TSV ergänzen<input type="file" id="importTab" accept=".csv,.tsv,.txt"></label><p class="note">Titel als erste Spalte oder Kopfzeile mit Titel, Beschreibung, Typ, Punkte, Stunden, Fällig, Priorität und Kriterien. Die Vorschau zeigt die Zuordnung.</p>':""}
    </section>
    <details><summary>Speicher auf diesem Gerät</summary>
      <div class="stack" id="persistInfo"><p class="note">Bestätigte lokale Änderungen werden als Projektstand gesichert. Ein Browser kann Daten bei Platzmangel verwerfen.</p>
      <p class="note" id="spaceNote"></p>${navigator.storage?.persist?action("persist","Dauerhaften Speicher anfragen"):""}</div></details>`,{view:"backup"});
  if($("openBundle"))on("openBundle","change",e=>actSafely(()=>readBundle(e.target.files[0])));
  if($("importTab"))on("importTab","change",e=>actSafely(()=>readDelimited(e.target.files[0])));
  storageNote();
}
async function storageNote(){
  try{
    const size=await navigator.storage?.estimate?.(),saved=await navigator.storage?.persisted?.();
    say("spaceNote",(size?sizeOf(size.usage)+" von "+sizeOf(size.quota)+" für diese Webadresse. ":"")+(saved?"Dauerhafter Speicher aktiv.":"Sichere wichtige Projekte als Datei."));
  }catch{}
}
async function exportBackup(json=false){
  const doc=P,files=Object.create(null),unique=new Map(doc.files.map(f=>[f.digest,f]));
  const total=[...unique.values()].reduce((s,f)=>s+f.size,0);
  if(total>220e6)throw Error("Über 220 MB. Bitte große Dateien einzeln sichern.");
  for(const [key,f] of unique){
    if(P.id!==doc.id)throw Error("Projekt gewechselt. Kein Export erstellt.");
    say("fileStatus","Anhang wird geprüft · "+f.title);
    const bytes=await fileData(f);
    if(json===true)files[key]=pack64(bytes);else files["files/"+key]=[bytes,{level:0}];
  }
  const name=doc.meta.code+"-"+day()+"-v"+doc.rev;
  if(json===true)exportJSON({format:"scrumpro-1",project:doc,files},name);
  else{
    files["project.json"]=fflate.strToU8(JSON.stringify({format:"scrumpro-1",project:doc}));
    download(fflate.zipSync(files,{level:3}),name+".zip","application/zip");
  }
  say("fileStatus","Projekt und "+unique.size+" Anhänge geprüft und ausgegeben.");
}
async function readBundle(file){
  if(!file)return;
  if(file.size>350e6)throw Error("Datei ist zu groß.");
  let data,parts={};
  if(/\.zip$/i.test(file.name)){
    let limit=260e6,n=0;
    const records=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:r=>{
      if(!/^(project\.json|files\/[a-f0-9]{64})$/.test(r.name))return false;
      if((limit-=r.originalSize)<0||++n>10000||r.originalSize>(r.name==="project.json"?40e6:16e6))throw Error("Sicherung überschreitet das Größenlimit.");return true;
    }});
    if(!records["project.json"])throw Error("Kein Projekt in dieser ZIP-Datei.");
    data=JSON.parse(fflate.strFromU8(records["project.json"]));parts=records;
  }else data=JSON.parse(await file.text());
  if(data?.format!=="scrumpro-1")throw Error("Keine passende Projektdatei.");
  const src=D.checked(data.project),checked=new Map();
  for(const v of src.files){
    const bytes=parts["files/"+v.digest]||(data.files?.[v.digest]&&unpack64(data.files[v.digest]));
    if(!bytes||bytes.length!==v.size||await digestBytes(bytes)!==v.digest)throw Error("Anhang fehlt oder wurde verändert · "+v.title);
    checked.set(v.digest,bytes);
  }
  return importProjectCopy(src,checked);
}
async function importProjectCopy(src,files=new Map(),restored=false){
  if(!myArea()||!storeOK)throw Error("Lokale Projektansicht erforderlich.");
  const dest=structuredClone(src),tag=restored?"Stand "+src.rev:"Import";
  for(const m of dest.members)if(m.role==="owner")m.role="admin";
  let owner=D.get(dest,"members",profile.id);
  if(!owner){owner={id:profile.id,tone:"indigo",author:profile.id,created:Date.now(),changed:Date.now()};dest.members.push(owner)}
  Object.assign(owner,{role:"owner",archived:false,name:profile.name});
  Object.assign(dest.meta,{id:uid(),title:clip(src.meta.title+" · "+tag,100),visibility:"private",closed:false,template:false});
  dest.id=dest.meta.id;dest.changed=Date.now();dest.requests=[];dest.rev++;
  dest.history.unshift({id:uid(),at:dest.changed,by:profile.id,name:profile.name,area:"meta",target:dest.id,summary:tag+" als eigenständige Kopie übernommen",rev:dest.rev});
  D.checked(dest);
  edit("Kopie anlegen",`<p>${src.items.length} Karten und Aufgaben · ${src.files.length} Anhänge · ${src.comments.length} Kommentare.</p>
    ${lineField("Projekttitel","copyTitle",dest.meta.title,'required maxlength="100"')}
    ${selectField("Arbeitsbereich","copySpace",spaces.map(s=>[s.id,(orgs.find(o=>o.id===s.org)?.name||"")+" / "+s.name]),projectRow()?.space)}
    <p class="note">Diese Version bleibt privat auf diesem Gerät. Es werden keine bestehenden Projekte, Verbindungen und Rechte ersetzt.</p>`,async()=>{
    dest.meta.title=textOf("copyTitle");await persistProject(dest,textOf("copySpace"),{},files);await changeProject(dest.id);toast("Kopie geöffnet.");
  },{cta:"Als Kopie öffnen"});
}
async function snapshots(){
  const target=P.id,keys=(await scanKeys("old:"+target+":")).reverse(),reads=await Promise.all(keys.map(readKey));
  if(P.id!==target)return;
  modal("Frühere Stände",`<section id="projectSnapshots"><p>Die letzten 32 Änderungen dieses Geräts. Öffne einen Stand als separate Kopie. Die aktuelle Fassung bleibt unverändert.</p>
    ${reads.map((s,i)=>'<div class="rowItem"><div class="fill"><b>Stand '+s.rev+' · '+dateText(s.changed)+'</b><p class="note">'+esc(s.history[0]?.summary)+'</p></div><button data-restore="'+i+'">Kopie öffnen</button></div>').join("")||'<p class="note">Noch keine früheren Stände.</p>'}
    ${action("data","Zurück")}</section>`);
  delegate("projectSnapshots","restore",i=>actSafely(async()=>{
    const source=reads[+i];for(const f of source.files)await fileData(f);
    await importProjectCopy(source,new Map(),true);
  }));
}
function exportCards(rows=P.items){
  const data=[["Titel","Beschreibung","Typ","Punkte","Stunden","Fällig","Priorität","Kriterien","Nummer","Board","Spalte","Bereich","Sprint","Release","Zuständig","Labels","Blockiert","Hauptkarte","Archiv","Kommentare","Verweise"],
   ...rows.map(c=>[c.title,c.desc,E.kinds[c.kind],c.points,c.estimate,c.due,E.priority[c.priority],c.criteria,keyOf(c),obj("boards",c.board)?.title,col(c).title,obj("buckets",c.bucket)?.title,
     obj("sprints",c.sprint)?.title,obj("releases",c.release)?.title,c.owners.map(id=>person(id)).join(", "),c.labels.map(id=>obj("labels",id).title).join(", "),
     c.blocked,c.parent?keyOf(getItem(c.parent)):"",c.archived?"ja":"",P.comments.filter(t=>t.item===c.id).length,c.links.map(e=>e.url).join("\n")])];
  download(csv(data),P.meta.code+"-Karten.csv","text/csv;charset=utf-8");
}
function readRows(data){
  const src=data.replace(/^\uFEFF/,""),line=src.split(/\r?\n/)[0],sep=[";","\t",","].sort((a,b)=>line.split(b).length-line.split(a).length)[0];
  const rows=[];let row=[],value="",quote=false;
  for(let i=0;i<src.length;i++){
    const ch=src[i];
    if(ch==='"'&&(quote||!value)){
      if(quote&&src[i+1]==='"'){value+='"';i++}else quote=!quote;
    }else if(!quote&&ch===sep){row.push(value);value=""}
    else if(!quote&&/[\n\r]/.test(ch)){
      row.push(value);value="";if(row.some(s=>s.trim()))rows.push(row);row=[];
      if(ch==="\r"&&src[i+1]==="\n")i++;
    }else value+=ch;
  }
  if(quote)throw Error("Eine Anführungsmarke ist offen.");
  row.push(value);if(row.some(s=>s.trim()))rows.push(row);
  return rows;
}
async function readDelimited(file){
  if(!file)return;
  if(file.size>5000000)throw Error("CSV-Datei zu groß. Bitte in Teile bis 5 MB aufteilen.");
  const rows=readRows(await file.text());if(!rows.length)throw Error("Es sind keine Datensätze vorhanden.");
  const header=rows[0].map(t=>fold(t.trim())),head=header.some(x=>["titel","title","name"].includes(x));
  if(head)rows.shift();if(!rows.length||rows.length>2800)throw Error("1 bis 2.800 Karten pro Import möglich.");
  const col=(row,n,...aliases)=>(row[head?header.findIndex(k=>aliases.includes(k)):n]||"").replace(/^'(?=\s*[=+\-@])/,"");
  const key=(dict,s,d)=>Object.keys(dict).find(k=>fold(dict[k])===fold(s)||k===s)||d;
  const parsed=rows.map((r,i)=>{
    const title=col(r,0,"titel","title","name");
    if(!title.trim()||title.length>220)throw Error("Titel in Datensatz "+(i+1)+" ist leer oder zu lang.");
    return D.baseItem(P,title,{board:pickBoard,desc:col(r,1,"beschreibung","description"),kind:key(E.kinds,col(r,2,"typ","type"),"story"),
      points:Number(col(r,3,"punkte","points").replace(",",".")),estimate:Number(col(r,4,"stunden","hours").replace(",",".")),
      due:col(r,5,"fallig","due","due date"),priority:key(E.priority,col(r,6,"prioritat","priority"),"none"),criteria:col(r,7,"kriterien","criteria"),order:Date.now()+i});
  });
  const steps=parsed.map(c=>add("items",c));D.apply(P,txRequest(steps),me);
  edit("CSV übernehmen",`<p>${parsed.length} neue Karten im Backlog von ${esc(obj("boards",pickBoard).title)}. Die Vorschau zeigt die ersten acht Zeilen. Zusätzliche Spalten werden ignoriert. Für vollständige Projekte die Projektsicherung verwenden.</p>
    ${tableGrid(["Titel","Typ","Punkte","Stunden","Fällig"],parsed.slice(0,8).map(c=>[c.title,E.kinds[c.kind],c.points,c.estimate,c.due]))}`,()=>commit(steps),{cta:"Als Karten anlegen",wide:true,after:()=>go("backlog")});
}
async function handleOffice(act,id){
  switch(act){
    case "data":return openBackup();
    case "profile":return profileDialog();
    case "projectSettings":return projectSettings();
    case "closeProject":{
      if(await askConfirm(P.meta.closed?"Projekt reaktivieren?":"Projekt archivieren?",P.meta.closed?"Bearbeitung wieder ermöglichen.":"Karten und Anhänge bleiben im Projektarchiv lesbar.","Bestätigen",!P.meta.closed))await commit(patch("meta",P.meta,{closed:!P.meta.closed}),{unarchive:true});
      return;
    }
    case "place":return placeProject(id);
    case "star":await alterCatalog(cat=>{const r=cat.projects.find(e=>e.id===id);r.star=!r.star});return projects();
    case "changeSpace":return workspaceForm(spaces.find(s=>s.id===id));
    case "alertSetup":return alertSetup();
    case "remind":return remindDialog(getItem(id));
    case "forgetAlert":{
      if(gate?.actor)await gatewayCall("projects/"+P.id+"/reminders",{item:id,at:0});
      const notes=flag("reminderNotes",{});delete notes[id];pref("reminderNotes",notes);
      const reminders=flag("reminders",{});delete reminders[id];pref("reminders",reminders);dismiss();signal("alerts");return render();
    }
    case "readAll":pref("read",[...new Set([...flag("read",[]),...alertRows().filter(v=>v.at<=Date.now()).map(x=>x.id)])].slice(-1500));signal("alerts");indicator();return showInbox();
    case "alertCard":case "readMark":{
      const before=flag("read",[]),read=before.includes(id)&&act==="readMark"?before.filter(k=>k!==id):Array.from(new Set([...before,id]));
      pref("read",read);signal("alerts");indicator();showInbox();
      if(act==="alertCard"){const r=alertRows().find(v=>v.id===id);if(r)details(getItem(r.item))}
      return;
    }
    case "crossCard":{const [key,card]=id.split(".");if(key!==P.id){if(gate?.actor){await loadCloud(key);go("mine")}else await changeProject(key,"mine")}if(key===P.id)details(getItem(card));return}
    case "viewFile":return previewFile(obj("files",id));
    case "saveFile":{const f=obj("files",id);return download(await fileData(f),f.title,"application/octet-stream")}
    case "removeFile":{
      const f=obj("files",id),back=$("fileBack");
      if(!back||!await askConfirm("Anhang entfernen?",f.title+" bleibt in früheren Projektständen erhalten."))return;
      if(await commit(drop("files",f))&&box.open&&back.isConnected)details(getItem(f.item),"files");
      return;
    }
    case "exportBackup":case "exportDoc":return exportBackup(act==="exportDoc");
    case "restoreProject":return snapshots();
    case "allCSV":return exportCards();
    case "reportCSV":return exportCards(reportSet().items);
    case "timesCSV":return download(csv([["Tag","Person","Karte","Minuten","Notiz"],...reportSet().times.map(t=>[t.day,person(t.owner),keyOf(getItem(t.item)),t.minutes,t.text])]),P.meta.code+"-Zeiten.csv","text/csv");
    case "historyCsv":return download(csv([["Stand","Zeit","Person","Bereich","Beschreibung"],...P.history.map(v=>[v.rev,new Date(v.at).toISOString(),v.name,D.names[v.area],v.summary])]),P.meta.code+"-Verlauf.csv","text/csv");
    case "burnCSV":return download(csv([["Tag","Frei","Ideal","Umfang","Rest","Erreicht","Prognose"],...burnRows(obj("sprints",id)).map(r=>[r.date,r.rest?"ja":"",r.ideal,r.scope,r.remaining,r.earned,r.forecast])]),P.meta.code+"-Burndown.csv","text/csv");
    case "moreHistory":activityPage++;return render();
    case "openPrint":return window.print();
    case "zoomGraph":graphZoom=num(graphZoom+Number(id)*.2,.9,1.8);return drawNetwork();
    case "persist":{const keep=await navigator.storage.persist();await storageNote();toast(keep?"Dauerhafter Speicher aktiv.":"Keine dauerhafte Zusage des Browsers.");return}
    default:return false;
  }
}
