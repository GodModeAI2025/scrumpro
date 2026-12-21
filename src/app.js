const features={
  webmcp:{name:"scrumpro_status",description:"Liest nur die Anzahl offener, abgeschlossener und blockierter Karten sowie aktiver Sprints",
    privacy:"Keine Namen, Texte, Anhänge, Projektkennungen oder Einladungscodes.",example:"Wie viele Karten warten gerade auf andere Arbeit und wie viele Sprints sind aktiv?",
    read:()=>{const m=scopeMetrics(D.primary(P));return {open:m.total-m.finished,complete:m.finished,blocked:m.blocked,activeSprints:P.sprints.filter(s=>s.status==="active").length}}},
  check:()=>[["Dateien verarbeiten",typeof fflate==="object"&&!!crypto.subtle,"Nutze HTTPS oder die lokale HTML-Datei in einem aktuellen Browser."],["Dokumentvorschau",typeof Worker==="function"&&typeof URL.createObjectURL==="function","Dateien lassen sich auch herunterladen."]],
  privacy:`<p>Lokale Projekte liegen in IndexedDB. Entwürfe, Filterpräferenzen und Erinnerungen liegen in diesem Browserprofil. Sichere ein Projekt regelmäßig als ZIP-Datei. Vertrauliche Geräte mit einem eigenen Benutzerkonto und Gerätesperre schützen.</p>
    <p>Wer im Teamraum zugelassen wird, erhält Projektinhalt, Anhänge und Verlauf. Eine Kopie lässt sich auch nach Ende des Zugangs behalten. Rollen begrenzen Änderungen am freigegebenen Stand.</p>
    <p>Für die Arbeit allein ist kein Netzwerk nötig. Nur auf deinen Wunsch werden öffentliche Git-Quellen aufgerufen, Dateien exportiert oder die angezeigten Daten für KI-Anfragen an OpenAI übermittelt. Ein persönlicher Schlüssel gilt für eine Anfrage und wird nicht gespeichert.</p>
    <p>Bei einer externen Dokumentvorschau erhält Google oder Dropbox den gewählten Freigabelink und deine Netzwerkadresse. Bestehende Anmeldungen beim Anbieter können verwendet werden. Du entscheidest vor jedem Laden. Beim eigenen Webdienst gelten die Regeln des Betreibers. Zugriff, Konten, Zeitbuchungen, Anhänge, E-Mail, Slack und Integrationen vor einer Freigabe mit dem Team abstimmen.</p>`,
  help:`<h3>Dein erstes Projekt</h3><ol>
    <li>„Lesegarten“ ist ein fiktives Beispiel. Über dem Projektnamen kannst du ein leeres Projekt oder eine Kopie aus einer Vorlage anlegen.</li>
    <li>Erstelle Karten im Backlog, schätze die Punkte und ziehe die Karten in einen Sprint. Für Kanban lässt du sie ohne Sprint.</li>
    <li>Eine Karte öffnet Aufgaben, Dateien, Kommentare, Zeiten und Bezüge. Ziehe Karten mit der Maus oder wähle „Verschieben“ im Kartenmenü.</li>
    <li>„Teilen“ bietet einen Raum mit Zugangskontrolle. Die Projektleitung bleibt dabei online. Für eine dauerhafte Zusammenarbeit kann der eigene Webdienst eingerichtet werden.</li>
    <li>Gehe zu „Auswertung“ für Fortschritt und Arbeitszeit. Sichere das Projekt zum Mitnehmen als ZIP.</li></ol>
    <p class="note">Das Beispiel nutzt ausschließlich fiktive Inhalte. Ein Stern markiert bevorzugte Projekte. Unter „Befehle“ findest du Tastaturkürzel.</p>
    <div class="row">${action("newProject","Projekt anlegen")}${action("data","Sichern und importieren")}</div>`
};
function searchProject(start=""){
  modal("Projekt durchsuchen",`${lineField("Nummer, Text, Kommentar oder Datei","masterQuery",start,'autofocus placeholder="z. B. #12 oder ein Stichwort"')}
    ${checkField("Archiv einbeziehen","searchArchive",false)}<p class="note" role="status" id="searchCount"></p>
    <div id="searchResults" class="stack tight"></div>`,{wide:true});
  function refresh(){
    const q=fold(textOf("masterQuery"));
    const hits=P.items.filter(c=>{
      if(c.archived&&!$("searchArchive").checked)return false;
      const fields=[c.title,keyOf(c),"#"+c.no,c.desc,c.criteria,...P.comments.filter(t=>t.item===c.id).map(t=>t.text),
        ...P.files.filter(t=>t.item===c.id).map(f=>[f.title,f.content,f.parts.join(" ")].join(" ")),...c.labels.map(id=>obj("labels",id).title)];
      return fold(fields.join("\n")).includes(q);
    }).sort((a,b)=>b.changed-a.changed);
    say("searchCount",hits.length+" Treffer"+(hits.length>120?" · die 120 jüngsten sind sichtbar":""));
    html("searchResults",hits.slice(0,120).map(c=>'<div class="rowItem"><div class="fill">'+action("card",labelItem(c),c.id,"bigLink")+
      '<span class="note">'+esc(obj("boards",c.board).title)+" · "+esc(col(c).title)+(c.archived?" · Archiv":"")+'</span></div>'+badges(c.owners)+'</div>').join("")||"<p>Keine passende Karte.</p>");
  }
  on("masterQuery","input",refresh);on("searchArchive","change",refresh);on("masterQuery","keydown",e=>{if(e.key==="Enter")$("searchResults").querySelector("button")?.click()});refresh();
}
function keySheet(){
  modal("Befehle und Tastatur",`<div class="stack tight">
    <p class="note">Tasten außerhalb von Eingabefeldern. In Dialogen schließt Escape die Ansicht.</p>
    ${[["Neue Karte","N","newCard"],["Suchen","/","search"],["Zum Board","B","navigate","board"],["Zum Backlog","L","navigate","backlog"],["Zu meinen Aufgaben","M","navigate","mine"],["Projekt wechseln","P","projects"],["Abhängigkeiten","G","navigate","graph"],["Sichern","S","data"],["Teilen","T","teamPanel"]].filter(([,key])=>key!=="N"||writeOK()).map(([label,key,act,ref])=>'<div class="line">'+action(act,label,ref||"","quiet")+'<kbd>'+key+'</kbd></div>').join("")}
    </div>`);
}
async function runAction(act,id,el){
  if(!P)return;
  switch(act){
    case "navigate":return go(id);
    case "newProject":if(!myArea())return teamPanel();return newProject(projectRow()?.space);
    case "projects":return projects();
    case "search":return searchProject();
    case "assistCard":return assistant("refine",id);
    case "assistTasks":return assistant("tasks",id);
    case "assistFile":return assistant("document","",id);
  }
  for(const handle of [handleBoard,handleCards,handlePlan,handleTeam,handleOffice,handleReview,handleCode,handleCloud,handleOrganization]){
    const response=await handle(act,id,el);
    if(response!==false)return;
  }
}
function setupUI(){
  $$("[data-icon]").forEach(el=>{el.innerHTML=icon(el.dataset.icon)});
  document.addEventListener("click",e=>{
    if(e.defaultPrevented)return;
    const target=e.target.closest("[data-act], [data-go]");if(!target||target.disabled||target.closest("#navAll"))return;
    if(target.dataset.go){e.preventDefault();return actSafely(()=>go(target.dataset.go))}
    if(target.dataset.act){
      e.preventDefault();actSafely(()=>runAction(target.dataset.act,target.dataset.ref||"",target));
    }
  });
  document.addEventListener("keydown",e=>{
    if(e.isComposing||e.defaultPrevented||box.open||$("decisionBox").open||e.altKey||e.ctrlKey||e.metaKey||e.repeat||!P||e.target.closest("input,textarea,select,[contenteditable=true]"))return;
    const keys={"?":keySheet,n:()=>openCard(),"/":()=>searchProject(),b:()=>go("board"),l:()=>go("backlog"),m:()=>go("mine"),p:projects,g:()=>go("graph"),s:openBackup,t:teamPanel};
    const run=keys[e.key.toLowerCase()];if(typeof run==="function"){e.preventDefault();actSafely(run)}
  });
  for(const [id,fn] of Object.entries({
    mobileMenu:allAreas,helpKeys:keySheet,switcher:projects,projectCrumb:projects,plusProject:()=>newProject(projectRow()?.space),
    activeProject:projects,myProfile:profileDialog,globalSearch:()=>searchProject(),assist:()=>assistant(),share:teamPanel,
    actionMain:()=>openCard(),manageConnection:teamPanel
  }))click(id,()=>actSafely(fn));
  on("workspace","change",e=>{
    if(e.target.id==="statRelease"){statRelease=e.target.value;render()}
    if(e.target.id==="currentBoard"){pickBoard=e.target.value;resetChoice(true);statScope="";render()}
  });
  on("workspace","input",e=>{if(e.target.id==="graphSearch"){graphQuery=e.target.value;drawNetwork()}});
  window.addEventListener("hashchange",()=>{if(P)openIncoming()});
  setupBoard();initStorage();
}
setupUI();
boot().catch(error=>{
  console.error(error);
  say("initial","Projekt konnte nicht geöffnet werden. Vorhandene Stände bleiben unverändert. "+safeError(error));show("initial");
});
