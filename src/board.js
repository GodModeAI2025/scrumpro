let filter={},sortKey="order",direction=1,dragging=null,referenceMode="all",itemsInView=[];
function resetFilter(draw=true){
  filter={q:"",owner:"",label:"",kind:"",prio:"",due:"",from:"",to:"",blocked:false,hidden:false,release:"",excludeDone:false,collapsed:[]};
  if(draw)render();
}
function matches(c,p=P){
  const q=fold(filter.q||"");
  if(q){
    const query=[c.title,c.desc,c.criteria,c.blocked,c.kind,keyOf(c,p),"#"+c.no,...c.owners.map(id=>person(id,p)),...c.labels.map(id=>obj("labels",id,p)?.title),
      ...p.comments.filter(a=>a.item===c.id).map(a=>a.text),...p.files.filter(a=>a.item===c.id).flatMap(a=>[a.title,a.content,...(a.parts||[])]),...c.links.map(x=>x.title)].join(" ");
    if(!fold(query).includes(q))return false;
  }
  if(filter.owner==="none"?c.owners.length:filter.owner&&!c.owners.includes(filter.owner))return false;
  if(filter.label&&!c.labels.includes(filter.label)||filter.kind&&c.kind!==filter.kind||filter.release&&c.release!==filter.release||filter.prio&&c.priority!==filter.prio)return false;
  if(filter.blocked&&!D.blocked(p,c)||filter.excludeDone&&done(c,p))return false;
  if(filter.due){
    const d=c.due,t=day(),delta=diffDay(t,d);
    if(filter.due==="none"?d:!d)return false;
    if(filter.due==="late"&&(d>=t||done(c,p)))return false;
    if(filter.due==="today"&&d!==t||filter.due==="soon"&&(delta<0||delta>3))return false;
    if(filter.due==="week"&&(d<t||delta>6-(new Date(t).getUTCDay()+6)%7))return false;
    if(filter.due==="span"&&(filter.from&&d<filter.from||filter.to&&d>filter.to))return false;
  }
  return true;
}
function filterControls(){
  const tabs=route==="board"?`<div class="tabs">${[["cards","Karten"],["list","Liste"],["tasks","Aufgaben"]].map(([key,title])=>`<button data-act="look" data-ref="${key}" data-focus="look-${key}" aria-pressed="${boardLook===key}">${title}</button>`).join("")}</div>`:
    `<div class="row"><label><span class="sr">Planungsstand</span><select id="where">${opts([["all","Alle offenen Zeiträume"],["free","Noch nicht eingeplant"],["assigned","Eingeplant"],["archive","Archiv"]],referenceMode)}</select></label></div>`;
  const sprintOpts=[["*","Alle Zeiträume"],["flow","Fortlaufend"],...P.sprints.filter(x=>x.board===pickBoard).sort((a,b)=>a.start.localeCompare(b.start)).map(s=>[s.id,s.title+" · "+E.states[s.status]])];
  html("subnav",`<div class="row"><label><span class="sr">Board</span><select id="boardPicker">${opts(choices(P.boards),pickBoard)}</select></label>
    ${route==="board"?'<label><span class="sr">Sprint</span><select id="sprintPicker">'+opts(sprintOpts,pickSprint)+'</select></label>':""}
    ${miniButton("boardMenu","Boardoptionen",pickBoard,"dots","filled")}</div>${tabs}`);
  show("subnav");show("filters");
  const count=Object.entries(filter).filter(([k,v])=>!["q","collapsed","from","to"].includes(k)&&!!v).length;
  html("filters",`<div class="row fill">
    <input id="quick" type="search" autocomplete="off" placeholder="Karten durchsuchen" aria-label="Karten durchsuchen" value="${esc(filter.q)}">
    <label><span class="sr">Label</span><select id="filterByTag">${opts(choices(P.labels,"Alle Labels"),filter.label)}</select></label>
    <label><span class="sr">Zugewiesen</span><select id="filterByPerson">${opts([...choices(P.members.filter(p=>!p.archived),"Alle Personen"),["none","Nicht zugewiesen"]],filter.owner)}</select></label>
    </div><div class="row">${action("filter","Filter"+(count?" · "+count:""),"",count?"soft":"")}
    ${count||filter.q?action("clearFilter","Zurücksetzen","","text-btn"):""}${writeOK()?action("bulk","Auswählen"+(chosenCards.size?" · "+chosenCards.size:""),"",bulkOpen?"soft":"quiet"):""}
    ${route==="backlog"&&writeOK()?action("newBucket","+ Bereich","","soft"):""}</div>`);
}
function filterDialog(){
  const saved=flag("filterSets",[]);
  edit("Filter",`<div class="two">
    ${selectField("Label","fTag",choices(P.labels,"Alle Labels"),filter.label)}
    ${selectField("Zugewiesen","fWho",[...choices(P.members.filter(p=>!p.archived),"Alle Personen"),["none","Nicht zugewiesen"]],filter.owner)}
    ${selectField("Kartentyp","fKind",[["","Alle"],...Object.entries(E.kinds)],filter.kind)}
    ${selectField("Priorität","fPrio",[["","Alle"],...Object.entries(E.priority)],filter.prio)}
    ${selectField("Release","fRel",choices(P.releases,"Alle"),filter.release)}
    ${selectField("Fälligkeit","fDue",[["","Alle"],["late","Überfällig"],["today","Heute"],["week","Rest der Woche"],["soon","Nächste drei Tage"],["span","Von … bis …"],["none","Ohne Datum"]],filter.due)}</div>
    <div class="two" id="span">${dateField("Ab","fFrom",filter.from)}${dateField("Bis","fTo",filter.to)}</div>
    ${checkField("Nur blockierte Arbeit","fBlock",filter.blocked)}
    ${checkField("Erledigte ausblenden","fDone",filter.excludeDone)}
    ${lineField("Als persönlichen Filter speichern, optional","fName","",'maxlength="55"')}
    ${saved.length?'<div class="stack tight" id="savedFilters"><h3>Gespeichert</h3>'+saved.map((s,i)=>'<div class="line"><button type="button" class="fill" data-load="'+i+'">'+esc(s.name)+'</button><button type="button" data-delete="'+i+'" class="danger" aria-label="Filter '+esc(s.name)+' löschen">Löschen</button></div>').join("")+'</div>':""}`,()=>{
    if(textOf("fDue")==="span"&&textOf("fTo")&&textOf("fFrom")>textOf("fTo"))throw Error("Das Ende liegt vor dem Beginn.");
    Object.assign(filter,{label:textOf("fTag"),owner:textOf("fWho"),kind:textOf("fKind"),prio:textOf("fPrio"),release:textOf("fRel"),due:textOf("fDue"),from:textOf("fFrom"),to:textOf("fTo"),blocked:$("fBlock").checked,excludeDone:$("fDone").checked});
    const name=clean(textOf("fName"),55);if(name)pref("filterSets",[{name,filter},...saved.filter(s=>s.name!==name)].slice(0,40));
    render();
  },{cta:"Anwenden"});
  const adjust=()=>show("span",textOf("fDue")==="span");on("fDue","change",adjust);adjust();
  if($("savedFilters")){
    delegate("savedFilters","load",i=>{filter=saved[i].filter;dismiss();render()});
    delegate("savedFilters","delete",i=>{saved.splice(+i,1);pref("filterSets",saved);filterDialog()});
  }
}
function itemBadges(c,p=P){
  const blocked=D.blocked(p,c);
  return `<div class="badges">${c.labels.map(id=>{const t=obj("labels",id,p);return tag(t.title,t.tone)}).join("")}
    ${blocked?tag(c.blocked?"Blockiert":"Wartet","amber"):""}${["high","urgent"].includes(c.priority)?tag(E.priority[c.priority],"rose"):""}${dateTag(c,p)}</div>`;
}
const isSelected=c=>chosenCards.has(c.id);
const chooseBox=c=>bulkOpen&&writeOK()?`<label class="extra-hit"><input type="checkbox" data-select="${c.id}" aria-label="${esc(keyOf(c))} auswählen" ${tickMark(isSelected(c))}></label>`:"";
function itemCard(c){
  const tasks=D.child(P,c),complete=tasks.filter(t=>done(t)).length,comments=P.comments.filter(x=>x.item===c.id).length,
    files=P.files.filter(x=>x.item===c.id).length,flagged=D.blocked(P,c);
  const links=c.links.length,hours=hoursFor(c);
  const tags=c.labels.map(id=>{const t=obj("labels",id);return tag(t.title,t.tone)}).join("");
  return `<article class="card" data-drag="${c.id}" draggable="${!!writeOK()&&!bulkOpen}" data-block="${flagged}" data-selected="${isSelected(c)}">
    <div class="handle"><span>${keyOf(c)} · ${E.kinds[c.kind]}</span>${flagged?'<span title="Wartet auf Erledigung" role="img" aria-label="Blockiert">⌛</span>':""}</div>
    ${tags?'<div class="badges">'+tags+'</div>':""}
    <button class="bigLink" type="button" data-act="card" data-ref="${c.id}" data-focus="card${c.id}" aria-label="${esc(labelItem(c))}">${esc(c.title)}</button>
    ${bulkOpen?chooseBox(c):miniButton("cardMenu","Aktionen für "+keyOf(c),c.id,"dots","extra-hit")}
    ${c.parent?'<p class="minor">Zu '+esc(keyOf(getItem(c.parent)))+'</p>':""}
    ${flagged||["high","urgent"].includes(c.priority)?'<div class="badges">'+(flagged?tag(c.blocked||"Abhängigkeit offen","amber"):"")+(["high","urgent"].includes(c.priority)?tag(E.priority[c.priority],"rose"):"")+'</div>':""}
    ${tasks.length?`<div class="task-bar">${action("tabTasks",complete+" / "+tasks.length,c.id,"quiet",'aria-label="Aufgaben von '+keyOf(c)+' · '+complete+' / '+tasks.length+' erledigt"')}${progress(complete,tasks.length,"Aufgaben von "+keyOf(c))}</div>`:""}
    ${c.due||comments||files||links||hours?`<div class="row minor">
      ${dateTag(c)}${comments?icon("chat",16)+comments:""}${files?icon("clip",16)+files:""}${links?icon("link",16)+links:""}${hours&&P.meta.trackHours?fmtNum(hours,2)+" h":""}</div>`:""}
    <div class="line"><span class="points">${c.parent?fmtNum(c.estimate)+" h":fmtNum(c.points)+" SP"}</span>${badges(c.owners)||'<span class="minor">Nicht zugewiesen</span>'}</div>
  </article>`;
}
function itemLine(c,opts={}){
  const drag=opts.drag&&writeOK()&&!bulkOpen;
  return `<div class="rowItem ${done(c)?"done":D.blocked(P,c)?"dashed":""}" ${opts.drag?'data-drag="'+c.id+'" draggable="'+!!drag+'"':""}>
    ${opts.select&&bulkOpen&&writeOK()?'<label class="check"><input type="checkbox" data-select="'+c.id+'" aria-label="'+esc(keyOf(c))+' auswählen" '+tickMark(isSelected(c))+'></label>':""}
    ${opts.tick&&writeOK()?'<label class="check"><input type="checkbox" data-check="'+c.id+'" aria-label="'+keyOf(c)+' erledigt" '+tickMark(done(c))+'></label>':""}
    <div class="fill"><button type="button" data-act="card" data-ref="${c.id}" data-focus="card${c.id}" class="bigLink"><span class="faint">${keyOf(c)}</span><span class="title">${esc(c.title)}</span></button>
    ${itemBadges(c)}</div>
    <div class="row compact">${badges(c.owners)}${tag(col(c).title,col(c).tone)}
    <span class="points">${c.parent?fmtNum(c.estimate)+" h":fmtNum(c.points)+" SP"}</span>
    ${miniButton("cardMenu","Aktionen für "+keyOf(c),c.id,"dots")}</div>
  </div>`;
}
function hoursFor(c,p=P){
  const ids=new Set([c.id,...D.child(p,c).map(t=>t.id)]);
  return p.times.filter(h=>ids.has(h.item)).reduce((n,t)=>n+t.minutes,0)/60;
}
function bucketBlock(b,list,interactive=true){
  const collapsed=filter.collapsed?.includes(b.id);
  return `<section class="panel bucket" data-drop="bucket" data-id="${b.id}">
    <div class="bar"><div class="row compact">
      <button class="quiet" type="button" data-act="foldBucket" data-ref="${b.id}" aria-expanded="${!collapsed}">${icon(collapsed?"forward":"downArrow",17)}
        <span class="labelDot" data-tone="${esc(b.tone)}">${esc(b.title)}</span>${tag(list.length)}</button>
      <span class="faint">${fmtNum(list.reduce((n,c)=>n+c.points,0))} SP</span></div>
      ${interactive&&writeOK()?'<div class="row">'+action("bucketAdd","+ Karte",b.id,"text-btn")+miniButton("bucketEdit","Bereich "+b.title+" bearbeiten",b.id,"edit")+'</div>':""}
    </div>
    ${collapsed?"":(b.note?'<p class="note">'+esc(b.note)+'</p>':"")+(list.length?list.map(c=>itemLine(c,{drag:interactive,select:true})).join(""):'<p class="note">Keine Karten in dieser Ansicht.</p>')}
  </section>`;
}
let bulkOpen=false;
function selectionHTML(){
  if(!bulkOpen||!writeOK())return "";
  return `<div id="selection"><b>${chosenCards.size} ausgewählt</b>${action("chooseAll","Alle sichtbaren") }${action("pickNone","Leeren")}
    ${chosenCards.size?action("editMany","Gemeinsam bearbeiten","","primary"):""}${action("bulk","Fertig","","text-btn")}</div>`;
}
function goMany(){
  const all=[...chosenCards].map(getItem).filter(Boolean);
  if(!all.length)return;
  edit("Auswahl bearbeiten",`<p>${all.length} Einträge. Nur gewählte Felder ändern sich. Alle Änderungen werden in einem Schritt geprüft.</p>
    <div class="two">${selectField("Spalte","mvCol",choices(columnList(),"Beibehalten"),"")}
    ${selectField("Sprint","mvSpr",[["","Beibehalten"],["free","Ohne Sprint"],...choices(P.sprints.filter(s=>s.board===pickBoard&&s.status!=="closed"))],"")}
    ${selectField("Person ergänzen","mvOwner",choices(P.members.filter(x=>!x.archived),"Beibehalten"),"")}
    ${selectField("Label ergänzen","mvLabel",choices(P.labels,"Beibehalten"),"")}</div>
    ${checkField("Auswahl archivieren","mvArchive",false)}`,async()=>{
    const archive=$("mvArchive").checked,owner=textOf("mvOwner"),label=textOf("mvLabel"),sprint=textOf("mvSpr");
    if(archive&&!await askConfirm("Auswahl archivieren?",all.length+" Einträge werden mit ihren Teilaufgaben aus der aktiven Ansicht entfernt.","Archivieren"))return false;
    const steps=all.map(c=>patch("items",c,{...(textOf("mvCol")?{col:textOf("mvCol")}:{ }),
      ...(sprint&&!c.parent?{sprint:sprint==="free"?"":sprint}:{}),...(owner?{owners:[...new Set([...c.owners,owner])]}:{}),
      ...(label?{labels:[...new Set([...c.labels,label])]}:{}),...(archive?{archived:true}:{})}));
    if(!await commit(steps))return false;
    chosenCards.clear();bulkOpen=false;render();
  });
}
function backlogView(){
  filterControls();
  const main=P.items.filter(c=>c.board===pickBoard&&!c.parent&&matches(c));
  itemsInView=main.filter(c=>referenceMode==="archive"?c.archived:!c.archived&&(referenceMode==="free"?!c.sprint:referenceMode==="assigned"?!!c.sprint:obj("sprints",c.sprint)?.status!=="closed")).sort(D.order);
  return selectionHTML()+'<div class="stack">'+P.buckets.slice().sort(D.rank).map(b=>bucketBlock(b,itemsInView.filter(c=>c.bucket===b.id))).join("")+'</div>';
}
function boardView(){
  filterControls();
  const isTask=boardLook==="tasks",cards=D.activeItems(P).filter(c=>c.board===pickBoard&&(pickSprint==="*"||(!c.sprint&&pickSprint==="flow")||c.sprint===pickSprint));
  const list=itemsInView=cards.filter(c=>(isTask?c.parent:boardLook==="list"||!c.parent)&&matches(c)).sort(D.order);
  const s=obj("sprints",pickSprint);
  const header=s?`<div class="line boardHeader" style="margin-bottom:.85rem">
    <span class="note">${esc(s.goal||s.title)} · ${fmtDay(s.start)} – ${fmtDay(s.end)}</span>
    <div class="row">${tag(fmtNum(D.sprintSummary(P,s.id).earned)+" / "+fmtNum(D.sprintSummary(P,s.id).points)+" SP","mint")}${action("burn","Burndown",s.id,"text-btn")}</div></div>`:"";
  if(boardLook==="list")return header+selectionHTML()+asTable(list);
  return header+selectionHTML()+`<div class="boards" data-preserve="kanban" tabindex="0" role="region" aria-label="Board mit Spalten, seitlich verschiebbar">${columnList().map(c=>{
    const inColumn=list.filter(x=>x.col===c.id),used=D.primary(P).filter(x=>x.col===c.id).length;
    return `<section class="column" data-drop="col" data-id="${c.id}" aria-label="${esc(c.title)}">
      <header class="colHead"><h2><span class="labelDot" data-tone="${esc(c.tone)}">${esc(c.title)}</span><span class="num">${inColumn.length}</span></h2>
      ${manager()?miniButton("column","Spalte "+c.title+" bearbeiten",c.id):""}</header>
      ${c.wip&&!isTask?tag((used>=c.wip?"Limit erreicht · ":"Board · ")+used+" / "+c.wip,used>=c.wip?"amber":"stone"):""}
      ${inColumn.map(itemCard).join("")||'<p class="empty">Keine passenden '+(isTask?"Aufgaben":"Karten")+'</p>'}
      ${writeOK()&&s?.status!=="closed"?action(isTask?"addTaskTo":"colAdd",isTask?"+ Aufgabe":"+ Karte",c.id,"quiet",'aria-label="'+(isTask?"Aufgabe":"Karte")+' in '+esc(c.title)+' anlegen"'):""}
    </section>`;
  }).join("")}</div>`;
}
function asTable(list){
  const headings={no:"Nr.",title:"Titel",col:"Status",owners:"Team",due:"Fällig",points:"SP",hours:"Zeit"};
  if(!P.meta.trackHours)delete headings.hours;
  const val=(c,k)=>k==="col"?col(c).title:k==="owners"?c.owners.map(id=>person(id)).join(", "):k==="hours"?hoursFor(c):c[k];
  list=[...list].sort((a,b)=>{
    const x=val(a,sortKey),y=val(b,sortKey);
    return direction*(typeof x==="number"&&typeof y==="number"?x-y:String(x??"").localeCompare(String(y??""),"de",{numeric:true,sensitivity:"base"}));
  });
  return `<div class="tableWrap panel" role="region" tabindex="0" aria-label="Sortierbare Kartenliste" data-preserve="table">
    <table><thead><tr>${Object.entries(headings).map(([k,t])=>`<th aria-sort="${sortKey===k?(direction>0?"ascending":"descending"):"none"}">${action("sort",t+(sortKey===k?(direction>0?" ↑":" ↓"):""),k,"quiet")}</th>`).join("")}<th>Aktion</th></tr></thead>
    <tbody>${list.map(c=>`<tr><td>${bulkOpen&&writeOK()?'<label class="check"><input type="checkbox" data-select="'+c.id+'" aria-label="'+keyOf(c)+' auswählen" '+tickMark(isSelected(c))+'>'+keyOf(c)+'</label>':keyOf(c)}</td>
    <td>${action("card",c.title,c.id,"bigLink",named(labelItem(c)))}</td><td>${tag(col(c).title,col(c).tone)}</td><td>${esc(val(c,"owners")||"–")}</td><td>${fmtDay(c.due,true)}</td><td>${fmtNum(c.points)}</td>${P.meta.trackHours?"<td>"+fmtNum(hoursFor(c),2)+" h</td>":""}<td>${miniButton("cardMenu","Aktionen für "+keyOf(c),c.id)}</td></tr>`).join("")}</tbody></table>
    ${list.length?"":empty("Nichts gefunden","Prüfe die Filter und den Zeitraum.")}</div>`;
}
function canMove(c){return writeOK()&&c&&!c.archived}
function moveSteps(c,type,id,before=""){
  if(!canMove(c))throw Error("Verschieben ist hier nicht möglich.");
  const update={};
  if(type==="col")update.col=id;
  if(type==="bucket")update.bucket=id;
  if(type==="sprint"){if(c.parent)throw Error("Ziehe die Hauptkarte.");update.sprint=id==="free"?"":id}
  const dest={...c,...update};
  const peers=P.items.filter(t=>!t.archived&&t.id!==c.id&&!!t.parent===!!c.parent&&t.board===dest.board&&
    (type==="bucket"?t.bucket===dest.bucket:type==="sprint"?t.sprint===dest.sprint:t.col===dest.col&&t.sprint===dest.sprint)).sort(D.order);
  let loc=peers.findIndex(x=>x.id===before);if(loc<0)loc=peers.length;
  const prev=peers[loc-1]?.order,after=peers[loc]?.order;
  update.order=prev===undefined?(after??1024)-1024:after===undefined?prev+1024:(prev+after)/2;
  if(update.order===prev||update.order===after){
    peers.splice(loc,0,c);
    return peers.map((t,i)=>patch("items",t,{...(t===c?update:{}),order:i*1024}));
  }
  return [patch("items",c,update)];
}
async function setDone(c,state){
  if(!c||state===done(c))return;
  const dest=columnList(c.board).find(x=>x.lane===(state?"done":"todo"));
  if(!dest)return;
  if(state&&D.child(P,c).some(t=>!done(t))&&!await askConfirm("Hauptkarte abschließen?","Es gibt noch offene Aufgaben. Sie behalten ihren eigenen Stand.","Nur Karte abschließen",false))return false;
  await commit(patch("items",c,{col:dest.id}));
}
function moveMenu(c){
  const parents=!!c.parent;
  edit("Verschieben · "+keyOf(c),`<p>${esc(c.title)}</p>
    ${selectField("Spalte","moveTo",choices(columnList(c.board)),c.col)}
    ${parents?"":selectField("Bereich","moveBucket",choices(P.buckets),c.bucket)+selectField("Sprint","moveSprint",choices(P.sprints.filter(s=>s.board===c.board&&(s.status!=="closed"||s.id===c.sprint)),"Fortlaufend"),c.sprint)}
    ${selectField("Position","moveWhere",[["keep","Beibehalten"],["first","Ganz nach oben"],["last","Ganz nach unten"],...P.items.filter(t=>!t.archived&&t.board===c.board&&!!t.parent===parents&&t!==c).map(x=>[x.id,"Vor "+labelItem(x)])],"keep")}`,async()=>{
    const update={col:textOf("moveTo")};if(!parents)Object.assign(update,{bucket:textOf("moveBucket"),sprint:textOf("moveSprint")});
    const pos=textOf("moveWhere");
    if(pos==="keep")return commit(patch("items",c,update));
    const type=route==="backlog"&&!parents?"bucket":"col",other=getItem(pos);
    if(other){if(type==="bucket")update.bucket=other.bucket;else{update.col=other.col;if(!parents)update.sprint=other.sprint}}
    const refs=P.items.filter(t=>!t.archived&&t.id!==c.id&&t.board===c.board&&!!t.parent===parents&&(type==="bucket"?t.bucket===update.bucket:t.col===update.col&&t.sprint===(update.sprint??c.sprint))).sort(D.order);
    const data=moveSteps(c,type,update[type],pos==="first"?refs[0]?.id:pos);
    const op=data.find(x=>x.id===c.id);
    Object.assign(op,patch("items",c,{...op.data,...update}));
    return commit(data);
  },{cta:"Verschieben"});
}
function boardMenu(id){
  const b=obj("boards",id);
  modal(b.title,`<p class="note">${esc(b.note||"Organisiere Karten in Spalten und ziehe sie in die gewünschte Reihenfolge. Über das Kartenmenü kannst du auch mit der Tastatur verschieben.")}</p>
   <div class="grid">${action("navigate","Abhängigkeiten","graph")}${action("navigate","Kennzahlen","report")}${action("navigate","Teambericht","updates")}${action("navigate","Backlog","backlog")}
     ${manager()?action("editBoard","Board bearbeiten",b.id)+action("editBoard","+ Board")+action("column","+ Spalte")+action("navigate","Regeln","rules"):""}
   </div>`);
}
function catalogEditor(area,ref=""){
  const row=ref?obj(area,ref):null,old=row||{id:uid(),title:"",note:"",rank:Date.now(),tone:"blue",board:pickBoard,wip:0,lane:"doing"};
  const col=area==="cols",label=area==="labels";
  const list=(col?columnList():P[area]).slice().sort(D.rank),idx=row?list.indexOf(row):-1;
  const count=P.items.filter(c=>area==="cols"?c.col===ref:area==="boards"?c.board===ref:label?c.labels.includes(ref):c.bucket===ref).length;
  edit(D.names[area]+(row?" bearbeiten":" anlegen"),`
    ${lineField("Bezeichnung","editTitle",old.title,'maxlength="85" required autofocus')}
    ${!col&&!label?textField("Beschreibung","editNote",old.note):""}
    ${area!=="boards"?selectField("Farbe","editTone",Object.entries(E.colors),old.tone):""}
    ${col?selectField("Statusgruppe","lane",Object.entries(E.lanes),old.lane)+numberField("Maximal aktive Hauptkarten · 0 ohne Limit","wip",old.wip,0,9999)+'<p class="note">Das Limit zählt Hauptkarten der Spalte über alle Sprints hinweg. Bei Überschreitung wird die Änderung abgelehnt.</p>':""}
    ${!label&&row?selectField("Position","newRank",list.map((v,i)=>[i,(i+1)+" · "+v.title]),idx):""}
    ${row?'<p class="note">'+count+' zugeordnete Einträge einschließlich Archiv. Nur leere Einträge ohne weitere Verwendung können entfernt werden.</p>':""}`,async()=>{
    const title=textOf("editTitle");
    if(list.some(x=>x.id!==ref&&fold(x.title)===fold(title)))throw Error("Name bereits vergeben.");
    const doc={...old,title};
    if($("editTone"))doc.tone=textOf("editTone");if($("editNote"))doc.note=textOf("editNote");
    if(col){doc.lane=textOf("lane");doc.wip=+$("wip").value}
    const ops=[row?patch(area,row,doc):add(area,doc)];
    if(!row&&area==="boards")for(const [i,lane] of ["todo","doing","done"].entries())ops.push(add("cols",{title:E.lanes[lane],lane,board:doc.id,tone:["stone","indigo","mint"][i],wip:0,rank:i*100}));
    if($("newRank")&&+$("newRank").value!==idx){
      const a=list.slice();a.splice(idx,1);a.splice(+$("newRank").value,0,row);a.forEach((v,i)=>ops.push(patch(area,v,{rank:i*100})));
    }
    const ok=await commit(ops);
    if(ok&&area==="boards"&&!row){pickBoard=doc.id;pickSprint="*";go("board")}
    return ok;
  },{left:row?'<button type="button" class="danger" id="removeRow" '+(count?"disabled":"")+'>Entfernen</button>':""});
  if(row)click("removeRow",()=>actSafely(async()=>{
    if(!await askConfirm("Entfernen?",old.title+" aus dem Projekt entfernen?"))return;
    const steps=area==="boards"?[...columnList(row.id).map(c=>drop("cols",c)),drop(area,row)]:[drop(area,row)];
    if(await commit(steps))dismiss();
  }));
}
function setupBoard(){
  on("filters","input",e=>{if(e.target.id==="quick"){filter.q=e.target.value;render()}});
  on("filters","change",e=>{if(e.target.id==="filterByTag"){filter.label=e.target.value;render()}if(e.target.id==="filterByPerson"){filter.owner=e.target.value;render()}});
  on("subnav","change",e=>{
    if(e.target.id==="boardPicker"){pickBoard=e.target.value;resetChoice(true)}
    if(e.target.id==="sprintPicker"){pickSprint=e.target.value;chosenCards.clear()}
    if(e.target.id==="where")referenceMode=e.target.value;
    render();
  });
  const cleanDrag=()=>{$$("[data-hover],[data-before]").forEach(el=>{delete el.dataset.hover;delete el.dataset.before})};
  on("workspace","dragstart",e=>{
    const v=e.target.closest("[data-drag]");if(!v||!writeOK()||bulkOpen)return e.preventDefault();
    dragging={id:v.dataset.drag,doc:P.id,original:getItem(v.dataset.drag)};
    e.dataTransfer.setData("text/plain",keyOf(dragging.original));e.dataTransfer.effectAllowed="move";
  });
  on("workspace","dragend",()=>{cleanDrag();dragging=null});
  on("workspace","dragover",e=>{
    const zone=e.target.closest("[data-drop]");if(!zone||!dragging)return;
    cleanDrag();e.preventDefault();e.dataTransfer.dropEffect="move";zone.dataset.hover="true";
    const before=e.target.closest("[data-drag]");if(before&&before.dataset.drag!==dragging.id)before.dataset.before="true";
  });
  on("workspace","drop",e=>{
    e.preventDefault();const zone=e.target.closest("[data-drop]"),before=e.target.closest("[data-drag]")?.dataset.drag,here=dragging;
    cleanDrag();dragging=null;if(!zone||!here||P.id!==here.doc||here.id===before)return;
    actSafely(async()=>{await commit(moveSteps(here.original,zone.dataset.drop,zone.dataset.id,before))});
  });
  on("workspace","change",e=>{
    const t=e.target,d=t.dataset;
    if(d.select){if(t.checked)chosenCards.add(d.select);else chosenCards.delete(d.select);render();$$("[data-select]").find(b=>b.dataset.select===d.select)?.focus({preventScroll:true})}
    if(d.check)actSafely(()=>setDone(getItem(d.check),t.checked)).then(()=>render());
    if(t.id==="calendarDate"){calAnchor=t.value||day();render()}
    if(t.id==="selectRetro"){retroScope=t.value;render()}
    if(t.id==="statSprint"){statScope=t.value;render()}
    if(t.id==="subStatus"){activityScope=t.value;render()}
    if(t.id==="related"||t.id==="showComplete"){graphExtra=$("related").checked;graphDone=$("showComplete").checked;render()}
    if(t.id==="workType"){personalMode=t.value;render()}
  });
}
function postRender(){
  $$("[data-action-col]").forEach(t=>{if(!writeOK())t.disabled=true});
  if(route==="mine")populateMine();
  if(route==="graph")drawNetwork();
  if(route==="team")renderOnline();
  if(route==="inbox")showInbox();
  if(route==="report")finishCharts();
}
function handleBoard(act,id){
  const c=getItem(id);
  switch(act){
    case "look":boardLook=id;chosenCards.clear();return render();
    case "switchBoard":pickBoard=id;resetChoice(true);return go("board");
    case "boardMenu":return boardMenu(id);
    case "column":return catalogEditor("cols",id);
    case "editBoard":return catalogEditor("boards",id);
    case "newBucket":case "bucketEdit":return catalogEditor("buckets",id);
    case "label":return catalogEditor("labels",id);
    case "bulk":bulkOpen=!bulkOpen;chosenCards.clear();return render();
    case "chooseAll":chosenCards=new Set(itemsInView.map(x=>x.id));return render();
    case "pickNone":chosenCards.clear();return render();
    case "editMany":return goMany();
    case "foldBucket":filter.collapsed=filter.collapsed.includes(id)?filter.collapsed.filter(x=>x!==id):[...filter.collapsed,id];return render();
    case "filter":return filterDialog();
    case "clearFilter":return resetFilter();
    case "sort":direction=sortKey===id?-direction:1;sortKey=id;return render();
    case "colAdd":return openCard(null,{col:id});
    case "bucketAdd":return openCard(null,{bucket:id,sprint:""});
    case "addTaskTo":return selectParent(id);
    case "move":return moveMenu(c);
    case "toggle":return setDone(c,!done(c));
    default:return false;
  }
}
