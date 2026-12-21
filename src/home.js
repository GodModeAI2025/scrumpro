let orgFilter="",projKind="all",allTasks=[];
function drawSide(){
  if(!P)return;
  const row=projectRow(),space=spaces.find(s=>s.id===row?.space),org=orgs.find(o=>o.id===space?.org);
  say("curOrg",myArea()?org?.name||"Lokal":gate?"Webprojekt":"Online-Raum");say("curSpace",myArea()?space?.name||"Privat":"Geteilt");
  say("orgLogo",initial($("curOrg").textContent));
  html("activeProject",`<span class="truncate fill">${esc(P.meta.title)}</span>${icon("select",17)}`);
  say("projectCrumb",P.meta.title);say("userName",person(me));say("userRole",E.roles[role()]);
  html("avatar",avatar(me));
  html("deskNav",navHTML(["home","mine","inbox"]));
  html("projectNav",navHTML(["board","backlog","sprint","timeline","graph","release","retro","report"]));
  html("teamNav",navHTML(["team","activity","updates","rules","code","settings"]));
  show("demoTag",!!row?.sample&&myArea());show("plusProject",myArea());indicator();
}
function navHTML(kinds){
  return kinds.map(k=>`<button type="button" class="quiet" data-go="${k}" data-focus="tab${k}" aria-current="${route===k?"page":"false"}">${icon(navIcons[k],19)}${viewLabels[k]}${k==="inbox"?'<span class="tag" id="unread" hidden></span>':""}</button>`).join("");
}
function allAreas(){
  modal("Alle Ansichten",`<div class="grid" id="navAll">${Object.keys(viewLabels).map(k=>`<button data-go="${k}" class="${k===route?"soft":""}">${icon(navIcons[k])}${viewLabels[k]}</button>`).join("")}</div>
    <div class="row"><button id="manageSpace">Projekte</button><button id="editMe">Mein Profil</button><button id="navKeys">Befehle</button></div>`);
  delegate("navAll","go",k=>{dismiss();go(k)});
  click("manageSpace",projects);click("editMe",profileDialog);click("navKeys",keySheet);
}
function profileDialog(){
  if(!myArea())return teamPanel();
  const old=profile;
  const zones=Intl.supportedValuesOf?.("timeZone")||[old.tz,"UTC","Europe/Berlin","America/New_York","Asia/Tokyo"];
  edit("Mein Profil",`${lineField("Anzeigename","myName",old.name,'required maxlength="64"')}
    ${selectField("Zeitzone für Hinweise","timezone",[...new Set([old.tz,...zones])],old.tz)}
    <p class="note">Der neue Name gilt für das aktuelle und für künftige lokale Projekte. Frühere Aktivitäten behalten ihren ursprünglichen Namen.</p>
    <hr><p>Beim ersten Öffnen arbeitet die App ohne Konto. Ein optionaler eigener Webdienst ermöglicht dauerhafte Freigaben, API-Zugriff und persönliche Anmeldung.</p>
    <div class="row">${action("cloud","Webdienst und Anmeldung")}</div>`,async()=>{
    const name=textOf("myName"),tz=textOf("timezone");if(!name)throw Error("Name fehlt.");
    if(writeOK()&&!await commit(patch("members",member(),{name})))return false;
    await alterCatalog(c=>{c.profile={...old,name,tz}});drawSide();toast("Profil aktualisiert.");
  });
}
function projects(){
  if(!myArea())return teamPanel();
  if(!storeOK)return openBackup();
  const activeSpace=spaces.find(v=>v.id===projectRow()?.space);
  if(!orgFilter||!orgs.some(o=>o.id===orgFilter))orgFilter=activeSpace?.org||orgs[0].id;
  modal("Projekte und Arbeitsbereiche",`<div class="line"><div class="row"><button id="newProject" class="primary">+ Projekt</button>
    <button id="newSpace">+ Arbeitsbereich</button><button id="newOrg">+ Organisation</button></div>
    <button id="webArea" class="soft">Webdienst</button></div>
    <div class="two">${selectField("Organisation","orgSelect",choices(orgs),orgFilter)}
    ${selectField("Zeigen","projectShow",[["all","Alle Projekte"],["star","Favoriten"],["template","Vorlagen"],["closed","Archiv"]],projKind)}</div>
    <div class="row"><button id="orgAdmin">Organisation verwalten</button><button id="importFrom">Projekt importieren</button></div>
    <div class="stack" id="projectList"></div>`,{wide:true,view:"projects"});
  const showList=()=>{
    const selected=spaces.filter(s=>s.org===orgFilter);
    html("projectList",selected.map(s=>{
      const entries=library.filter(e=>e.space===s.id&&(projKind==="closed"?e.closed:!e.closed&&(projKind==="all"||e[projKind]))).sort((a,b)=>+b.star- +a.star||b.changed-a.changed);
      return `<section class="well"><div class="line"><h3>${esc(s.name)}</h3>${miniButton("changeSpace","Arbeitsbereich "+s.name+" bearbeiten",s.id,"edit")}</div>
        ${entries.map(x=>`<div class="rowItem">
          <button data-jump="${x.id}" class="bigLink fill"><strong>${esc(x.title)}${x.id===P.id?" · aktiv":""}</strong><span class="note">${esc(x.code)} · ${x.count} ${x.count===1?"Karte":"Karten"} · ${esc(E.types[x.mode])}</span></button>
          ${x.sample?tag("Beispiel","amber"):""}${x.template?tag("Vorlage","mint"):""}
          <div class="row">${miniButton("star",(x.star?"Favorit lösen":"Favorit setzen")+" · "+x.title,x.id,x.star?"starFill":"star")}
          ${miniButton("place","Projekt "+x.title+" verschieben",x.id,"forward")}</div></div>`).join("")||'<p class="note">Keine Projekte in dieser Auswahl.</p>'}
        </section>`;
    }).join("")||"<p>Noch kein Arbeitsbereich.</p>");
  };
  showList();
  click("newProject",()=>newProject(activeSpace?.org===orgFilter?activeSpace?.id:spaces.find(s=>s.org===orgFilter)?.id));
  click("webArea",cloudMenu);click("newSpace",()=>workspaceForm());click("newOrg",()=>orgForm());click("orgAdmin",()=>orgForm(orgs.find(o=>o.id===orgFilter)));
  click("importFrom",openBackup);
  on("orgSelect","change",()=>{orgFilter=textOf("orgSelect");showList()});on("projectShow","change",()=>{projKind=textOf("projectShow");showList()});
  delegate("projectList","jump",id=>actSafely(()=>changeProject(id)));
}
function orgForm(org){
  const current=org||{id:uid(),name:"",people:[],quota:0,domain:"",budget:0};
  edit(org?"Organisation verwalten":"Neue Organisation",`
    ${lineField("Bezeichnung","orgName",current.name,'required maxlength="90"')}
    ${lineField("E-Mail-Domäne für die Planung, optional","orgDomain",current.domain,'maxlength="140" placeholder="team.example"')}
    <div class="two">${numberField("Monatsbudget in Euro","orgBudget",current.budget||0,0,1e9,.01)}${numberField("KI-Anfragen pro Monat","orgQuota",current.quota||0,0,1e6)}</div>
    <p class="note">Null bedeutet kein lokales Limit. Die Angaben dienen deiner Kostenplanung. Es werden keine Zahlungen ausgelöst und keine Zugänge über die Domäne erteilt.</p>
    <details><summary>Organisationsteam</summary><div id="orgPeople" class="stack tight"></div>
      <button type="button" id="addColleague">+ Person</button><p class="note">Eine lokale Rollenliste für die Planung. Projektberechtigungen werden im Team oder im Webdienst vergeben.</p></details>
    <p class="note">${spaces.filter(s=>s.org===current.id).length} Arbeitsbereiche · ${library.filter(e=>spaces.some(s=>s.id===e.space&&s.org===current.id)).length} Projekte · ${usedAI(current.id)} KI-Aufrufe auf diesem Gerät im laufenden Monat</p>`,async()=>{
    const name=textOf("orgName"),domain=textOf("orgDomain");if(!name)throw Error("Bitte eine Bezeichnung eintragen.");
    const people=$$("#orgPeople article").map(e=>({id:e.dataset.id,name:e.querySelector("input").value.trim(),role:e.querySelector("select").value})).filter(x=>x.name);
    const value={...current,name,domain,people,quota:+$("orgQuota").value,budget:+$("orgBudget").value};
    await alterCatalog(c=>{if(org)c.orgs=c.orgs.map(o=>o.id===org.id?value:o);else{c.orgs.push(value);c.spaces.push({id:uid(),name:"Projekte",org:value.id})}});
    orgFilter=value.id;drawSide();
  },{wide:true,after:projects,cancel:projects});
  const newPerson=(a={id:uid(),name:"",role:"member"})=>{
    const row=document.createElement("article");row.className="two";row.dataset.id=a.id;
    row.innerHTML=`<label>Name<input type="text" value="${esc(a.name)}" maxlength="70"></label><label>Rolle<select>${opts([["admin","Administration"],["users","Personen"],["billing","Abrechnung"],["member","Mitglied"]],a.role)}</select></label>`;
    $("orgPeople").append(row);
  };
  current.people?.forEach(newPerson);click("addColleague",()=>newPerson());
}
function workspaceForm(s){
  edit(s?"Arbeitsbereich ändern":"Arbeitsbereich anlegen",lineField("Bezeichnung","wsName",s?.name,'required maxlength="90"')+selectField("Organisation","wsOrg",choices(orgs),s?.org||orgFilter),async()=>{
    const title=textOf("wsName"),org=textOf("wsOrg");if(!title)throw Error("Bezeichnung fehlt.");
    if(s&&s.org!==org&&!await askConfirm("Arbeitsbereich verschieben?",library.filter(p=>p.space===s.id).map(p=>p.title).join(", ")+" wechselt die Organisation. Individuelle Zugriffseinstellungen bleiben erhalten.","Verschieben",false))return false;
    await alterCatalog(c=>{const dest=s?c.spaces.find(x=>x.id===s.id):{id:uid()};Object.assign(dest,{name:title,org});if(!s)c.spaces.push(dest)});
    orgFilter=org;drawSide();
  },{after:projects,cancel:projects});
}
function placeProject(id){
  const r=projectRow(id);if(!r)return;
  const rows=spaces.map(s=>[s.id,orgs.find(o=>o.id===s.org)?.name+" / "+s.name]);
  edit("Projekt verschieben",`<p>${esc(r.title)} bleibt mit seiner bisherigen Mitgliederliste und den Dateien auf diesem Gerät.</p>
    ${selectField("Ziel","dest",rows,r.space)}`,async()=>{
    const dest=textOf("dest");await alterCatalog(c=>{c.projects.find(p=>p.id===id).space=dest});
    orgFilter=spaces.find(s=>s.id===dest).org;drawSide();
  },{cta:"Verschieben",after:projects,cancel:projects});
}
function newProject(space){
  if(!myArea())return;
  space=space||projectRow()?.space||spaces[0]?.id;
  edit("Projekt anlegen",`${lineField("Titel","createTitle","",'required maxlength="95" autofocus')}
    <div class="two">${lineField("Kürzel","createCode","",'required minlength="2" maxlength="10" pattern="[a-zA-Z][a-zA-Z0-9]{1,9}"')}
    ${selectField("Arbeitsweise","mode",Object.entries(E.types),"hybrid")}</div>
    ${selectField("Arbeitsbereich","createSpace",spaces.map(s=>[s.id,orgs.find(o=>o.id===s.org)?.name+" / "+s.name]),space)}
    <label>Startpunkt<select id="template"></select></label>
    <p id="templateNote" class="note"></p>
    <p class="note">Ein privates Projekt startet bei dir. Über „Teilen“ lässt du weitere Personen zu.</p>`,async()=>{
    const title=textOf("createTitle"),code=textOf("createCode").toUpperCase(),space=textOf("createSpace"),temp=textOf("template");
    if(!title)throw Error("Ein Titel fehlt.");
    if(library.some(e=>e.code===code&&e.space===space))throw Error("Dieses Kürzel ist im Arbeitsbereich schon vergeben.");
    if(online()&&!await askConfirm("Online-Raum beenden?","Beim Wechsel wird die Verbindung aller Gäste getrennt.","Wechseln",false))return false;
    const project=temp?D.fromTemplate(await docLocal(temp),profile,title,code):D.createProject(title,code,profile,textOf("mode"));
    await persistProject(project,space);
    if(localMeet)endMeeting();await changeProject(project.id);
  },{cta:"Projekt erstellen"});
  function update(){
    const org=spaces.find(s=>s.id===textOf("createSpace"))?.org;
    const list=library.filter(e=>!e.closed&&e.template&&spaces.some(s=>s.id===e.space&&s.org===org));
    html("template",opts([["","Leeres Projekt"],...list.map(e=>[e.id,e.title+" · "+e.count+" Karten"])],""));preview();
  }
  async function preview(){
    const id=textOf("template");$("mode").disabled=!!id;
    if(!id)return say("templateNote","Du kannst später jedes Projekt in den Einstellungen als Vorlage freigeben.");
    const src=await docLocal(id);if(!$("template")||textOf("template")!==id)return;
    $("mode").value=src.meta.mode;
    say("templateNote",src.sprints.filter(s=>s.status==="planned").length+" geplante Sprints. Der erste beginnt heute. Fälligkeiten werden angepasst. Mitglieder, Kommentare, Zeiten und frühere Berichte werden ausgelassen.");
  }
  on("createSpace","change",update);on("template","change",preview);update();
  on("createTitle","input",()=>{
    if($("createCode").dataset.manual)return;
    const s=fold(textOf("createTitle")).replace(/[^a-z0-9]/g,"").toUpperCase();
    $("createCode").value=(/^[A-Z]/.test(s)?s:"P"+s).slice(0,4);
  });
  on("createCode","input",()=>{$("createCode").dataset.manual="1"});
}
function projectTitle(){
  return route==="board"?obj("boards",pickBoard)?.title||"Board":viewLabels[route];
}
function homePage(){
  const cards=D.primary(P),open=cards.filter(c=>!done(c)),s=P.sprints.filter(y=>y.status==="active"),mm=scopeMetrics(cards);
  return `<div class="stack"><section class="hero">
    <span class="kicker">${esc(E.types[P.meta.mode])}</span>
    <h2>${esc(P.meta.title)}</h2><p class="note">${esc(P.meta.description||"Plane im Backlog, arbeite am Board und überprüfe die Lieferung mit dem Team.")}</p>
    <div class="row">${action("navigate","Zum Board","board")}${action("navigate","Planung öffnen","sprint")}</div>
    </section>
    <div class="tiles">${spark("Offene Karten",open.length)}${spark("Erledigte Punkte",fmtNum(mm.earned),"von "+fmtNum(mm.points))}${spark("Blockiert",mm.blocked)}${spark("Überfällig",mm.late)}</div>
    <div class="visual"><section class="panel stack"><h2>Laufende Sprints</h2>${s.map(s=>sprintTile(s)).join("")||'<p class="note">Kein laufender Sprint.</p>'}
    <h2>Boards</h2>${P.boards.map(b=>action("switchBoard",b.title+" · "+cards.filter(c=>c.board===b.id).length,b.id)).join("")}</section>
    <section class="panel stack"><h2>Letzte Änderungen</h2>${activityHTML(P.history.slice(0,6))}${action("navigate","Alle anzeigen","activity","soft")}</section></div></div>`;
}
function render(){
  if(!P)return;
  const q=$("quick"),focus=beforeOpen(),cursor=focus===q?q?.selectionStart:null;
  const oldScroll=$$("div[data-preserve]").map(el=>[el.dataset.preserve,el.scrollLeft]);
  const activeKey=focus?.dataset?.focus;
  drawSide();say("trail",viewLabels[route]);say("pageTitle",projectTitle());say("shareWord",localMeet?"Raum":gate?"Zugriff":"Teilen");
  show("actionMain",writeOK());show("mobileMenu");show("filters",false);show("subnav",false);html("subnav","");html("filters","");
  $$("#mobileTabs button").forEach(b=>b.setAttribute("aria-current",route===b.dataset.go?"page":"false"));
  const fn={home:homePage,board:boardView,backlog:backlogView,mine:myWorkView,inbox:inboxView,activity:activityView,sprint:sprintView,graph:graphView,report:reportView,timeline:calendarView,release:releasesView,retro:retroView,updates:updatesView,team:teamView,rules:rulesView,settings:settingsView,code:integrationsView}[route];
  html("workspace",fn?fn():"");refreshBadges();postRender();
  for(const [k,left] of oldScroll){const el=$$("div[data-preserve]").find(d=>d.dataset.preserve===k);if(el)el.scrollLeft=left}
  if(!box.open&&cursor!=null&&$("quick")){$("quick").focus({preventScroll:true});$("quick").setSelectionRange(cursor,cursor)}
  else if(!box.open&&activeKey)($$("[data-focus]").find(n=>n.dataset.focus===activeKey))?.focus({preventScroll:true});
}
function go(k){
  if(k==="more")return allAreas();
  if(k==="create")return openCard();
  if(!Object.hasOwn(viewLabels,k))return;
  dismiss();route=k;chosenCards.clear();resetFilter(false);render();window.scrollTo(0,0);$("appScroll").scrollTop=0;$("pageTitle").focus({preventScroll:true});
}
