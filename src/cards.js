function md(raw){
  const parts=String(raw||"").replace(/\r\n/g,"\n").split(/^\s*```[^\n]*$/m);
  const inline=s=>esc(s).replace(/`([^`\n]+)`/g,"<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g,"<strong>$1</strong>").replace(/~~([^~\n]+)~~/g,"<del>$1</del>")
    .replace(/\[([^\]\n]{1,140})\]\((https:\/\/[^)\s<>]+)\)/g,(m,t,u)=>D.safeURL(u)?'<a href="'+esc(D.safeURL(u.replaceAll("&amp;","&")))+'" rel="noreferrer noopener" target="_blank">'+t+'</a>':m);
  return '<div class="md">'+parts.map((p,i)=>{
    if(i%2)return '<pre tabindex="0"><code>'+esc(p.trim())+'</code></pre>';
    return p.split(/\n{2,}/).filter(t=>t.trim()).map(t=>{
      if(/^#{1,6}\s/.test(t))return '<h3>'+inline(t.replace(/^#+\s*/,""))+'</h3>';
      if(/^>\s/.test(t))return '<blockquote>'+inline(t.replace(/^>\s*/,""))+'</blockquote>';
      if(/^(?:[-*]|\d+\.)\s/.test(t))return '<ul>'+t.split("\n").map(v=>'<li>'+inline(v.replace(/^(?:[-*]|\d+\.)\s+/,""))+'</li>').join("")+'</ul>';
      return '<p>'+inline(t).replaceAll("\n","<br>")+'</p>';
    }).join("");
  }).join("")+'</div>';
}
const tabNames={content:"Details",tasks:"Aufgaben",discuss:"Kommentare",files:"Anhänge",edges:"Bezüge",hours:"Zeit",past:"Verlauf"};
function linkedRows(c){
  const outgoing=c.edges.map(e=>({item:getItem(e.to),title:E.edge[e.kind],kind:e.kind}));
  const incoming=P.items.filter(t=>t.edges.some(e=>e.to===c.id)).map(t=>{
    const kind=t.edges.find(e=>e.to===c.id).kind;
    return {item:t,kind,title:{blocked:"Blockiert",depends:"Benötigt von",related:"Verwandt",duplicate:"Dupliziert durch"}[kind],reverse:true};
  });
  return [...outgoing,...incoming];
}
const infoURL=l=>`<a class="button" rel="noopener noreferrer" target="_blank" href="${esc(D.safeURL(l.url)||"#")}">${icon("link",18)}${esc(l.title)}</a>`;
function cardMenu(c){
  if(!c)throw Error("Karte fehlt.");
  const editing=writeOK();
  modal(labelItem(c),`<div class="grid">
    ${action("card","Details",c.id)}
    ${!c.parent?action("tabTasks","Aufgaben",c.id):action("card","Hauptkarte",c.parent)}
    ${action("comments","Kommentare",c.id)}${action("attachments","Anhänge",c.id)}
    ${action("dependencies","Bezüge",c.id)}
    ${action("remind","Private Erinnerung",c.id)}
    ${P.meta.trackHours?action("tabTime","Zeitbuchungen",c.id):""}
    ${editing&&!c.archived?`${action("editCard","Bearbeiten",c.id)}${action("move","Verschieben",c.id)}
    ${action("toggle",done(c)?"Wieder öffnen":"Abschließen",c.id)}
    ${action("duplicate","Kopie anlegen",c.id)}
    ${action("follow",c.followers.includes(me)?"Entfolgen":"Folgen",c.id)}
    ${action("forMe",c.owners.includes(me)?"Meine Zuordnung lösen":"Mir zuweisen",c.id)}
    ${action("assistCard","Assistenz",c.id)}
    ${!c.parent?action("subitem","Teilaufgabe anlegen",c.id):""}`:""}
    ${action("copyRef","Verweis kopieren",c.id)}
    ${editing?action("archive",c.archived?"Wiederherstellen":"Archivieren",c.id,c.archived?"soft":"danger"):""}
    </div>`,{view:"cardMenu"});
  box.dataset.item=c.id;
}
function syncCardMenu(){
  const target=getItem(box.dataset.item),focus=box.contains(document.activeElement)?document.activeElement?.dataset.act:"";
  if(!target){dismiss();return}
  const top=$("modalBody").scrollTop;
  cardMenu(target);$("modalBody").scrollTop=top;
  if(focus)$$("[data-act]",box).find(b=>b.dataset.act===focus)?.focus({preventScroll:true});
}
function details(c,which="content"){
  if(!c)return toast("Karte nicht mehr verfügbar.");
  const pages=Object.entries(tabNames).filter(([k])=>!(k==="tasks"&&c.parent||k==="hours"&&!P.meta.trackHours));
  const links=linkedRows(c),tasks=D.child(P,c).sort(D.order),coms=P.comments.filter(x=>x.item===c.id),files=P.files.filter(x=>x.item===c.id);
  const active=writeOK()&&!c.archived;
  const tabs=`<nav class="tabs" id="detailTabs" aria-label="Kartenbereiche">${pages.map(([k,t])=>`<button type="button" aria-pressed="${which===k}" data-side="${k}">${t}${({tasks:tasks.length,discuss:coms.length,files:files.length,edges:links.length})[k]?" · "+({tasks:tasks.length,discuss:coms.length,files:files.length,edges:links.length})[k]:""}</button>`).join("")}</nav>`;
  const heading=`<div class="line"><div class="row">${tag(col(c).title,col(c).tone)}${tag(E.kinds[c.kind])}${dateTag(c)}${c.archived?tag("Archiv","amber"):""}</div><div class="row">
    ${active?action("editCard","Bearbeiten",c.id,"primary"):""}${miniButton("cardMenu","Weitere Aktionen",c.id,"dots","filled")}</div></div>`;
  let content="";
  if(which==="content"){
    const criteria=c.criteria.split(/\n/).filter(Boolean);
    content=`<div class="editLayout">
      <article class="stack">
        ${c.parent?'<p>'+action("card","Zu "+labelItem(getItem(c.parent)),c.parent,"text-btn")+'</p>':""}
        ${c.blocked?'<p class="notice bad">Blockiert · '+esc(c.blocked)+'</p>':""}
        ${D.pending(P,c).length?'<div class="notice">'+action("dependencies","Wartet auf "+D.pending(P,c).map(e=>keyOf(getItem(e.to))).join(", "),c.id,"quiet")+'</div>':""}
        ${c.desc?md(c.desc):'<p class="note">Noch keine Beschreibung.</p>'}
        ${criteria.length?'<h3>Akzeptanzkriterien</h3><ul>'+criteria.map(v=>'<li>'+esc(v.replace(/^[-*]\s*/,""))+'</li>').join("")+'</ul>':""}
        ${tasks.length?`<section class="stack tight"><h3>${tasks.filter(t=>done(t)).length} von ${tasks.length} Aufgaben erledigt</h3>
        ${progress(tasks.filter(t=>done(t)).length,tasks.length)}${tasks.map(t=>itemLine(t,{tick:true})).join("")}</section>`:""}
        ${c.links.length?'<h3>Verknüpft</h3><div class="row">'+workLinks(c)+'</div>':""}
        ${coms.length?'<h3>Letzter Kommentar</h3>'+commentHTML(coms.at(-1),false):""}
      </article>
      <aside class="stack">
        <div><span class="label">Zuständig</span>${esc(c.owners.map(id=>person(id)).join(", ")||"Nicht zugewiesen")}</div>
        <div><span class="label">Aufwand</span>${fmtNum(c.points)} SP · ${fmtNum(c.estimate)} Std. geplant${P.meta.trackHours?" · "+fmtNum(hoursFor(c),2)+" Std. erfasst":""}</div>
        <div><span class="label">Sprint und Release</span>${esc(obj("sprints",c.sprint)?.title||"Fortlaufend")} · ${esc(obj("releases",c.release)?.title||"Ohne Release")}</div>
        <div><span class="label">Fällig</span>${fmtDay(c.due,true)}</div>${c.due&&c.sprint&&c.due>obj("sprints",c.sprint).end?'<p class="notice bad">Nach Sprintende fällig.</p>':""}
        <div><span class="label">Priorität</span>${E.priority[c.priority]}</div>
        <div class="badges">${c.labels.map(id=>obj("labels",id)).map(t=>tag(t.title,t.tone)).join("")}</div>
        ${active?action("move","Verschieben",c.id)+action("toggle",done(c)?"Wieder öffnen":"Abschließen",c.id,"soft"):""}
        ${action("remind","Private Erinnerung",c.id)}
      </aside></div>`;
  }
  if(which==="tasks")content=`<div class="line"><h3>Teilaufgaben</h3>${active?action("subitem","+ Aufgabe",c.id,"soft")+action("assistTasks","Vorschläge",c.id):""}</div>
    ${tasks.map(t=>itemLine(t,{tick:true})).join("")||'<p class="note">Noch keine Aufgaben angelegt.</p>'}`;
  if(which==="discuss")content=`<div class="stack tight">${coms.map(v=>commentHTML(v,active)).join("")||'<p class="note">Noch keine Beiträge.</p>'}</div>
    ${active?'<form class="stack tight" id="postComment">'+textField("Kommentar · Markdown und @Name","addComment","",4,'required maxlength="14000"')+'<button class="primary">Kommentieren</button></form>':""}`;
  if(which==="files")content=fileHTML(c,files,active);
  if(which==="edges")content=`<h3>Abhängigkeiten und Referenzen</h3>${links.map(({item,title,reverse})=>`<div class="rowItem"><div class="fill">
    <strong>${esc(title)} ${done(item)?" · erledigt":""}</strong>${action("card",labelItem(item),item.id,"bigLink")}</div>
    ${active&&!reverse?action("relationEdit","Ändern",item.id):""}</div>`).join("")||'<p class="note">Erwähne die Kartennummer mit # oder dem Projektkürzel. Frühere Entscheidungen über eine Verknüpfung bleiben erhalten.</p>'}
    ${active?action("relationAdd","Bezug ergänzen",c.id,"soft"):""}${action("navigate","In der Übersicht ansehen","graph")}`;
  if(which==="hours")content=timesHTML(c,active);
  if(which==="past")content=activityHTML(P.history.filter(h=>h.target===c.id||tasks.some(t=>t.id===h.target)),false);
  modal(labelItem(c),heading+tabs+content,{wide:true,view:"item"});box.dataset.item=c.id;box.dataset.part=which;
  delegate("detailTabs","side",side=>{
    details(getItem(c.id),side);
  });
  if(which==="files")mountFiles(c);
  if($("postComment")){
    const drafts=draftShelf("comment:"+c.id),version=uid();
    const saved=drafts.list.find(x=>x.tab===tabId);
    let previous=saved;
    const field=$("addComment");
    field.value=saved?.text||"";
    if(drafts.list.length>1||drafts.list.length&&!saved){
      $("postComment").insertAdjacentHTML("afterbegin",draftMenu(drafts.list,"commentDrafts",true));
      $("commentDrafts").value=saved?.version||"";
      on("commentDrafts","change",()=>{
        previous=drafts.list.find(x=>x.version===$("commentDrafts").value);
        field.value=previous?.text||"";
      });
    }
    on("addComment","input",()=>{
      $("commentDrafts")?.closest("label").remove();
      const entry={version,project:P.id,text:field.value,tab:tabId,at:Date.now()};
      if(field.value&&!drafts.save(entry))return;
      if(previous?.version!==version||!field.value)drafts.forget(previous);
      previous=field.value?entry:null;
    });
    on("postComment","submit",e=>{e.preventDefault();actSafely(async()=>{
      const text=textOf("addComment");if(!text)throw Error("Bitte Inhalt eingeben.");
      $("postComment").querySelector("button").disabled=true;
      try{if(await commit(add("comments",{text,item:c.id}))){drafts.forget(previous);details(getItem(c.id),"discuss")}}
      finally{if($("postComment"))$("postComment").querySelector("button").disabled=false}
    })});
  }
  for(const el of $$("[data-card-check]",box))el.onchange=()=>actSafely(async()=>{await setDone(getItem(el.dataset.cardCheck),el.checked);details(getItem(c.id),which)});
  $$("[data-check]",box).forEach(el=>{el.onchange=()=>actSafely(async()=>{try{await setDone(getItem(el.dataset.check),el.checked)}finally{details(getItem(c.id),which)}})});
}
function commentHTML(v,editable=true){
  return `<article class="well stack tight"><div class="line"><div class="row">${avatar(v.author)}<b>${esc(person(v.author))}</b><span class="faint">${dateText(v.created)}</span></div>
    ${editable&&(v.author===me||manager())?miniButton("commentEdit","Kommentar bearbeiten · Nr. "+(P.comments.indexOf(v)+1)+" · "+person(v.author),v.id,"edit"):""}</div>${md(v.text)}</article>`;
}
function editComment(v){
  const back=()=>details(getItem(v.item),"discuss");
  edit("Kommentar ändern",textField("Dein Text","commentBody",v.text,5,'required maxlength="14000"'),()=>commit(patch("comments",v,{text:textOf("commentBody")})),
    {after:back,cancel:back,left:action("deleteComment","Löschen",v.id,"danger")});
}
function timesHTML(c,active){
  const ids=new Set([c.id,...D.child(P,c).map(t=>t.id)]),rows=P.times.filter(t=>ids.has(t.item));
  return `<div class="line"><h3>${fmtNum(hoursFor(c),2)} Stunden${c.parent?"":" einschließlich Teilaufgaben"}</h3>
    ${active?action("logTime","+ Zeit erfassen",c.id,"primary"):""}</div>
    ${rows.map(h=>`<div class="rowItem"><div class="fill"><b>${fmtNum(h.minutes/60,2)} h · ${esc(person(h.owner))}</b><span>${fmtDay(h.day,true)} · ${keyOf(getItem(h.item))}</span><p class="note">${esc(h.text)}</p></div>
      ${active&&(h.author===me||manager())?miniButton("editTime","Zeitbuchung bearbeiten · Nr. "+(P.times.indexOf(h)+1)+" · "+person(h.author),h.id,"edit"):""}</div>`).join("")||'<p class="note">Keine Zeit eingetragen.</p>'}`;
}
function timeDialog(c,h){
  const back=()=>details(getItem(c.id),"hours");
  edit("Arbeitszeit · "+keyOf(c),`<p>${esc(c.title)}</p>
    <div class="two">${numberField("Stunden","worked",h?h.minutes/60:1,0.01,24,"any")}${dateField("Arbeitstag","workDay",h?.day||day(),"required")}</div>
    ${manager()?selectField("Person","timePerson",choices(P.members.filter(p=>!p.archived)),h?.owner||me):""}
    ${textField("Notiz","workNote",h?.text||"",2,'maxlength="500"')}`,()=>{
    const row={minutes:Math.round(60*Number(textOf("worked"))),item:c.id,day:textOf("workDay"),text:textOf("workNote"),owner:$("timePerson")?textOf("timePerson"):me};
    return commit(h?patch("times",h,row):add("times",row));
  },{after:back,cancel:back,left:h?action("deleteTime","Buchung löschen",h.id,"danger"):""});
}
function relation(c,other){
  const old=c.edges.find(e=>e.to===other),list=P.items.filter(x=>x.id!==c.id&&!x.archived&&(!c.edges.some(e=>e.to===x.id)||x.id===other));
  const back=()=>details(getItem(c.id),"edges");
  if(!list.length&&!old)return toast("Lege zuerst eine weitere Karte oder Aufgabe an.");
  edit("Bezug von "+keyOf(c),selectField("Beziehung","relation",Object.entries(E.edge),old?.kind||"depends")+
    selectField("Zu Karte oder Aufgabe","target",list.map(v=>[v.id,labelItem(v)]),other,old?"disabled":""),
    ()=>commit(patch("items",c,{edges:[...c.edges.filter(e=>e.to!==other),{to:other||textOf("target"),kind:textOf("relation")}]})),{after:back,cancel:back,
      left:old?'<button type="button" class="danger" id="dropEdge">Bezug entfernen</button>':""});
  if(old)click("dropEdge",()=>actSafely(async()=>{
    if(await commit(patch("items",c,{edges:c.edges.filter(e=>e.to!==other)})))back();
  }));
}
function selectParent(col){
  const top=D.primary(P).filter(c=>c.board===pickBoard&&(pickSprint==="*"||pickSprint==="flow"&&!c.sprint||c.sprint===pickSprint));
  if(!top.length)return modal("Hauptkarte fehlt",'<p>Erstelle zuerst eine Hauptkarte in diesem Zeitraum.</p>'+action("newCard","Karte anlegen","","primary"));
  edit("Zu welcher Karte?",selectField("Hauptkarte","parent",top.map(c=>[c.id,labelItem(c)])),()=>{openCard(null,{parent:textOf("parent"),col});return false},{cta:"Weiter"});
}
function refMenu(c){
  const ref=keyOf(c),base=location.href.split(/[?#]/)[0];
  const val=base+(gate?"#web=":"#projekt=")+P.id+"&karte="+c.id;
  modal("Karte verlinken",`<p class="note">${gate?"Der Verweis nutzt die aktuellen Freigaberechte des Webprojekts.":"Dieser Verweis öffnet eine vorhandene lokale Kopie. Lade für gemeinsame Livearbeit in den Raum ein. Ein Verweis allein erteilt keinen Zugriff."}</p><label>Verweis<input id="refVal" type="text" readonly value="${esc(val)}"></label><button id="copyItem">Link kopieren</button><button id="copyShort">${ref} kopieren</button>`);
  click("copyItem",()=>copyText(val,"Link kopiert.",$("refVal")));click("copyShort",()=>copyText(ref));
}

// One saved entry per editor. A task being created must never share the parent's slot.
function draftShelf(kind){
  const prefix=(me||"anon")+":"+P.id+":draft:"+kind+":",base=APP.slug+":"+prefix;
  const list=[];
  try{
    for(const k of Object.keys(localStorage))if(k.startsWith(base)){
      const v=getLocal(prefix+k.slice(base.length));
      if(v?.project===P.id&&D.idOk(v.version)&&k===base+v.version)list.push(v);
    }
  }catch{}
  list.sort((a,b)=>b.at-a.at||a.version.localeCompare(b.version));
  function forget(v){
    if(v&&D.same(getLocal(prefix+v.version),v))setLocal(prefix+v.version,null);
  }
  return {list,forget,save:v=>setLocal(prefix+v.version,v)};
}
function draftMenu(entries,id,newOption=false){
  if(entries.length<2&&!newOption)return "";
  const options=entries.map((v,i)=>[v.version,
    "Fassung "+(i+1)+" · "+dateText(v.at,{dateStyle:"short",timeStyle:"medium"})+" · "+clip(v.text||v.draft?.desc||v.draft?.title||"Ohne Titel",48)]);
  if(newOption)options.unshift(["","Neuer Kommentar"]);
  return selectField("Lokale Entwürfe",id,options,options[0][0]);
}
function openCard(original=null,input={},restore=null){
  if(!writeOK())return toast("Du hast hier Leserechte.");
  const baseline=restore?.before||original,parent=getItem(input.parent||baseline?.parent||restore?.draft?.parent);
  const target=input.board||parent?.board||pickBoard;
  const seed={board:target,sprint:parent?.sprint??(obj("sprints",pickSprint)?.status!=="closed"&&obj("sprints",pickSprint)?pickSprint:""),...input};
  if(parent)Object.assign(seed,{kind:"task",parent:parent.id,sprint:parent.sprint,bucket:parent.bucket,release:parent.release});
  const c=restore?.draft||baseline||D.baseItem(P,"",seed);
  const dests=board=>choices(P.sprints.filter(s=>s.board===board&&(s.status!=="closed"||s.id===c.sprint)),"Ohne Sprint");
  const people=P.members.filter(m=>!m.archived||c.owners.includes(m.id));
  const links=c.links.map(l=>l.title+" | "+l.url).join("\n");
  const shelf=draftShelf(baseline?"edit:"+baseline.id:parent?"task:"+parent.id:"new"),old=shelf.list[0];
  const savedChoice=()=>shelf.list.find(v=>v.version===$("whichDraft")?.value)||old;
  const back=()=>{if(original)details(getItem(original.id));else if(parent)details(getItem(parent.id),"tasks")};
  const form=`${!restore&&old&&old.project===P.id?'<div class="notice stack tight" id="pastDrafts">'+draftMenu(shelf.list,"whichDraft")+'<div class="row"><span class="fill" id="olderCaption">Lokaler Entwurf · '+esc(clip(old.draft.title,65))+'</span><button type="button" id="resumeDraft">Fortsetzen</button><button type="button" id="discardDraft">Verwerfen</button></div></div>':""}
    ${parent?'<p class="note">Teilaufgabe von '+esc(labelItem(parent))+' · Board, Bereich, Sprint und Release folgen der Karte.</p>':""}
    ${lineField("Titel","itemName",c.title,'required autofocus maxlength="220"')}
    <div class="editLayout">
      <div class="stack">
        <div class="row">${parent?"":selectField("Typ","itemKind",Object.entries(E.kinds),c.kind)}${selectField("Priorität","itemPriority",Object.entries(E.priority),c.priority)}</div>
        ${textField("Beschreibung · Markdown","itemDesc",c.desc,6,'maxlength="60000"')}
        <div class="line"><span class="note">**fett** · - Liste · #12 · [Link](https://…)</span>
          <button type="button" id="previewCard" aria-expanded="false">Vorschau</button></div>
        <div class="well" id="previewBody" hidden></div>
        ${textField("Akzeptanzkriterien · eins pro Zeile","itemCriteria",c.criteria,3,'maxlength="14000"')}
        <div class="two">${numberField("Story Points","itemPoints",c.points,0,1e6,"any")}${numberField("Planstunden","itemEstimate",c.estimate,0,1e6,"any")}</div>
        ${lineField("Blockiert durch","itemBlock",c.blocked,'maxlength="1000" placeholder="Hindernis, falls vorhanden"')}
        <details ${links?"open":""}><summary>Links und Cloud-Dateien</summary>
          ${textField("Je Zeile Titel | HTTPS-Adresse","itemLinks",restore?.rawLinks??links,3,'placeholder="Entwurf | https://…"')}
          <p class="note">Auch für Drive und Dropbox. Freigaberechte der Dateien im jeweiligen Dienst festlegen. Lokale Dateien nach dem Sichern unter „Anhänge“ hinzufügen.</p>
        </details>
      </div>
      <div class="stack">
        ${parent?"":selectField("Board","itemBoard",choices(P.boards),c.board)}
        ${selectField("Spalte","itemCol",choices(columnList(c.board)),c.col)}
        ${parent?"":selectField("Sprint","itemSprint",dests(c.board),c.sprint)+selectField("Backlog-Bereich","itemBucket",choices(P.buckets),c.bucket)+selectField("Release","itemRelease",choices(P.releases,"Ohne Release"),c.release)}
        ${dateField("Fällig am","itemDue",c.due)}
        <div class="row" id="quickDue">${[["today","Heute"],["next","Morgen"],["week","In 7 Tagen"],["end","Sprintende"],["clear","Entfernen"]].map(([v,t])=>'<button type="button" data-day="'+v+'">'+t+'</button>').join("")}</div>
        <p id="afterSprint" class="notice bad" hidden>Das Datum liegt nach Sprintende.</p>
        <fieldset><legend>Zuständig</legend>${fields(people,c.owners,"itemOwners")}</fieldset>
        <fieldset><legend>Labels</legend>${P.labels.length?fields(P.labels,c.labels,"itemLabels"):"Noch keine Labels."}</fieldset>
      </div>
    </div>
    <p class="note" id="draftInfo">${restore?"Entwurf wiederhergestellt.":"Angefangene Texte bleiben hier als lokaler Entwurf verfügbar."}</p>`;
  const collect=()=>({...c,title:textOf("itemName"),desc:$("itemDesc").value,criteria:$("itemCriteria").value,kind:parent?"task":textOf("itemKind"),priority:textOf("itemPriority"),
    board:parent?parent.board:textOf("itemBoard"),col:textOf("itemCol"),sprint:parent?parent.sprint:textOf("itemSprint"),bucket:parent?parent.bucket:textOf("itemBucket"),
    release:parent?parent.release:textOf("itemRelease"),points:+textOf("itemPoints"),estimate:+textOf("itemEstimate"),due:textOf("itemDue"),blocked:textOf("itemBlock"),owners:checkValues("itemOwners"),labels:checkValues("itemLabels")});
  let pending;
  const version=uid(),cache=()=>{
    if($("pastDrafts"))$("pastDrafts").remove();
    let ok=false;
    try{
      pending={version,before:baseline,project:P.id,draft:collect(),rawLinks:$("itemLinks").value,at:Date.now()};
      ok=shelf.save(pending);
      if(ok&&restore)shelf.forget(restore);
    }catch{}
    say("draftInfo",ok?"Entwurf auf diesem Gerät gespeichert.":"Kein lokaler Entwurf möglich. Bitte direkt sichern.");
  };
  edit(baseline?keyOf(baseline)+" bearbeiten":parent?"Aufgabe anlegen":"Karte anlegen",form,async()=>{
    const row=collect();
    row.links=textOf("itemLinks").split("\n").filter(s=>s.trim()).map(s=>{
      const i=s.indexOf("|"),url=D.safeURL(s.slice(i+1).trim());
      if(!url)throw Error("Prüfe den Link unter „Links und Cloud-Dateien“. HTTPS ohne Zugangsdaten ist erforderlich.");
      return {url,title:(i<0?"":s.slice(0,i).trim())||new URL(url).hostname};
    });
    if(!row.title)throw Error("Gib der Karte einen Titel.");
    if(row.parent&&getItem(row.parent)?.archived)throw Error("Die Hauptkarte wurde archiviert.");
    if(!await commit(baseline?patch("items",baseline,row):add("items",row)))return false;
    shelf.forget(pending);shelf.forget(restore);
    return true;
  },{wide:true,cancel:back,cta:baseline?"Sichern":"Anlegen",after:()=>{if(parent&&!baseline)back();else details(getItem(c.id))}});
  const expiry=()=>obj("sprints",parent?parent.sprint:textOf("itemSprint"))?.end;
  const warn=()=>{const end=expiry();show("afterSprint",!!end&&textOf("itemDue")>end);$("quickDue").querySelector('[data-day="end"]').disabled=!end};
  if($("itemBoard"))on("itemBoard","change",()=>{
    const board=textOf("itemBoard");
    html("itemCol",opts(choices(columnList(board)),columnList(board)[0].id));
    html("itemSprint",opts(dests(board),""));warn();cache();
  });
  const preview=()=>html("previewBody",md($("itemDesc").value)||"");
  click("previewCard",()=>{const b=$("previewBody").hidden;show("previewBody",b);$("previewCard").setAttribute("aria-expanded",String(b));preview()});
  delegate("quickDue","day",key=>{$("itemDue").value=({today:day(),next:plusDay(day(),1),week:plusDay(day(),7),end:expiry(),clear:""})[key];warn();cache()});
  const edited=e=>{
    if(e.target.closest("#pastDrafts"))return;
    if(!$("previewBody").hidden)preview();
    warn();cache();
  };
  on("editForm","input",edited);on("editForm","change",edited);warn();
  if($("resumeDraft")){
    if($("whichDraft"))on("whichDraft","change",()=>say("olderCaption","Lokaler Entwurf · "+clip(savedChoice().draft.title,65)+" · "+clip(savedChoice().draft.desc||"Ohne Beschreibung",65)));
    click("resumeDraft",()=>openCard(original,input,savedChoice()));
    click("discardDraft",()=>{shelf.forget(savedChoice());openCard(original,input);say("draftInfo","Gewählte Fassung verworfen.")});
  }
}
async function archiveCard(c){
  if(c.parent&&c.archived&&getItem(c.parent)?.archived)return toast("Stelle zuerst die übergeordnete Karte wieder her.");
  if(!c.archived&&!await askConfirm("Karte archivieren?",labelItem(c)+(D.child(P,c).length?" und zugehörige Aufgaben":"")+". Über die Filter erreichst du das Archiv.","Archivieren"))return;
  if(await commit(patch("items",c,{archived:!c.archived})))dismiss();
}
async function duplicateCard(c){
  const copy={...c,id:uid(),title:clip(c.title+" · Kopie",220),followers:[],order:Date.now(),cover:""};
  if(!copy.parent&&obj("sprints",copy.sprint)?.status==="closed")copy.sprint="";
  const batch=[add("items",copy),...D.child(P,c).map(t=>add("items",{...t,id:uid(),followers:[],parent:copy.id,cover:""}))];
  if(await commit(batch))details(getItem(copy.id));
}
async function handleCards(act,id){
  const c=getItem(id),part={card:"content",tabTasks:"tasks",tabTime:"hours",comments:"discuss",attachments:"files",dependencies:"edges"}[act];
  if(typeof part==="string")return details(c,part);
  switch(act){
    case "cardMenu":return cardMenu(c);
    case "editCard":return openCard(c);
    case "newCard":return openCard();
    case "subitem":return openCard(null,{parent:id});
    case "duplicate":return duplicateCard(c);
    case "archive":return archiveCard(c);
    case "follow":case "forMe":{
      const k=act==="follow"?"followers":"owners",list=c[k];
      if(await commit(patch("items",c,{[k]:list.includes(me)?list.filter(x=>x!==me):[...list,me]})))details(getItem(id));return;
    }
    case "commentEdit":return editComment(obj("comments",id));
    case "deleteComment":case "deleteTime":{
      const a=act==="deleteTime"?"times":"comments",v=obj(a,id);
      if(await askConfirm(a==="times"?"Zeitbuchung entfernen?":"Kommentar entfernen?",v.text||fmtDay(v.day,true))&&await commit(drop(a,v)))details(getItem(v.item),a==="times"?"hours":"discuss");return;
    }
    case "logTime":return timeDialog(c);
    case "editTime":{const t=obj("times",id);return timeDialog(getItem(t.item),t)}
    case "relationAdd":return relation(c);
    case "relationEdit":return relation(getItem(box.dataset.item),id);
    case "copyRef":return refMenu(c);
    default:return false;
  }
}
// Do not replace an active form, drag target or unposted comment on live updates.
function syncDetails(){
  const target=getItem(box.dataset.item),part=box.dataset.part;
  const focus=document.activeElement,editable=$("addComment");
  if(!target){dismiss();return}
  if($("newFiles")?.disabled||$("postComment")?.querySelector("button")?.disabled)return;
  if($("modalBody").querySelector("form:not(#postComment)")||editable&&(target.archived||!writeOK())){
    if(!$("newerDetails")){
      const note=document.createElement("p");note.id="newerDetails";note.className="notice";
      note.textContent="Die Karte wurde aktualisiert. Der offene Entwurf bleibt hier. Öffne die Karte erneut, um die Änderungen zu sehen.";
      $("modalBody").prepend(note);
    }
    return;
  }
  const pos=$("modalBody").scrollTop;
  // Preserve the draft's identity and listeners as well as the visible text.
  const active=box.contains(focus),form=editable?.form,range=editable&&[editable.selectionStart,editable.selectionEnd],where=editable?.scrollTop;
  const data=focus?.dataset,key=focus?.id;
  details(target,(part==="hours"&&!P.meta.trackHours||part==="tasks"&&target.parent)?"content":part);
  if(form&&$("postComment")){
    $("postComment").replaceWith(form);editable.setSelectionRange(...range);editable.scrollTop=where;
  }
  if(active){
    const same=key&&$(key)||$$("button,input,textarea",box).find(b=>
      data?.side?b.dataset.side===data.side:data?.act?b.dataset.act===data.act&&b.dataset.ref===data.ref:
      data?.check?b.dataset.check===data.check:false);
    (same||$("modalHeading")).focus({preventScroll:true});
  }
  $("modalBody").scrollTop=pos;
}
