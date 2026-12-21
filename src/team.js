let roomStatus="",roomPrior=null,projectSession="",lastPing=0;
const online=()=>!!localMeet;
const pendingWrites=new Map(),resumes=new Map();
function teamView(){
  const living=P.members.filter(p=>!p.archived),past=P.members.filter(p=>p.archived);
  const rows=list=>list.map(x=>{
    const assigned=D.activeItems(P).filter(c=>c.owners.includes(x.id)),open=assigned.filter(c=>!done(c));
    return `<div class="rowItem">${avatar(x.id)}
      <div class="fill"><b>${esc(x.name)}${x.id===me?" · Du":""}</b>
      <p class="note">${E.roles[x.role]} · ${open.length} offen · ${assigned.length} zugeordnet</p></div>
      ${!x.archived?action("mineOf","Karten",x.id):""}
      ${manager()&&(role()==="owner"||!["admin","owner"].includes(x.role))?miniButton("memberEdit","Bearbeiten · "+distinguish(P.members,x),x.id,"edit"):""}</div>`;
  }).join("");
  return `<div class="stack"><div id="roomView" class="panel stack"></div>
    <section class="panel stack tight"><div class="line"><h2>Projektmitglieder · ${living.length}</h2>
      ${manager()?action("memberEdit","+ Person","","primary"):""}</div>
    <p class="note">Lokale Personen lassen sich Karten zuordnen. In einem Live-Raum vergibt die Leitung den Zugang bei jeder ersten Anfrage. Permanente Einladungen gehören zum eigenen Webdienst.</p>
    ${rows(living)}${past.length?"<details><summary>Frühere Mitglieder</summary>"+rows(past)+"</details>":""}</section>
    <section class="panel stack"><h2>Rechte</h2>${tableGrid(["Rolle","Zugriff"],[
      ["Lesen","Projekt inklusive Verlauf, Kommentare und Anhänge einsehen."],["Mitglied","Arbeiten planen, bearbeiten und kommentieren. Eigene Zeiten erfassen."],
      ["Verwaltung","Zusätzlich Boards, Team, Regeln und Projekteinstellungen verwalten."],["Leitung","Zusätzlich Verwaltung ernennen und Projekt online freigeben."]])}</section></div>`;
}
function memberEdit(row){
  const director=role()==="owner";
  if(!manager()||!director&&["owner","admin"].includes(row?.role))return toast("Die Leitung verwaltet diese Rolle.");
  const ranks=Object.entries(E.roles).filter(([k])=>k!=="owner"&&(k!=="admin"||director));
  const suggested=row?.name||"";
  const list=orgs.find(o=>o.id===spaces.find(s=>s.id===projectRow()?.space)?.org)?.people||[];
  edit(row?"Person bearbeiten":"Person hinzufügen",`
    ${lineField("Anzeigename","newName",suggested,'required maxlength="64" list="suggestedPeople"')}<datalist id="suggestedPeople">${list.map(v=>'<option value="'+esc(v.name||v)+'"></option>').join("")}</datalist>
    ${row?.role==="owner"?"":selectField("Rolle","newRole",ranks,row?.role||"editor")}
    ${selectField("Farbe","memberTone",Object.entries(E.colors),row?.tone||"mint")}
    <p class="note">Frühere Zuordnungen und der Verlauf bleiben beim Deaktivieren bestehen. Die Person verliert den Zugriff auf neue Stände.</p>`,
  async()=>{
    const draft={name:textOf("newName"),tone:textOf("memberTone")};
    if(row?.role!=="owner")draft.role=textOf("newRole");
    if(!row)draft.archived=false;
    if(P.members.some(m=>!m.archived&&m.id!==row?.id&&fold(m.name)===fold(draft.name)))throw Error("Name bereits vorhanden. Ergänze zur Unterscheidung einen Zusatz.");
    return commit(row?patch("members",row,draft):add("members",draft));
  },{left:row&&row.role!=="owner"?action("memberToggle",row.archived?"Reaktivieren":"Deaktivieren",row.id,row.archived?"":"danger"):""});
}
function renderOnline(){
  if(!P)return;
  show("connectionBar",!!localMeet||!!gate);
  if(gate)say("netIndicator",gate.online?"Webprojekt · "+gate.name:"Verbindung wird wiederhergestellt");
  const room=localMeet,host=room?.host;
  if(room)say("netIndicator",roomStatus);
  const requests=host?[...room.waiting]:[];
  show("requests",requests.length>0);
  html("requests",requests.map(p=>`<div class="row"><b class="fill">${esc(p.name)} bittet um Zugang.</b>${action("admit","Zugang prüfen",p.key,"primary")}${action("deny","Ablehnen",p.key)}</div>`).join(""));
  if(!$("roomView"))return;
  html("roomView",`<h2>${gate?"Webprojekt":room?host?"Dein Teamraum":"Online im Team":"Zusammenarbeiten"}</h2>
    <p class="note">${esc(gate?"Dauerhafte Freigabe über den konfigurierten Webdienst.":room?roomStatus:"Teile das Projekt mit anderen Browsern. Dieses Gerät verwaltet alle bestätigten Änderungen.")}</p>
    <div class="row">${action("teamPanel",gate?"Kontoverwaltung":room?"Raum verwalten":"Einladen oder beitreten","","primary")}${!room&&!gate?action("cloud","Eigener Webdienst"):""}</div>
    ${host?connectedList():""}`);
}
function connectedList(){
  return [...(localMeet?.peers||[])].map(p=>'<div class="line">'+tag(person(p.key),"mint")+action("kick","Zugang beenden",p.key)+'</div>').join("")||'<p class="note">Keine anderen Personen verbunden.</p>';
}
function roomLink(){
  if(!localMeet?.code)return toast("Der Raum wartet noch auf Verbindung.");
  shareRoom(localMeet.code,{title:"Team einladen",intro:"Lade persön­lich ein. Die Leitung entscheidet vor dem Beitritt, wer das gesamte Projekt sehen und bearbeiten darf.",also:'<div class="row">'+action("teamPanel","Zur Raumverwaltung")+'</div>'});
}
function teamPanel(prefill=""){
  if(typeof prefill!=="string")prefill="";
  if(gate)return accountPanel();
  const room=localMeet;
  if(room){
    const showPanel=`<p id="meetingStatus" class="notice" role="status">${esc(roomStatus)}</p>
      ${room.host?'<p>Vor der Freigabe erhalten Gäste keine Projektinhalte. Der Raum bleibt geöffnet, solange dieser Tab aktiv ist.</p><div id="roomPersons">'+connectedList()+'</div>':'<p>Bestätigte Änderungen werden bei der Leitung gespeichert. Nach einer Unterbrechung wird die Verbindung erneut versucht.</p>'}
      <div class="row">${room.host&&room.code?action("roomLink","Einladungslink","","primary"):""}
      ${room.ready?"":action("retryRoom","Erneut versuchen")}${action("leaveRoom",room.host?"Raum beenden":"Verlassen","","danger")}</div>`;
    modal(room.host?"Raum verwalten":"Teamraum",showPanel,{view:"teamroom"});return;
  }
  const eligible=storeOK&&role()==="owner"&&!P.meta.closed,join=!!prefill||!eligible;
  const hosts=eligible?'<button id="hostProject" class="primary" type="button">Teamraum öffnen</button>':'<p class="note">Nur die Leitung kann ein aktives, lokal gesichertes Projekt freigeben.</p>';
  modal("Zusammenarbeiten",`<p>${esc(P.meta.title)} · ${P.items.length} Karten und Aufgaben. Der gesamte Verlauf, Texte und Anhänge sind im Raum für zugelassene Personen sichtbar.</p>
    ${join?"":hosts}
    <details ${join?"open":""} id="joinSection"><summary>Raum beitreten</summary><div class="stack">
      ${lineField("Dein Anzeigename","attendee",profile.name==="Ich"?"":profile.name,'maxlength="48" autocomplete="nickname"')}
      ${lineField("Raumcode oder Einladung","teamCode",prefill,'autocomplete="off" spellcheck="false"')}
      <button id="joinProject" class="primary">Zugang anfragen</button></div></details>
    ${join?hosts:""}
    ${routePanel()}<p class="note">Beim Start wird der Vermittlungsdienst kontaktiert. Die direkte Sitzung benötigt eine erreichbare Leitung. Nur mit vertrauten Personen teilen.</p>
    ${action("cloud","Dauerhafte Einladung über eigenen Webdienst")}`);
  if($("hostProject"))click("hostProject",()=>actSafely(()=>startMeeting(true)));
  click("joinProject",()=>actSafely(()=>startMeeting(false)));
  if(join&&$("relayLabel"))show("relayLabel",eligible);
}
function callbackStatus(text){
  roomStatus=text;
  if(box.open&&box.dataset.view==="teamroom")say("meetingStatus",text);
  renderOnline();
}
function resetWaiters(){
  for(const [,r] of pendingWrites)r.reject(Error("Keine Quittung erhalten. Prüfe den aktuellen Stand. Der Entwurf bleibt offen."));
  for(const [,r] of fileWait)r.no(Error("Verbindung unterbrochen."));
}
function takeGuest(p,v){
  const next=D.checked(v);
  if(!D.get(next,"members",p.key)||next.id!==projectSession&&projectSession)throw Error("Der Raum hat das Projekt gewechselt.");
  if(!projectSession){
    roomPrior={id:P.id,route,project:P};projectSession=next.id;
    P=next;me=p.key;pickBoard=P.boards[0].id;resetChoice();route="board";dismiss();
  }else if(me!==p.key)throw Error("Der neue Zugang stimmt nicht mit dem vorherigen überein.");
  if(next.rev>=P.rev)adopt(next,true);
  callbackStatus("Verbunden · "+person(me)+" · "+E.roles[role()]);
}
function startMeeting(host){
  if(gate||localMeet)return;
  if(host&&(!myArea()||!storeOK||role()!=="owner"))throw Error("Nur die Projektleitung kann freigeben.");
  const name=host?person(me):textOf("attendee");
  if(!name||name==="Ich"&&!host)throw Error("Bitte deinen Namen eintragen.");
  const settings=readRoute(host,host?network.newCode():textOf("teamCode"));
  if(host&&JSON.stringify(P).length>8400000)throw Error("Dieses Projekt ist zu groß für den Live-Raum. Nutze den Webdienst oder den Projektexport.");
  roomPrior=null;projectSession="";resumes.clear();dismiss();
  const r=new Room({...settings,name,limit:16},{
    ready:()=>{callbackStatus("Raum geöffnet · 0 Gäste");if(box.dataset.view==="teamroom"&&box.open)roomLink()},
    status:callbackStatus,
    request:p=>{
      const id=resumes.get(p.token),m=id&&member(id);
      if(m&&!m.archived&&!["admin","owner"].includes(m.role)&&![...r.peers].some(x=>x.key===id))r.accept(p,D.visibleCopy(P),id);
      else{renderOnline();if(box.open&&["share","teamroom"].includes(box.dataset.view))requestEntry(p.key)}
    },
    accept:(p,value)=>{
      if(host){
        if(box.dataset.view==="approval")dismiss();
        callbackStatus("Raum geöffnet · "+r.peers.size+" verbunden");
        if(box.dataset.view==="teamroom"&&box.open)teamPanel();
      }else try{takeGuest(p,value)}catch(err){endMeeting(safeError(err))}
    },
    changed:renderOnline,
    data:async(p,x)=>{
      try{
        if(!r.peers.has(p))return;
        if(host&&member(p.key)?.archived)return r.deny(p,"Zugang beendet.");
        if(String(x.op).startsWith("file"))return await fileMessage(p,x);
        if(host&&x.op==="batch"){
          const batch=x.batch;
          if(!validId(batch?.id)||!Array.isArray(batch.ops)||batch.ops.length>1000)return;
          for(const op of batch.ops){
            if(op.area==="files"&&op.op==="add"){
              const bytes=p.staged?.get(op.data?.digest);
              if(!bytes||op.data.size!==bytes.length)throw Error("Die Datei kam nicht vollständig an.");
              await writeKey(payloadKey(op.data.digest),bytes);p.staged.delete(op.data.digest);
            }
            if(op.area==="files"&&op.op==="set"&&Object.keys(op.data||{}).some(k=>k!=="summary"))throw Error("Dateien können nur ersetzt werden.");
          }
          if(!p.accepted||r!==localMeet)return;
          await commit([],{batch,actor:p.key,strict:true});
          p.send({op:"saved",id:batch.id,state:D.visibleCopy(P)});
        }else if(!host&&x.op==="state")takeGuest(p,x.state);
        else if(!host&&["saved","failure"].includes(x.op)){
          const wait=pendingWrites.get(x.id);if(!wait)return;
          if(x.op==="failure")wait.reject(Object.assign(Error(clean(x.message,350)),{conflict:x.conflict}));
          else{const past=P;takeGuest(p,x.state);wait.resolve({past,next:P})}
        }
      }catch(e){
        if(!host){if(x.id&&fileWait.has(x.id))fileWait.get(x.id).no(e);else toast(safeError(e));return}
        p.send({op:x.op==="batch"?"failure":"fileError",id:x.batch?.id||x.id,message:safeError(e),conflict:e.conflict});
      }
    },
    drop:p=>{
      if(!host)resetWaiters();
      else if(!r.disabled)callbackStatus("Raum geöffnet · "+r.peers.size+" verbunden");
    },
    retry:()=>{if(box.open&&box.dataset.view==="teamroom")teamPanel()},
    ended:reason=>{if(localMeet===r)endMeeting(reason)}
  });
  localMeet=r;roomStatus="Verbindung wird vorbereitet …";renderOnline();teamPanel();r.start();
}
function requestEntry(id){
  const room=localMeet,p=[...room?.waiting||[]].find(a=>a.key===id);
  if(!p)return toast("Die Anfrage ist nicht mehr offen.");
  const users=P.members.filter(m=>!m.archived&&["editor","viewer"].includes(m.role)&&![...room.peers].some(p=>p.key===m.id));
  const names=users.map(m=>[m.id,m.name+" · "+E.roles[m.role]]);
  modal("Zugang für "+p.name,`<p>Bestätige die Person über einen vertrauten Weg. Ein Anzeigename allein belegt keine Identität. Auch ein Lesezugang sieht alle Projektdaten.</p>
    ${selectField("Person im Projekt","attachMember",[["editor","Neu · Mitglied"],["viewer","Neu · Lesen"],...names],"viewer")}
    <div class="row">${action("deny","Ablehnen",id,"danger")}${action("grant","Zulassen",id,"primary")}</div>`,{view:"approval"});
}
async function approveEntry(id){
  const room=localMeet,p=[...room.waiting].find(t=>t.key===id);
  if(!room.host||!p)throw Error("Die Anfrage ist abgelaufen.");
  let target=textOf("attachMember");
  if(["editor","viewer"].includes(target)){
    if(P.members.some(m=>!m.archived&&fold(m.name)===fold(p.name)))throw Error("Wähle die vorhandene Person oder bitte um einen eindeutigen Namen.");
    const op=add("members",{name:p.name,role:target,tone:"mint",archived:false});if(!await commit(op))return;
    target=op.id;
  }
  if(!member(target)||member(target).archived||!["viewer","editor"].includes(role(P,target))||[...room.peers].some(t=>t.key===target))throw Error("Rolle ist nicht frei.");
  resumes.set(p.token,target);room.accept(p,D.visibleCopy(P),target);
}
function sendSnapshot(){
  if(!localMeet?.host)return;
  const copy=D.visibleCopy(P);
  for(const p of localMeet.peers){
    const entry=member(p.key);
    if(!entry||entry.archived||P.meta.closed){
      resumes.delete(p.token);localMeet.deny(p,"Sitzung beendet.");continue;
    }
    if(!p.send({op:"state",state:copy})){p.close();toast("Änderung gesichert, aber die Übertragung ist zu groß. Sichere eine Projektdatei.")}
  }
}
function sendBatch(batch){
  const room=localMeet;
  return new Promise((ok,no)=>{
    if(!room?.ready||!room.send({op:"batch",batch}))return no(Error("Die Leitung ist nicht verbunden."));
    const finish=fn=>v=>{clearTimeout(timer);pendingWrites.delete(batch.id);fn(v)};
    const timer=setTimeout(()=>pendingWrites.get(batch.id)?.reject(Error("Keine Bestätigung. Prüfe den Stand vor einem weiteren Versuch.")),30000);
    pendingWrites.set(batch.id,{resolve:finish(ok),reject:finish(no)});
  });
}
async function endMeeting(reason=""){
  const room=localMeet;if(!room)return;
  room.stop(room.host?"Die Leitung hat den Raum beendet.":"");localMeet=null;
  resetWaiters();dismiss();resumes.clear();projectSession="";
  if(roomPrior){
    const prior=roomPrior;roomPrior=null;
    // Restore the in-memory draft even when persisting this tab was unavailable.
    P=prior.project;me=profile.id;initialPrefs();resetChoice();route=prior.route;
    if(storeOK&&await docLocal(prior.id).catch(()=>null))await changeProject(prior.id,prior.route);
  }
  render();renderOnline();toast(reason||"Raum verlassen.");
}
async function handleTeam(act,id){
  const p=localMeet&&[...localMeet.peers,...localMeet.waiting].find(p=>p.key===id);
  switch(act){
    case "memberEdit":return memberEdit(member(id));
    case "memberToggle":{
      const row=member(id);
      if(await askConfirm(row.archived?"Person aktivieren?":"Zugang beenden?",row.name+" · Vorhandene Zuordnungen und Beiträge bleiben erhalten.",row.archived?"Aktivieren":"Deaktivieren",!row.archived)&&await commit(patch("members",row,{archived:!row.archived})))dismiss();return;
    }
    case "mineOf":pickSprint="*";go("board");filter.owner=id;return render();
    case "teamPanel":return teamPanel();
    case "roomLink":return roomLink();
    case "retryRoom":localMeet.retry();return;
    case "admit":return requestEntry(id);
    case "grant":return approveEntry(id);
    case "deny":if(p)localMeet.deny(p);dismiss();return renderOnline();
    case "kick":if(p&&await askConfirm("Verbindung trennen?",p.name+" kann erst nach erneuter Freigabe beitreten.","Trennen")){resumes.delete(p.token);localMeet.deny(p);if(box.open)teamPanel()}return;
    case "leaveRoom":if(await askConfirm("Live-Sitzung beenden?",localMeet.host?"Alle Gäste werden getrennt. Das Projekt bleibt hier gespeichert.":"Du kehrst zu deinem lokalen Projekt zurück.","Beenden"))await endMeeting();return;
    default:return false;
  }
}
