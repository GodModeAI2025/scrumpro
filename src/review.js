let retroScope="",updateScope="",ruleView="enabled";
const retroLabels={bright:"Das lief gut",learn:"Das lernen wir",next:"Das ändern wir"};
const retroColor={bright:"mint",learn:"amber",next:"blue"};
function retroView(){
  if(!obj("sprints",retroScope))retroScope="";
  const scoped=P.retro.filter(r=>r.sprint===retroScope);
  return `<div class="stack"><div class="line">${selectField("Rückblick","selectRetro",choices(P.sprints,"Projektweit"),retroScope)}
    ${action("retroCsv","Beiträge als CSV")}</div>
    <p class="note">Sammelt Beobachtungen, stimmt darüber ab und übernehmt Maßnahmen ins Backlog. Jede Person hat je Beitrag eine offene Stimme.</p>
    <div class="boards">${Object.entries(retroLabels).map(([k,title])=>`<section class="column stack">
      <div class="line"><h2>${title}</h2>${tag(scoped.filter(v=>v.mark===k).length,retroColor[k])}</div>
      ${writeOK()?action("retroAdd","+ Beitrag",k,"soft",'aria-label="Beitrag für '+title+'"'):""}
      ${scoped.filter(v=>v.mark===k).sort((a,b)=>b.votes.length-a.votes.length).map(r=>`<article class="card stack tight">
        <h3>${esc(r.title)}</h3>${md(r.body)}
        <p class="note">${esc(person(r.author))} · ${r.votes.length} ${r.votes.length===1?"Stimme":"Stimmen"}</p>
        ${badges(r.votes)}
        <div class="row">${writeOK()?action("retroVote",r.votes.includes(me)?"Stimme zurücknehmen":"Abstimmen",r.id,"soft",'aria-pressed="'+r.votes.includes(me)+'"'):""}
          ${writeOK()&&(r.author===me||manager())?miniButton("retroEdit","Bearbeiten · "+distinguish(P.retro,r),r.id,"edit"):""}</div>
        ${r.card?action("card",labelItem(getItem(r.card)),r.card,"bigLink"):writeOK()?action("retroAction","Maßnahme anlegen",r.id):""}</article>`).join("")}
    </section>`).join("")}</div></div>`;
}
function retroEdit(r,k){
  edit(r?"Beitrag bearbeiten":"Beitrag anlegen",`${lineField("Überschrift","retroTitle",r?.title||"",'required maxlength="220"')}
    ${selectField("Rubrik","retroMark",Object.entries(retroLabels),r?.mark||k)}
    ${textField("Beobachtung","retroBody",r?.body||"",4,'maxlength="5000"')}`,()=>{
      const data={title:textOf("retroTitle"),mark:textOf("retroMark"),body:textOf("retroBody")};
      return commit(r?patch("retro",r,data):add("retro",{...data,sprint:retroScope,votes:[],card:""}));
    },{left:r?action("retroRemove","Entfernen",r.id,"danger"):""});
}
function actionFromRetro(r){
  const card=D.baseItem(P,r.title,{board:obj("sprints",r.sprint)?.board||pickBoard,desc:r.body,kind:"action"});
  edit("Maßnahme übernehmen",lineField("Titel","measureTitle",r.title,'required maxlength="220"')+dateField("Fällig","measureDate")+
    selectField("Wer kümmert sich?","measureOwner",choices(P.members.filter(p=>!p.archived),"Noch offen"),me),()=>commit([
    add("items",{...card,title:textOf("measureTitle"),due:textOf("measureDate"),owners:[textOf("measureOwner")].filter(Boolean)}),patch("retro",r,{card:card.id})]),{after:()=>details(getItem(card.id))});
}
function updatesView(){
  const last=P.history.find(h=>h.area!=="updates"),today=day();
  const days=[...new Set(P.history.filter(h=>h.area!=="updates").map(h=>day(h.at)))];
  return `<div class="stack">
    <section class="panel stack"><div class="line"><h2>Tagesberichte</h2>${action("createUpdate","Stand heute","","primary")}</div>
      <p class="note">Zu jedem Tag mit Projektaktivität steht ein Bericht zur Verfügung. Beim Teilen eine Vorschau prüfen und die Empfänger wählen.</p>
      ${days.length?'<div class="row">'+days.slice(0,7).map(d=>action("dailyUpdate",d===today?"Heute · Änderungen":fmtDay(d,true),d)).join("")+'</div>':""}
      <div class="row">${dateField("Bericht für","updateDay",last?day(last.at):today)}${action("chooseUpdate","Anzeigen")}</div></section>
    <section class="panel stack"><h2>Sprintberichte</h2>${P.sprints.slice().reverse().map(s=>'<div class="line"><span>'+esc(s.title)+' · '+E.states[s.status]+'</span>'+action("createUpdate","Bericht öffnen",s.id)+'</div>').join("")||"<p>Noch kein Sprint.</p>"}</section>
    <section class="panel stack"><div class="line"><h2>Gespeicherte Berichte</h2>${writeOK()?action("manualUpdate","+ Nachricht"):""}</div>
    ${P.updates.slice().reverse().map(u=>`<div class="rowItem"><div class="fill">
      ${action("savedUpdate",u.title,u.id,"bigLink",named(distinguish(P.updates,u)))}<span class="note">${esc(person(u.author))} · ${dateText(u.created)}</span></div>
      ${writeOK()&&(manager()||u.author===me)?miniButton("manualUpdate","Bearbeiten · "+distinguish(P.updates,u),u.id,"edit"):""}</div>`).join("")||"<p>Keine Nachrichten.</p>"}</section></div>`;
}
function dailyText(date=day(),p=P){
  const changes=p.history.filter(h=>day(h.at)===date&&h.area!=="updates");
  if(!changes.length)return "";
  const active=D.primary(p),m=scopeMetrics(active,p),line=c=>"- "+labelItem(c,p)+" · "+(c.owners.map(id=>person(id,p)).join(", ")||"Unbesetzt")+(c.due?" · "+c.due:"");
  const needs=active.filter(c=>!done(c,p)&&(D.blocked(p,c)||c.due&&c.due<day()||!c.owners.length)),soon=active.filter(c=>!done(c,p)&&c.due&&c.due>=day()&&diffDay(day(),c.due)<=7);
  const items=rows=>rows.length?rows.slice(0,80).join("\n"):"Keine Einträge.";
  return clip(["## Änderungen am "+date,items(changes.map(h=>"- "+h.name+" · "+h.summary)),
    "## Stand bei Berichtserstellung",m.finished+" von "+m.total+" Karten fertig · "+fmtNum(m.earned)+" von "+fmtNum(m.points)+" SP · "+m.blocked+" blockiert.",
    "## Handlungsbedarf",items(needs.map(line)),"## In Arbeit",items(active.filter(c=>D.lane(p,c)==="doing").map(line)),
    "## Nächste sieben Tage",items(soon.sort((a,b)=>a.due.localeCompare(b.due)).map(line))].join("\n\n"),60000);
}
function sprintText(s,p=P){
  const closed=s.status==="closed",set=D.primary(p).filter(c=>c.sprint===s.id),data=D.sprintSummary(p,s.id);
  const ids=list=>list.map(id=>obj("items",id,p)).filter(Boolean);
  const complete=closed?ids(s.actual):set.filter(c=>done(c,p)),rest=closed?ids(s.carried):set.filter(c=>!done(c,p));
  const rows=list=>list.map(c=>"- "+labelItem(c,p)+" · "+fmtNum(c.points)+" SP · "+(obj("sprints",c.sprint,p)?.title||"Backlog")).join("\n")||"Keine.";
  return clip([sprintSpan(s)+" · "+E.states[s.status],s.goal,"## Ergebnis",fmtNum(closed?s.velocity:data.earned)+" SP geliefert · "+fmtNum(s.startScope)+" SP zu Beginn · "+workdays(s).length+" Arbeitstage",
    "## Abgeschlossen",rows(complete),closed?"## Übertragen · heutiges Ziel":"## Ausstehend",rows(rest),"## Burndown · Restpunkte",
    burnRows(s).filter(d=>d.remaining!=null).map(t=>t.date+" · "+fmtNum(t.remaining)).join("\n")].filter(Boolean).join("\n\n"),60000);
}
function updatePreview(id="",date=day(),stored=null){
  const s=obj("sprints",id),title=stored?.title||(s?"Sprintbericht · "+s.title:"Tagesbericht · "+date);
  const text=stored?.text||(s?sprintText(s):dailyText(date));
  if(!text)return toast("An diesem Tag gab es keine Projektaktivität.");
  const src={title,text,sprint:s?.id||""},out="# "+title+"\n\n"+text;
  modal(title,`<div class="row"><button id="copyUpdate">Kopieren</button><button id="loadUpdate">Markdown laden</button>
    ${!stored&&writeOK()?'<button id="saveUpdate" class="soft">Bearbeiten und sichern</button>':""}
    <button id="postUpdate">Teilen …</button></div>
    ${md(text)}${s?burndown(s).replace(/<div class="row"><button[^]*?<\/div>\s*<\/section>$/,"</section>"):""}`,{wide:true});
  click("copyUpdate",()=>copyText(out));click("loadUpdate",()=>download(out,title+".md","text/markdown"));
  if($("saveUpdate"))click("saveUpdate",()=>composeUpdate(null,src));
  click("postUpdate",()=>sendUpdate(src));
}
function composeUpdate(u,src={}){
  const data=u||src;
  edit("Projektbericht",lineField("Betreff","noteTitle",data.title||"",'required maxlength="220"')+
    textField("Inhalt · Markdown","noteText",data.text||"",12,'required maxlength="60000"')+
    selectField("Sprint","noteSprint",choices(P.sprints,"Projektweit"),data.sprint||""),()=>{
      const v={title:textOf("noteTitle"),text:textOf("noteText"),sprint:textOf("noteSprint")};
      return commit(u?patch("updates",u,v):add("updates",v));
    },{wide:true,left:u?action("removeUpdate","Löschen",u.id,"danger"):""});
}
function sendUpdate(src){
  const channels=manager()?gate?.services?.channels||[]:[];
  const share=`<p>Freigabe an ausgewählte Empfänger. Prüfe den Inhalt vor der Übermittlung.</p>
    ${textField("Nachricht","deliveryBody",src.text,9,'required maxlength="60000"')}
    ${selectField("Weg","deliveryVia",[["mail","E-Mail-Entwurf auf dem Gerät"],...(manager()&&gate?.services?.smtp?[["smtp","E-Mail über Webdienst"]]:[]),...(channels.length?[["slack","Slack über Webdienst"]]:[]),...(navigator.share?[["share","Systemdialog"]]:[])],"mail")}
    ${lineField("E-Mail-Adressen, mit Kommas getrennt","receivers","","autocomplete=off")}
    ${channels.length?'<div id="deliveryChannels" hidden>'+selectField("Slack-Kanal","deliveryChannel",choices(channels),channels[0].id)+'</div>':""}
    <p class="note" id="deliveryNote">Die direkte Zustellung per E-Mail und Slack ist im eigenen Webdienst mit entsprechender Konfiguration möglich.</p>`;
  edit("Bericht teilen",share,async()=>{
    const via=textOf("deliveryVia"),text=textOf("deliveryBody"),to=textOf("receivers").split(",").map(x=>x.trim()).filter(Boolean);
    if(["mail","smtp"].includes(via)&&(!to.length||!to.every(t=>/^[^@\s<>?,&]+@[^@\s<>,&?]+\.[^@\s]+$/.test(t))))throw Error("Empfängeradresse prüfen.");
    if(via==="mail"){
      const url="mailto:"+to.map(encodeURIComponent).join(",")+"?subject="+encodeURIComponent(src.title)+"&body="+encodeURIComponent(text);
      if(url.length>6000)throw Error("Zu lang für einen verlässlichen Mailentwurf. Kürze den Text oder kopiere den Bericht.");
      location.href=url;return;
    }
    if(via==="share")return navigator.share({title:src.title,text});
    const dest=via==="slack"?channels.find(c=>c.id===textOf("deliveryChannel")):null;
    if(via==="slack"&&!dest)throw Error("Kanal auswählen.");
    if(!await askConfirm("Jetzt versenden?",via==="smtp"?to.join(", "):"Alle im Slack-Kanal „"+dest.name+"“ können den Bericht lesen.","Senden",false))return false;
    await gatewayCall("projects/"+P.id+"/send",{via,to:via==="smtp"?to:[],channel:dest?.id,title:src.title,text});toast("An den Dienst übergeben.");
  },{cta:"Weiter"});
  on("deliveryVia","change",()=>{$("receivers").closest("label").hidden=!["smtp","mail"].includes(textOf("deliveryVia"));if($("deliveryChannels"))$("deliveryChannels").hidden=textOf("deliveryVia")!=="slack"});
}
function ruleText(r){
  const arg={assign:person(r.arg),move:obj("cols",r.arg)?.title,tag:obj("labels",r.arg)?.title,due:(Number(r.arg)||0)+" Tage",comment:r.text}[r.action];
  return [r.kind?E.kinds[r.kind]:"Alle Typen",E.events[r.event],r.when?obj("cols",r.when)?.title:"",E.ruleActions[r.action],arg].filter(Boolean).join(" · ");
}
function rulesView(){
  return `<div class="stack"><div class="line"><p class="note">Regeln laufen pro Änderung einmal und lösen keine weiteren Regeln aus.</p>
    ${manager()?'<div class="row">'+action("suggestRule","Regel beschreiben")+action("newRule","+ Regel","","primary")+'</div>':""}</div>
    ${P.rules.map(r=>`<section class="panel stack">
      <div class="line"><h2>${esc(r.title)}</h2>${tag(r.enabled?"Aktiv":"Pausiert",r.enabled?"mint":"stone")}</div><p>${esc(ruleText(r))}</p>
      <div class="row">${action("testRule","Vorschau",r.id)}${action("historyRule","Ausführungen",r.id)}
      ${manager()?action("ruleEdit","Bearbeiten",r.id)+action("ruleSwitch",r.enabled?"Pausieren":"Aktivieren",r.id,"soft"):""}</div>
    </section>`).join("")||empty("Keine Regeln","Lasse etwa beim Start einer Aufgabe die Person eintragen, die sie beginnt.")}</div>`;
}
function ruleEdit(r,draft={}){
  const data=r||{title:"",enabled:false,event:"start",kind:"",when:"",action:"take",arg:"",text:"",...draft};
  edit("Projektregel",`${lineField("Name","ruleName",data.title,'required maxlength="180"')}
    <div class="two">${selectField("Ereignis","ruleEvent",Object.entries(E.events),data.event)}
    ${selectField("Typ","ruleKind",[["","Alle Typen"],...Object.entries(E.kinds)],data.kind)}</div>
    ${selectField("Nur in Spalte","ruleColumn",choices(P.cols.map(c=>({...c,title:obj("boards",c.board).title+" · "+c.title})),"Alle Spalten"),data.when)}
    ${selectField("Dann","ruleAction",Object.entries(E.ruleActions),data.action)}
    <div id="ruleArg"></div>
    ${checkField("Sofort aktivieren","ruleEnabled",data.enabled)}
    <details><summary>Auswirkung vorab prüfen</summary>${selectField("Beispielkarte","ruleSample",D.activeItems(P).map(c=>[c.id,labelItem(c)]))}
      <p class="notice" id="ruleImpact"></p></details>`,()=>{
      const row=read();if(row.action==="comment"&&!row.text)throw Error("Bitte einen Kommentartext angeben.");
      return commit(r?patch("rules",r,row):add("rules",row));
    },{left:r?action("ruleRemove","Entfernen",r.id,"danger"):""});
  function read(){
    const a=textOf("ruleAction");
    return {title:textOf("ruleName"),event:textOf("ruleEvent"),kind:textOf("ruleKind"),when:textOf("ruleColumn"),action:a,
      arg:$("ruleArgVal")&&a!=="comment"?textOf("ruleArgVal"):"",text:a==="comment"?textOf("ruleArgVal"):"",enabled:$("ruleEnabled").checked};
  }
  function args(){
    const kind=textOf("ruleAction"),v=kind===data.action?data.arg:"";
    const list=kind==="assign"?P.members.filter(m=>!m.archived):kind==="tag"?P.labels:kind==="move"?P.cols.map(c=>({...c,title:obj("boards",c.board).title+" · "+c.title})):null;
    html("ruleArg",list?selectField("Auswahl","ruleArgVal",choices(list),v,"required"):kind==="due"?numberField("Tage ab heute","ruleArgVal",+v||0,-90,365):
      kind==="comment"?textField("Kommentar","ruleArgVal",data.text,3,'required maxlength="2000"'):"<p>Trägt die handelnde Person ein, falls noch niemand zuständig ist.</p>");
  }
  args();
  const tryIt=()=>say("ruleImpact",rulePreview(read(),getItem(textOf("ruleSample"))));
  on("ruleAction","change",()=>{args();tryIt()});on("editForm","input",()=>{if(textOf("ruleAction")!=="comment"||$("ruleArgVal"))tryIt()});tryIt();
}
function rulePreview(r,c){
  if(!c)return "Keine Beispielkarte vorhanden.";
  if(!D.matchRule(r,c,[r.event]))return "Bedingung passt nicht zum Typ oder zur aktuellen Spalte.";
  const effect=D.ruleEffect(P,r,c,me,day());
  if(!Object.keys(effect).length)return "Keine Änderung an dieser Karte.";
  const label={owners:effect.owners?.map(id=>person(id)).join(", "),labels:effect.labels?.map(id=>obj("labels",id)?.title).join(", "),due:effect.due,col:obj("cols",effect.col)?.title,comment:effect.comment};
  return "Bei „"+E.events[r.event]+"“ · "+E.ruleActions[r.action]+" → "+(label[Object.keys(effect)[0]]||"unverändert")+". Es wird noch nichts gespeichert.";
}
function testRule(r){
  modal("Regel ausprobieren",'<p>'+esc(ruleText(r))+'</p>'+selectField("Beispielkarte","testOn",D.activeItems(P).map(c=>[c.id,labelItem(c)]))+'<p class="notice" id="ruleCheck"></p>'+(manager()?action("ruleEdit","Bearbeiten",r.id):""));
  const show=()=>say("ruleCheck",rulePreview(r,getItem(textOf("testOn"))));on("testOn","change",show);show();
}
async function handleReview(act,id){
  const retro=obj("retro",id),u=obj("updates",id),r=obj("rules",id);
  switch(act){
    case "openRetro":retroScope=id;return go("retro");
    case "retroAdd":return retroEdit(null,id);
    case "retroEdit":return retroEdit(retro);
    case "retroVote":return commit(patch("retro",retro,{votes:retro.votes.includes(me)?retro.votes.filter(v=>v!==me):[...retro.votes,me]}));
    case "retroAction":return actionFromRetro(retro);
    case "retroCsv":return download(csv([["Bereich","Titel","Beobachtung","Stimmen","Karte"],...P.retro.filter(t=>t.sprint===retroScope).map(t=>[retroLabels[t.mark],t.title,t.body,t.votes.length,getItem(t.card)?.title])]),P.meta.code+"-Retro.csv","text/csv");
    case "manualUpdate":return composeUpdate(u);
    case "savedUpdate":return updatePreview(u.sprint,day(),u);
    case "createUpdate":return updatePreview(id);
    case "dailyUpdate":return updatePreview("",id);
    case "chooseUpdate":return updatePreview("",textOf("updateDay"));
    case "newRule":return ruleEdit();
    case "ruleEdit":return ruleEdit(r);
    case "ruleSwitch":return commit(patch("rules",r,{enabled:!r.enabled}));
    case "testRule":return testRule(r);
    case "historyRule":return modal("Regelausführungen",activityHTML(P.history.filter(h=>h.rule===id)));
    case "suggestRule":return assistant("rule");
    case "ruleRemove":case "retroRemove":case "removeUpdate":{
      const [k,v]=act==="ruleRemove"?["rules",r]:act==="retroRemove"?["retro",retro]:["updates",u];
      if(await askConfirm("Eintrag entfernen?",v.title)&&await commit(drop(k,v)))dismiss();return;
    }
    default:return false;
  }
}
