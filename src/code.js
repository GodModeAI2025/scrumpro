// Read-only imports. A reviewer selects the changes before any card is touched.
function integrationsView(){
  return `<div class="stack"><section class="panel stack">
    <div class="line"><h2>Code und Planung</h2>${manager()?action("repoEdit","+ Repository","","primary"):""}</div>
    <p>Verknüpfe Issues, Commits, Branches und Pull Requests mit dem Backlog. Eine Erwähnung wie <code>${P.meta.code}-4</code> schlägt einen Link vor. „fix ${P.meta.code}-4“ schlägt zusätzlich den Abschluss vor.</p>
    <p class="note">Nur beim Abruf kontaktiert dein Browser den Anbieter. Für nicht öffentliche Quellen dienen lokale JSON-Dateien oder der konfigurierbare Webdienst. Die Originaldaten bleiben unverändert.</p>
    ${P.repos.map(r=>`<article class="well stack tight"><div class="line"><h3>${esc(r.title)}</h3>${manager()?miniButton("repoEdit","Repository ändern · "+r.title,r.id,"edit"):""}</div>
      <p class="note">${E.vendors[r.vendor]} · ${esc(obj("buckets",r.bucket).title)}</p>
      <div class="row">${infoURL({url:r.url,title:"Quelle öffnen"})}${writeOK()?action("repoFetch","Abruf und Vorschau",r.id,"soft")+action("repoImport","JSON laden",r.id):""}</div></article>`).join("")||'<p class="note">GitHub, GitLab und Bitbucket Cloud werden unterstützt.</p>'}
    </section>
    <div class="visual"><section class="panel stack"><h2>Dateien und Verweise</h2>
      <p>Ziehe eine lokale Datei in den Anhangbereich einer Karte. Hinterlege einen HTTPS-Link zu Google Drive oder Dropbox unter „Bearbeiten“. Bei unterstützten Freigaben kannst du die Datei in der Karte ansehen. Erst die Bestätigung lädt Inhalte beim Anbieter.</p>
      ${action("browseFiles","Projektdateien durchsuchen")}${action("navigate","Zum Backlog","backlog")}</section>
    <section class="panel stack"><h2>Schnittstellen</h2>
      <p>Ein eigenes, optionales Gateway ergänzt die HTML-Seite um Konten, Dauereinladungen, REST, MCP, Slack und E-Mail.</p>
      <div class="row">${action("cloud","Webdienst")}${action("apiTools","Werkzeugkatalog")}${action("webmcp","WebMCP")}</div>
      </section></div></div>`;
}
const scmBases={github:"https://github.com/",gitlab:"https://gitlab.com/",bitbucket:"https://bitbucket.org/"};
function repoEdit(r){
  edit(r?"Repository ändern":"Repository hinzufügen",`
    ${selectField("Anbieter","repoProvider",Object.entries(E.vendors),r?.vendor||"github")}
    <div class="two">${lineField("Nutzer oder Gruppe","repoOwner",r?.owner||"",'required maxlength="95"')}${lineField("Repository","repoName",r?.slug||"",'required maxlength="120"')}</div>
    ${selectField("Bucket für neue Issues","repoTarget",choices(P.buckets),r?.bucket)}
    <p class="note">Direkt bei der Quelle wird erst nach Auswahl einer Datenart und „Jetzt abrufen“ gelesen.</p>`,()=>{
      const owner=textOf("repoOwner"),slug=textOf("repoName").replace(/\.git$/,""),vendor=textOf("repoProvider");
      if([owner,slug].some(s=>!/^[\w.-]+$/.test(s)||/^\.+$/.test(s)))throw Error("Prüfe Nutzer- und Projektnamen ohne Schrägstriche.");
      const title=owner+"/"+slug,url=scmBases[vendor]+title;
      if(P.repos.some(x=>x.url===url&&x.id!==r?.id))throw Error("Bereits verknüpft.");
      const next={owner,slug,vendor,title,url,bucket:textOf("repoTarget")};
      return commit(r?patch("repos",r,next):add("repos",next));
    },{left:r?action("repoRemove","Entfernen",r.id,"danger"):""});
}
const scmTypes={issues:"Issues",commits:"Commits",branches:"Branches",reviews:"Pull- und Merge-Requests"};
function repoURL(r,type,page=1){
  const name=[r.owner,r.slug].map(encodeURIComponent).join("/");
  if(r.vendor==="github")return "https://api.github.com/repos/"+name+"/"+(type==="reviews"?"pulls":type)+"?per_page=50&page="+page+(['issues','reviews'].includes(type)?"&state=all":"");
  if(r.vendor==="bitbucket")return "https://api.bitbucket.org/2.0/repositories/"+name+"/"+({branches:"refs/branches",reviews:"pullrequests"}[type]||type)+"?pagelen=50&page="+page;
  return "https://gitlab.com/api/v4/projects/"+encodeURIComponent(name)+"/"+({reviews:"merge_requests",commits:"repository/commits",branches:"repository/branches"}[type]||type)+"?per_page=50&page="+page;
}
function repoFetch(r,local=false){
  const select=Object.entries(scmTypes);
  edit((local?"JSON übernehmen":"Quelle abrufen")+" · "+r.title,`
    ${selectField("Inhalt","repoType",select,"issues")}
    ${local?'<label>Antwortdatei der Anbieter-API<input type="file" id="repoFile" accept=".json" required></label>':numberField("Seite · 50 Einträge","repoPage",1,1,1000)+
      (gate?.services?.git?checkField("Zugang des eigenen Webdienstes nutzen","viaPrivate",false):"")+
      '<p class="note">Die Anfrage überträgt die Repository-Adresse und deine Netzwerkadresse an '+E.vendors[r.vendor]+'. An den öffentlichen Dienst werden keine Browseranmeldedaten übermittelt. Nach dem Abruf kannst du die Änderungen einzeln auswählen.</p>'}`,async()=>{
    const type=textOf("repoType"),page=+($("repoPage")?.value||1);
    let list;
    if(local){
      const file=$("repoFile").files[0];if(!file||file.size>8000000)throw Error("JSON bis 8 MB wählen.");
      list=JSON.parse(await file.text());
    }else if($("viaPrivate")?.checked)list=await gatewayCall("projects/"+P.id+"/git",{id:r.id,type,page});
    else{
      const response=await fetch(repoURL(r,type,page),{credentials:"omit",referrerPolicy:"no-referrer",redirect:"error",signal:AbortSignal.timeout(20000)});
      if(!response.ok)throw Error("Dienst antwortet mit HTTP "+response.status+". Prüfe Freigabe und Anfragegrenze oder importiere die JSON-Datei.");
      list=await response.json();
    }
    if(!Array.isArray(list))list=list?.values;
    if(!Array.isArray(list)||list.length>1000)throw Error("Erwartet wird eine Antwort mit höchstens 1.000 Einträgen.");
    if(!obj("repos",r.id))throw Error("Die Verbindung wurde entfernt.");
    reviewSource(r,type,list);return false;
  },{cta:local?"Vorschau":"Jetzt abrufen"});
}
function normalizeSource(r,type,t){
  if(!t||typeof t!=="object"||type==="issues"&&(t.pull_request||t.type==="pullrequest"))return null;
  const number=Number(t.number||t.iid||t.id||0);
  const title=clean(t.commit?.message||t.message||t.title||t.name,540),sha=clean(t.sha||t.hash||t.id,82);
  const path=type==="issues"?"issues/"+number:type==="commits"?"commit/"+encodeURIComponent(sha):type==="branches"?"tree/"+encodeURIComponent(t.name):"pull/"+number;
  const url=D.safeURL(t.html_url||t.web_url||t.links?.html?.href)||(type==="branches"?r.url+(r.vendor==="gitlab"?"/-/":r.vendor==="bitbucket"?"/branch/":"/")+(r.vendor==="bitbucket"?encodeURIComponent(t.name):path):D.safeURL(r.url+"/"+path));
  if(!title||!url||!url.startsWith(r.url+"/"))return null;
  return {title,number,url,state:clean(t.state,30),text:clean(t.description||t.body||t.content?.raw||"",8000),sha};
}
function reviewSource(r,type,list){
  const seen=new Set(),proposals=[];
  const primary=columnList()[0].board,finished=board=>columnList(board).find(k=>k.lane==="done").id;
  for(const entry of list){
    const row=normalizeSource(r,type,entry);if(!row||seen.has(row.url))continue;seen.add(row.url);
    const existing=P.items.find(c=>c.links.some(l=>l.url===row.url));
    const label=clip((type==="issues"?"#"+row.number+" · ":scmTypes[type]+" · ")+row.title.split("\n")[0],190);
    const link={url:row.url,title:label};
    if(type==="issues"){
      const closed=["closed","resolved","done"].includes(row.state.toLowerCase());
      if(existing){
        if(!closed||done(existing)||existing.archived)continue;
        proposals.push({key:existing.id,link:null,next:{col:finished(existing.board)},label:label+" → "+keyOf(existing)+" abschließen",url:link.url});
      }else if(!closed){
        const c=D.baseItem(P,clip(row.title,220),{desc:row.text,bucket:r.bucket,links:[link],board:primary});
        proposals.push({create:c,label:label+" → neue Karte",url:link.url});
      }
    }else{
      const matches=D.findRefs(P,row.title+" "+row.text,"",false);
      for(const {to} of matches){
        const c=getItem(to);if(c.archived||c.links.some(x=>x.url===link.url))continue;
        const message=row.title.toLowerCase(),next={};
        const name="(?:#"+c.no+"|"+keyOf(c)+")(?![0-9])";
        if(new RegExp("\\b(?:fix(?:es|ed)?|closes?|done|resolve[ds]?|erledigt)\\s+"+name,"i").test(message))next.col=finished(c.board);
        else if(new RegExp("\\b(?:start|starting|begin)\\s+"+name,"i").test(message))next.col=columnList(c.board).find(x=>x.lane==="doing")?.id||c.col;
        proposals.push({key:c.id,link,next,label:label+" → "+keyOf(c)+(next.col?" · "+obj("cols",next.col).title:""),url:link.url});
      }
    }
  }
  if(!proposals.length)return modal("Keine Änderungen",'<p>Keine neuen offenen Issues oder passenden Verweise. Bereits zugeordnete Quellen werden übersprungen.</p>'+action("navigate","Zum Backlog","backlog"));
  const origin=P;
  edit("Änderungen prüfen",`<p>${proposals.length} Vorschläge. Wähle genau die Einträge, die du übernehmen möchtest.</p>
    <div class="stack tight scrolled">${proposals.map((p,i)=>'<div class="rowItem"><label class="check fill"><input type="checkbox" name="scmRow" value="'+i+'">'+esc(p.label)+'</label>'+infoURL({title:"Quelle",url:p.url})+'</div>').join("")}</div>`,async()=>{
    const selected=checkValues("scmRow");if(!selected.length)throw Error("Wähle mindestens eine Zeile.");
    if(P.rev!==origin.rev||P.id!==origin.id)throw Error("Das Projekt wurde inzwischen bearbeitet. Bitte rufe die Vorschau neu auf.");
    const steps=[],changes=new Map();
    for(const n of selected){
      const p=proposals[n];
      if(p.create){steps.push(add("items",p.create));continue}
      const change=changes.get(p.key)||{links:[...getItem(p.key).links]};
      if(p.link)change.links.push(p.link);Object.assign(change,p.next);changes.set(p.key,change);
    }
    for(const [id,v] of changes)steps.push(patch("items",getItem(id),v));
    if(await commit(steps))go("backlog");
  },{cta:"Auswahl übernehmen",wide:true});
}
function documentSearch(){
  modal("Anhänge durchsuchen",lineField("Titel, Inhalt oder Kurzfassung","fileQuery","","autofocus")+
    selectField("Ablage","fileScope",[["*","Ganzes Projekt"],["backlog","Ohne Sprint"],...choices(P.sprints)])+'<div id="matchingDocs" class="stack"></div>',{wide:true});
  const update=()=>{
    const q=fold(textOf("fileQuery")),scope=textOf("fileScope");
    html("matchingDocs",P.files.filter(f=>{
      const c=getItem(f.item);return (scope==="*"||(scope==="backlog"?!c.sprint:c.sprint===scope))&&fold(f.title+"\n"+f.summary+"\n"+f.content+"\n"+f.parts.join(" ")).includes(q);
    }).map(f=>'<div class="rowItem"><div class="fill">'+action("viewFile",f.title,f.id,"bigLink")+'<p class="note">'+esc(clip(f.summary||f.content,160))+'</p></div>'+action("card",keyOf(getItem(f.item)),f.item)+'</div>').join("")||"<p>Keine Treffer.</p>");
  };
  on("fileQuery","input",update);on("fileScope","change",update);update();
}
async function handleCode(act,id){
  const r=obj("repos",id);
  switch(act){
    case "cloudPreview":return previewCloud(id);
    case "repoEdit":return repoEdit(r);
    case "repoFetch":return repoFetch(r);
    case "repoImport":return repoFetch(r,true);
    case "repoRemove":if(await askConfirm("Quelle entfernen?",r.title+" wird getrennt. Bestehende Karten und Verweise bleiben erhalten.")&&await commit(drop("repos",r)))dismiss();return;
    case "browseFiles":return documentSearch();
    case "cloud":return cloudMenu();
    case "apiTools":return toolCatalog();
    case "webmcp":return about("webmcp");
    default:return false;
  }
}
