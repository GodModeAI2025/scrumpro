// Shared domain logic. The optional web gateway and the browser use the same checks.
function createProjectCore(){
  "use strict";
  const uuid=()=>Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
  const idOk=s=>typeof s==="string"&&/^[a-f0-9]{32}$/.test(s);
  const localDay=t=>{const d=new Date(t??Date.now());return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)};
  const dayOffset=(date,n)=>new Date(+new Date(date+"T00:00:00Z")+864e5*n).toISOString().slice(0,10);
  const days=(start,end)=>Math.round((Date.parse(end)-Date.parse(start))/864e5);
  const iso=s=>typeof s==="string"&&/^[12]\d{3}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&dayOffset(s,0)===s;
  const txt=(s,n=100,required=false)=>typeof s==="string"&&s.length<=n&&(!required||!!s.trim());
  const str=(s,n=100)=>typeof s==="string"?s.trim().slice(0,n):"";
  const number=(x,low=0,high=1e6)=>Number.isFinite(x)&&x>=low&&x<=high;
  const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
  const invalid=(v,m="Ungültige Projektdaten.")=>{if(!v)throw Error(m)};
  const safeURL=val=>{try{if(typeof val!=="string")return "";const u=new URL(val);return !u.username&&!u.password&&u.protocol==="https:"&&u.href.length<=2300?u.href:""}catch{return ""}};
  const enums={
    roles:{owner:"Leitung",admin:"Verwaltung",editor:"Mitglied",viewer:"Lesen"},
    lanes:{todo:"Offen",doing:"In Arbeit",done:"Erledigt"},
    kinds:{story:"Story",bug:"Fehler",task:"Aufgabe",idea:"Idee",epic:"Epic",action:"Maßnahme"},
    priority:{none:"Normal",low:"Niedrig",high:"Hoch",urgent:"Dringend"},
    edge:{blocked:"Blockiert durch",depends:"Abhängig von",related:"Verwandt",duplicate:"Duplikat von"},
    events:{new:"Erstellt",start:"Gestartet",done:"Erledigt",move:"Verschoben",update:"Geändert"},
    types:{hybrid:"Scrum & Kanban",scrum:"Scrum",kanban:"Kanban"},
    states:{planned:"Geplant",active:"Aktiv",closed:"Abgeschlossen"},
    colors:{blue:"Blau",indigo:"Indigo",peach:"Aprikose",mint:"Minze",rose:"Rose",amber:"Honig",violet:"Violett",stone:"Grau"},
    vendors:{github:"GitHub",gitlab:"GitLab",bitbucket:"Bitbucket"},
    ruleActions:{assign:"Person zuweisen",take:"Ausführende Person eintragen",move:"In Spalte verschieben",due:"Fälligkeit setzen",comment:"Kommentieren",tag:"Label ergänzen"}
  };
  const names={meta:"Projekt",boards:"Board",cols:"Spalte",sprints:"Sprint",items:"Karte",buckets:"Bereich",labels:"Label",members:"Person",comments:"Kommentar",files:"Datei",times:"Zeit",rules:"Regel",releases:"Release",repos:"Repository",retro:"Retro",updates:"Bericht"};
  const schema={
    meta:"title code description mode visibility template trackHours autoDeps autoSummary countries holidays working closed",
    boards:"title note rank",
    cols:"title board rank wip lane tone",
    sprints:"title goal start end status capacity off actual startScope closedAt plan velocity board carried",
    buckets:"title note rank tone",
    labels:"title tone",
    members:"name role tone archived",
    items:"title kind desc criteria priority points estimate board col bucket parent sprint release labels owners due order archived blocked edges links followers cover",
    comments:"item text",
    files:"item title size digest mime content summary parts",
    times:"item minutes day text owner",
    rules:"title enabled event kind when action arg text",
    releases:"title date note status",
    repos:"title url vendor owner slug bucket",
    retro:"sprint title body mark votes card",
    updates:"title text sprint"
  };
  const listKeys=Object.keys(schema).filter(k=>k!=="meta");
  const minRole={meta:2,members:2,boards:2,cols:2,rules:2,repos:2,sprints:1,buckets:1,labels:1,items:1,comments:1,files:1,times:1,releases:1,retro:1,updates:1};
  const access={owner:3,admin:2,editor:1,viewer:0};
  const lists=(p,a)=>a==="meta"?[p.meta]:p[a];
  const get=(p,a,k)=>a==="meta"?p.meta:p[a].find(row=>row.id===k);
  const rank=(a,b)=>a.rank-b.rank;
  const order=(a,b)=>a.order-b.order||a.no-b.no;
  const columns=(p,id)=>p.cols.filter(c=>c.board===id).sort(rank);
  const lane=(p,c)=>get(p,"cols",c?.col)?.lane;
  const done=(p,c)=>lane(p,c)==="done";
  const activeItems=p=>p.items.filter(c=>!c.archived);
  const primary=p=>activeItems(p).filter(c=>!c.parent);
  const root=(p,c)=>c.parent?get(p,"items",c.parent):c;
  const child=(p,c)=>p.items.filter(t=>t.parent===c.id&&!t.archived);
  const pending=(p,c)=>c.edges.filter(e=>["blocked","depends"].includes(e.kind)&&!done(p,get(p,"items",e.to))&&!get(p,"items",e.to)?.archived);
  const blocked=(p,c)=>!done(p,c)&&(!!c.blocked||pending(p,c).length>0||child(p,c).some(t=>!done(p,t)&&(!!t.blocked||pending(p,t).length>0)));
  const issueKey=(p,c)=>p.meta.code+"-"+c.no;
  function sprintSummary(p,id){
    const cards=primary(p).filter(c=>c.sprint===id);
    const count=f=>cards.reduce((n,c)=>n+(f(c)?1:0),0);
    const points=f=>cards.reduce((n,c)=>n+(f(c)?c.points:0),0);
    const hours=p.times.filter(h=>get(p,"items",h.item)?.sprint===id).reduce((n,t)=>n+t.minutes,0)/60;
    return {total:cards.length,finished:count(c=>done(p,c)),blocked:count(c=>blocked(p,c)),points:points(()=>true),earned:points(c=>done(p,c)),hours};
  }
  function baseItem(p,title,fields={}){
    const board=fields.board||p.boards[0].id;
    return {id:uuid(),title,kind:"story",desc:"",criteria:"",priority:"none",points:0,estimate:0,board,col:columns(p,board)[0].id,bucket:p.buckets[0].id,
      parent:"",sprint:"",release:"",owners:[],labels:[],followers:[],due:"",order:Date.now(),archived:false,blocked:"",edges:[],links:[],cover:"",...fields};
  }
  function createProject(title,code,person,mode="hybrid"){
    const now=Date.now(),id=uuid(),board=uuid();
    const p={version:1,id,rev:1,seq:0,created:now,changed:now,meta:{id,title,code,mode,description:"",visibility:"private",template:false,trackHours:true,autoDeps:false,autoSummary:false,countries:[],holidays:[],working:[],closed:false},history:[],trace:[],requests:[]};
    for(const k of listKeys)p[k]=[];
    p.boards.push({id:board,title:"Teamboard",note:"",rank:0});
    p.cols=["Offen","In Arbeit","Prüfung","Erledigt"].map((title,i)=>({id:uuid(),board,title,rank:i*100,tone:["stone","indigo","amber","mint"][i],wip:0,lane:["todo","doing","doing","done"][i]}));
    p.buckets=["Eingang","Nächste Schritte","Später"].map((title,i)=>({id:uuid(),title,rank:i*100,note:"",tone:["indigo","mint","stone"][i]}));
    p.labels=["Design","Technik","Inhalt","Verbesserung"].map((title,i)=>({id:uuid(),title,tone:["violet","blue","peach","mint"][i]}));
    p.members=[{id:person.id,name:person.name,role:"owner",tone:"indigo",archived:false}];
    p.rules=[{id:uuid(),title:"Beim Start die Person eintragen",enabled:true,event:"start",kind:"task",when:"",action:"take",arg:"",text:""}];
    for(const a of listKeys)for(const e of p[a])Object.assign(e,{created:now,changed:now,author:person.id});
    p.history=[{id:uuid(),at:now,by:person.id,name:person.name,area:"meta",target:id,summary:"Projekt angelegt",rev:1}];
    return p;
  }
  function sprint(p,title,start,end,fields={}){
    return {id:uuid(),title,goal:"",start,end,board:p.boards[0].id,status:"planned",capacity:0,off:[],actual:[],startScope:0,closedAt:0,plan:[],velocity:0,carried:[],...fields};
  }
  const lookup=(p,area,id)=>id&&get(p,area,id);
  function checked(p){
    invalid(p&&p.version===1&&idOk(p.id)&&p.meta?.id===p.id&&Number.isSafeInteger(p.rev)&&p.rev>0&&Number.isSafeInteger(p.seq)&&p.seq>=0&&number(p.created,0,8.64e15)&&number(p.changed,0,8.64e15),"Ungültiges Projektformat.");
    const m=p.meta;
    invalid(txt(m.title,100,true)&&typeof m.code==="string"&&/^[A-Z][A-Z0-9]{1,9}$/.test(m.code)&&Object.hasOwn(enums.types,m.mode)&&txt(m.description,8000),"Titel, Arbeitsweise oder Projektkürzel prüfen.");
    invalid(["private","public"].includes(m.visibility)&&Array.isArray(m.countries)&&m.countries.every(x=>typeof x==="string"&&/^[A-Z]{2}$/.test(x))&&[m.holidays,m.working].every(l=>Array.isArray(l)&&l.every(iso)),"Ungültige Kalendereinstellung.");
    for(const name of ["template","closed","trackHours","autoDeps","autoSummary"])invalid(typeof m[name]==="boolean");
    const keys={},byId={},numSet=new Set();
    for(const a of listKeys){
      invalid(Array.isArray(p[a])&&p[a].length<=50000,"Liste zu groß oder ungültig.");
      keys[a]=new Set();byId[a]=new Map();
      for(const row of p[a]){
        invalid(idOk(row.id)&&!keys[a].has(row.id),"Doppelte oder ungültige Kennung.");
        keys[a].add(row.id);byId[a].set(row.id,row);
        if(schema[a].split(" ").includes("title"))invalid(txt(row.title,220,true),"Ein Titel ist leer oder zu lang.");
        invalid(idOk(row.author)&&number(row.created,0,8.64e15)&&number(row.changed,0,8.64e15),"Der Eintrag braucht Erstellungszeit und Herkunft.");
        if("tone" in row||schema[a].split(" ").includes("tone"))invalid(Object.hasOwn(enums.colors,row.tone),"Unbekannte Farbe.");
        if("rank" in row||schema[a].split(" ").includes("rank"))invalid(number(row.rank,-1e16,1e16));
        if("note" in row||schema[a].split(" ").includes("note"))invalid(txt(row.note,8000));
      }
    }
    const has=(a,id)=>keys[a].has(id),many=(a,ids)=>Array.isArray(ids)&&ids.every(id=>has(a,id))&&new Set(ids).size===ids.length;
    invalid(p.members.filter(m=>m.role==="owner"&&!m.archived).length===1,"Jedes Projekt braucht genau eine aktive Leitung.");
    for(const user of p.members)invalid(txt(user.name,70,true)&&Object.hasOwn(enums.roles,user.role)&&typeof user.archived==="boolean","Rolle oder Name prüfen.");
    invalid(p.boards.length&&p.buckets.length,"Mindestens ein Board und ein Backlog-Bereich müssen bleiben.");
    for(const board of p.boards){
      const cols=columns(p,board.id);
      invalid(cols.some(c=>c.lane==="todo")&&cols.some(c=>c.lane==="done"),"Jedes Board braucht eine offene und eine abgeschlossene Spalte.");
      invalid(new Set(cols.map(c=>c.title.trim().toLowerCase())).size===cols.length,"Jeder Spaltenname muss im Board eindeutig sein.");
    }
    for(const col of p.cols)invalid(has("boards",col.board)&&Number.isInteger(col.wip)&&number(col.wip,0,9999)&&Object.hasOwn(enums.lanes,col.lane),"Ungültige Spalteneinstellung.");
    for(const s of p.sprints){
      invalid(iso(s.start)&&iso(s.end)&&days(s.start,s.end)>=0&&days(s.start,s.end)<371&&txt(s.goal,8000)&&Object.hasOwn(enums.states,s.status)&&has("boards",s.board)&&number(s.capacity),"Dauer, Board oder Kapazität des Sprints prüfen.");
      invalid(Array.isArray(s.off)&&s.off.every(iso)&&[s.actual,s.plan,s.carried].every(a=>Array.isArray(a)&&a.every(idOk))&&number(s.velocity)&&number(s.startScope),"Sprintdaten prüfen.");
    }
    for(const b of p.boards)invalid(p.sprints.filter(s=>s.board===b.id&&s.status==="active").length<=1,"Auf diesem Board läuft bereits ein Sprint.");
    const wipCount=new Map();
    for(const c of p.items){
      invalid(Number.isSafeInteger(c.no)&&c.no>0&&c.no<=p.seq&&!numSet.has(c.no),"Kartennummer fehlt oder ist doppelt.");numSet.add(c.no);
      invalid(Object.hasOwn(enums.kinds,c.kind)&&Object.hasOwn(enums.priority,c.priority)&&typeof c.archived==="boolean"&&txt(c.cover,50)&&txt(c.desc,60000)&&txt(c.criteria,14000)&&txt(c.blocked,1000)&&number(c.points)&&number(c.estimate)&&number(c.order,-1e16,1e16),"Kartentyp, Priorität, Text oder Aufwand prüfen.");
      invalid(c.due===""||iso(c.due),"Fälligkeit prüfen.");
      invalid([c.sprint,c.release,c.parent].every(k=>k===""||idOk(k))&&[c.started,c.finished].every(t=>t==null||number(t,0,8.64e15)),"Ungültige Referenz oder Zeitangabe.");
      if(c.ignoredRefs!==undefined)invalid(many("items",c.ignoredRefs));
      invalid(has("boards",c.board)&&byId.cols.get(c.col)?.board===c.board&&has("buckets",c.bucket)&&(!c.sprint||byId.sprints.get(c.sprint)?.board===c.board)&&(!c.release||has("releases",c.release)),"Spalte, Bereich, Sprint und Board müssen zusammenpassen.");
      if(c.parent){
        const parent=byId.items.get(c.parent);
        invalid(c.kind==="task"&&parent&&!parent.parent&&parent.id!==c.id&&parent.board===c.board&&parent.sprint===c.sprint&&(!parent.archived||c.archived),"Teilaufgaben müssen zur Karte und deren Sprint passen.");
      }
      invalid(many("members",c.owners)&&many("members",c.followers)&&many("labels",c.labels),"Unbekannte oder doppelte Zuordnung.");
      invalid(Array.isArray(c.edges)&&new Set(c.edges.map(e=>e.to)).size===c.edges.length&&c.edges.every(e=>has("items",e.to)&&e.to!==c.id&&Object.hasOwn(enums.edge,e.kind)),"Eine Abhängigkeit zeigt auf eine fehlende oder dieselbe Karte.");
      invalid(Array.isArray(c.links)&&c.links.length<=1500&&c.links.every(l=>txt(l.title,260,true)&&!!safeURL(l.url)),"Bitte nur HTTPS-Links ohne Zugangsdaten eintragen.");
      if(!c.archived&&!c.parent)wipCount.set(c.col,(wipCount.get(c.col)||0)+1);
    }
    for(const col of p.cols)if(col.wip>0)invalid((wipCount.get(col.id)||0)<=col.wip,"Das Limit von „"+col.title+"“ ist erreicht. Verschiebe zuerst eine Karte oder ändere das Limit.");
    for(const row of p.times)invalid(has("items",row.item)&&has("members",row.owner)&&iso(row.day)&&number(row.minutes,1,1440)&&txt(row.text,500),"Zeitbuchung prüfen. 1 Minute bis 24 Stunden pro Eintrag.");
    for(const row of p.comments)invalid(has("items",row.item)&&txt(row.text,14000,true),"Bitte einen Kommentar eingeben.");
    for(const row of p.files)invalid(has("items",row.item)&&number(row.size,1,16000000)&&typeof row.digest==="string"&&/^[a-f0-9]{64}$/.test(row.digest)&&txt(row.content,80000)&&txt(row.summary,4000)&&txt(row.mime,200)&&Array.isArray(row.parts)&&row.parts.length<=100&&row.parts.every(x=>txt(x,300)),"Ungültige Datei.");
    for(const t of p.releases)invalid((!t.date||iso(t.date))&&["open","delivered"].includes(t.status));
    for(const t of p.retro)invalid(["bright","learn","next"].includes(t.mark)&&txt(t.body,5000)&&many("members",t.votes)&&(!t.sprint||has("sprints",t.sprint))&&(!t.card||has("items",t.card)));
    for(const t of p.updates)invalid(txt(t.text,60000)&&(!t.sprint||has("sprints",t.sprint)));
    for(const repo of p.repos)invalid(Object.hasOwn(enums.vendors,repo.vendor)&&txt(repo.owner,95,true)&&txt(repo.slug,120,true)&&/^[\w.-]+$/.test(repo.owner)&&/^[\w.-]+$/.test(repo.slug)&&safeURL(repo.url)&&has("buckets",repo.bucket),"Repository und Backlog-Bereich prüfen.");
    for(const r of p.rules)invalid(typeof r.enabled==="boolean"&&Object.hasOwn(enums.events,r.event)&&Object.hasOwn(enums.ruleActions,r.action)&&(!r.kind||Object.hasOwn(enums.kinds,r.kind))&&(!r.when||has("cols",r.when))&&txt(r.text,2000)&&txt(r.arg,160),"Regel prüfen.");
    invalid(Array.isArray(p.history)&&p.history.every(e=>idOk(e.id)&&idOk(e.by)&&idOk(e.target)&&txt(e.name,70)&&txt(e.summary,1500)&&number(e.at,0,8.64e15)&&Object.hasOwn(schema,e.area)&&Number.isSafeInteger(e.rev)&&(!e.detail||txt(e.detail,1200))&&(!e.rule||idOk(e.rule))),"Änderungsliste prüfen.");
    invalid(Array.isArray(p.trace)&&p.trace.every(t=>idOk(t.sprint)&&Number.isFinite(t.at)&&number(t.points)&&number(t.earned))&&Array.isArray(p.requests));
    return p;
  }
  function insert(area,row){
    const data={};for(const k of schema[area].split(" "))if(Object.hasOwn(row,k))data[k]=row[k];
    return {op:"add",area,id:row.id||uuid(),data};
  }
  function change(area,row,newFields){
    const data={},base={};invalid(row,"Der Eintrag wurde inzwischen gelöscht.");
    for(const k of schema[area].split(" "))if(Object.hasOwn(newFields,k)&&!same(row[k],newFields[k])){
      data[k]=newFields[k];base[k]=row[k];
    }
    return {op:"set",area,id:row.id,data,base};
  }
  function remove(area,row){return {op:"remove",area,id:row.id,stamp:row.changed}}
  function matchRule(r,c,events){
    return (!r.kind||r.kind===c.kind)&&(!r.when||r.when===c.col)&&events.includes(r.event);
  }
  function ruleEffect(p,r,c,me,today){
    const v=r.arg;
    if(r.action==="take")return !c.owners.length?{owners:[me]}:{};
    if(r.action==="assign")return get(p,"members",v)?{owners:[v]}:{};
    if(r.action==="tag")return get(p,"labels",v)&&!c.labels.includes(v)?{labels:[...c.labels,v]}:{};
    if(r.action==="move")return get(p,"cols",v)?.board===c.board?{col:v}:{};
    if(r.action==="due")return {due:dayOffset(today,Math.max(-90,Math.min(365,parseInt(v)||0)))};
    if(r.action==="comment")return {comment:str(r.text,2000)};
    return {};
  }
  function findRefs(p,text,id,auto){
    const hits=[];
    for(const m of text.matchAll(new RegExp("(?:^|[^a-zA-Z0-9])(?:"+p.meta.code+"-|#)([1-9]\\d{0,7})(?![0-9])","gi"))){
      const other=p.items.find(x=>x.no===+m[1]);if(!other||other.id===id||hits.some(e=>e.to===other.id))continue;
      const before=text.slice(Math.max(0,m.index-42),m.index).toLowerCase();
      const kind=auto&&/blockiert durch|blocked by|wartet auf/.test(before)?"blocked":auto&&/abhängig|depends|benötigt/.test(before)?"depends":
        auto&&/duplikat|duplicate/.test(before)?"duplicate":"related";
      hits.push({to:other.id,kind});
    }
    return hits;
  }
  function deltaLabel(p,area,row,prev,op,changed){
    const who=area==="items"?issueKey(p,row):names[area];
    const what=op==="add"?"angelegt":op==="remove"?"entfernt":changed.archived?"archiviert":prev?.archived&&!row.archived?"wiederhergestellt":changed.col?"verschoben → "+get(p,"cols",changed.col)?.title:
      changed.status?"→ "+(enums.states[changed.status]||"Veröffentlicht"):changed.due!==undefined?"fällig "+(changed.due||"entfernt"):changed.owners?"neu zugeordnet":changed.points!==undefined?"geschätzt · "+changed.points:"geändert";
    return (who+" "+what+" · "+str(row.title||row.text||row.name||row.day,180)).slice(0,600);
  }
  function apply(current,batch,actorId,{now=Date.now(),today=localDay(now),ruleTest=false}={}){
    invalid(idOk(actorId)&&batch&&idOk(batch.id)&&Array.isArray(batch.ops)&&batch.ops.length>0&&batch.ops.length<=3000,"Keine gültigen Änderungen.");
    const actor=get(current,"members",actorId);
    invalid(actor&&!actor.archived&&access[actor.role]>=1,"Für diesen Schritt brauchst du Schreibrechte.");
    if(current.requests.includes(batch.id))return current;
    const project=structuredClone(current),p=project;
    if(!iso(today))today=localDay(now);
    let count=0;const sideEffects=[],edited=new Set();
    function log(area,target,summary,rule="",detail=""){
      if(!idOk(target))return;
      p.history.unshift({id:uuid(),at:now,by:actor.id,name:actor.name,area,target,summary:summary.slice(0,1200),detail,rev:p.rev+1,rule});
    }
    const byAccess=access[actor.role];
    function run(action,rule=null){
      const {op,area,id,data}=action;
      invalid(Object.hasOwn(schema,area)&&idOk(id)&&["add","set","remove"].includes(op),"Unbekannter Projektschritt.");
      invalid(byAccess>=minRole[area],"Die Rolle erlaubt diesen Bereich nicht.");
      if(p.meta.closed&&!(area==="meta"&&op==="set"&&data.closed===false)&&!ruleTest)invalid(false,"Dieses Projekt ist archiviert.");
      const row=get(p,area,id),prev=row&&structuredClone(row);
      if(area==="meta")invalid(op==="set"&&id===p.id);
      if(area==="members"){
        invalid(row?.role!=="owner"||actor.id===row.id&&op==="set"&&!Object.hasOwn(data,"role")&&!Object.hasOwn(data,"archived"),"Die Projektleitung ist geschützt.");
        invalid(data?.role!=="owner"&&(byAccess===3||data?.role!=="admin"&&row?.role!=="admin"),"Nur die Leitung verwaltet diese Rolle.");
      }
      if(["times","comments","files","updates"].includes(area)&&row&&byAccess<2)invalid(row.author===actor.id,"Nur eigene Beiträge sind bearbeitbar.");
      // Votes express one member's choice, even when an administrator edits a post.
      if(area==="retro"){
        if(row&&row.author!==actorId&&byAccess<2)
          invalid(op==="set"&&Object.keys(data||{}).every(k=>k==="votes"||k==="card"||k==="sprint"&&data.sprint===""),"Nur eigene Beiträge sind bearbeitbar.");
        if(data?.votes)invalid(Array.isArray(data.votes)&&same(data.votes.filter(v=>v!==actorId),row?.votes.filter(v=>v!==actorId)||[]),"Nur die eigene Stimme darf geändert werden.");
      }
      if(area==="items"&&row&&data?.followers)
        invalid(Array.isArray(data.followers)&&same(data.followers.filter(v=>v!==actorId),row.followers.filter(v=>v!==actorId)),"Nur das eigene Abonnement darf geändert werden.");
      if(area==="times"&&op!=="remove")invalid(p.meta.trackHours,"Zeiterfassung in den Projekteinstellungen freigeben.");
      if(op==="remove"){
        invalid(!["items","meta","members"].includes(area),"Nutze das Archiv.");
        invalid(row&&row.changed===action.stamp,"Eintrag inzwischen verändert. Öffne ihn erneut.");
        invalid(area!=="sprints"||row.status==="planned","Nur geplante Sprints lassen sich löschen.");
        p[area].splice(p[area].indexOf(row),1);log(area,row.item||id,deltaLabel(p,area,row,row,op,{}));count++;return;
      }
      invalid(data&&typeof data==="object"&&!Array.isArray(data)&&Object.keys(data).every(k=>schema[area].split(" ").includes(k)),"Unbekannte Felder.");
      let target=row;
      if(op==="add"){
        invalid(!row,"Eintrag bereits vorhanden.");
        target={id,created:now,author:actor.id,changed:now};if(area==="items")target.no=++p.seq;
        p[area].push(target);
      }else{
        invalid(row,"Eintrag wurde inzwischen entfernt.");
        for(const [key,value] of Object.entries(data)){
          if(!same(row[key],action.base?.[key])&&!same(row[key],value)){
            const e=Error("Gleichzeitige Änderung in „"+(row.title||row.name||names[area])+"“. Dein Entwurf bleibt offen.");
            Object.assign(e,{conflict:{area,id,key,old:action.base?.[key],newValue:value,current:row[key]}});throw e;
          }
        }
        if(!Object.entries(data).some(([k,v])=>!same(v,row[k])))return;
      }
      if(area==="times"&&byAccess===1&&"owner" in data)invalid(data.owner===actorId,"Du kannst nur für dich selbst Zeit buchen.");
      if(area==="sprints"&&prev?.status==="closed")invalid(false,"Abgeschlossene Sprints bleiben für die Auswertung erhalten.");
      Object.assign(target,structuredClone(data),{changed:now,by:actor.id});count++;
      if(area==="items"){
        if(target.parent){
          const par=get(p,"items",target.parent);
          invalid(par&&!par.parent,"Übergeordnete Karte fehlt.");
          target.board=par.board;target.sprint=par.sprint;target.bucket=par.bucket;target.release=par.release;
        }
        if(!prev||prev.sprint!==target.sprint)invalid(!target.sprint||get(p,"sprints",target.sprint)?.status!=="closed","In abgeschlossene Sprints können keine Karten einziehen.");
        if(target.sprint&&get(p,"sprints",target.sprint)?.status==="closed"&&["col","points","archived"].some(k=>k in data))invalid(false,"Übertrage die Karte zuerst in einen offenen Sprint.");
        if(!target.parent&&prev&&(prev.archived!==target.archived||["board","sprint","bucket","release"].some(k=>k in data))){
          for(const t of p.items.filter(t=>t.parent===id)){
            if(t.board!==target.board)t.col=columns(p,target.board).find(c=>c.lane===lane(p,t))?.id||columns(p,target.board)[0]?.id;
            t.board=target.board;t.sprint=target.sprint;t.bucket=target.bucket;t.release=target.release;
            if(target.archived&&!t.archived){t.archived=true;t.viaParent=true}
            if(!target.archived&&t.viaParent){t.archived=false;t.viaParent=false}
            t.changed=now;
          }
        }
        if(prev&&Object.hasOwn(data,"edges")){
          const kept=new Set(target.edges.map(e=>e.to));
          target.ignoredRefs=[...new Set([...(prev.ignoredRefs||[]),...prev.edges.map(e=>e.to)])].filter(k=>!kept.has(k));
        }
        if((data.desc||data.criteria||data.title)&&Array.isArray(target.edges)){
          const refs=findRefs(p,[target.title,target.desc,target.criteria].join("\n"),id,p.meta.autoDeps);
          for(const e of refs)if(!target.ignoredRefs?.includes(e.to)&&!target.edges.some(x=>x.to===e.to))target.edges.push(e);
        }
        const events=[prev?"update":"new"];
        if(prev&&prev.col!==target.col)events.push("move");
        if(!prev||prev.col!==target.col){
          if(lane(p,target)==="doing"){target.started=target.started||now;events.push("start")}
          if(done(p,target)){target.finished=now;events.push("done")}else target.finished=0;
        }
        if(!rule&&!ruleTest)for(const r of p.rules)if(r.enabled&&matchRule(r,target,events))sideEffects.push([target,r]);
        edited.add(id);
      }
      if(area==="comments"){
        const c=get(p,"items",target.item);
        if(c){
          for(const e of findRefs(p,target.text,c.id,p.meta.autoDeps))if(!c.ignoredRefs?.includes(e.to)&&!c.edges.some(x=>x.to===e.to)){c.edges.push(e);c.changed=now}
        }
      }
      if(area==="sprints"&&target.status==="active"&&prev?.status!=="active"){
        target.plan=primary(p).filter(c=>c.sprint===id).map(c=>c.id);target.startScope=sprintSummary(p,id).points;target.started=now;
      }
      if(area==="sprints"&&target.status==="closed"&&prev?.status!=="closed"){
        invalid(prev?.status==="active","Starte diesen Sprint zuerst.");
        const set=primary(p).filter(c=>c.sprint===id);
        target.actual=set.filter(c=>done(p,c)).map(c=>c.id);target.carried=set.filter(c=>!done(p,c)).map(c=>c.id);
        target.velocity=sprintSummary(p,id).earned;target.closedAt=now;
        if(!p.trace.some(t=>t.sprint===id&&t.at===now))p.trace.push({sprint:id,at:now,...sprintSummary(p,id)});
      }
      const summary=deltaLabel(p,area,target,prev,op,data);
      log(area,target.item||id,(rule?"Regel „"+rule.title+"“ · ":"")+summary,rule?.id||"",Object.keys(data).join(", "));
    }
    for(const step of batch.ops)run(step);
    for(const [c,rule] of sideEffects){
      const effect=ruleEffect(p,rule,c,actorId,today);
      if(effect.comment)run(insert("comments",{text:effect.comment,item:c.id}),rule);
      else if(Object.keys(effect).length)run(change("items",c,effect),rule);
    }
    if(!count)return current;
    for(const s of p.sprints.filter(x=>x.status==="active")){
      const snap=sprintSummary(p,s.id),last=p.trace.findLast(x=>x.sprint===s.id);
      if(!last||["points","earned","finished","total","hours","blocked"].some(k=>last[k]!==snap[k]))p.trace.push({sprint:s.id,at:now,...snap});
    }
    p.changed=now;p.rev++;p.requests=[batch.id,...p.requests.slice(0,499)];
    return checked(p);
  }
  function visibleCopy(p){const v=structuredClone(p);v.requests=[];return v}
  function fromTemplate(src,person,title,code,today=localDay()){
    const s=checked(structuredClone(src)),id=uuid(),now=Date.now(),planned=s.sprints.filter(x=>x.status==="planned");
    const start=planned.map(x=>x.start).sort()[0]||localDay(s.created);
    const adjust=d=>d?dayOffset(d,days(start,today)):"";
    s.id=s.meta.id=id;s.meta.title=title;s.meta.code=code;s.meta.template=false;s.meta.visibility="private";s.meta.closed=false;
    s.members=[{id:person.id,name:person.name,role:"owner",tone:"indigo",archived:false}];
    s.sprints=planned;s.rev=1;s.changed=s.created=now;s.comments=[];s.times=[];s.repos=[];s.updates=[];s.trace=[];s.requests=[];s.retro=[];
    for(const r of s.rules)if(r.action==="assign"){r.arg=person.id;r.enabled=false}
    for(const sp of planned){sp.start=adjust(sp.start);sp.end=adjust(sp.end);sp.off=sp.off.map(adjust)}
    const keep=s.items.filter(t=>!t.archived&&(!t.sprint||planned.some(x=>x.id===t.sprint)));
    for(const t of keep){
      t.due=adjust(t.due);t.owners=[];t.followers=[];t.finished=t.started=0;
      t.col=columns(s,t.board).find(c=>c.lane==="todo").id;t.edges=t.edges.filter(e=>keep.some(c=>c.id===e.to));t.ignoredRefs=(t.ignoredRefs||[]).filter(id=>keep.some(c=>c.id===id));
    }
    for(const c of s.cols)if(c.lane==="todo"&&c.wip&&keep.filter(t=>!t.parent&&t.col===c.id).length>c.wip)c.wip=0;
    for(const rel of s.releases){rel.date=adjust(rel.date);rel.status="open"}
    s.items=keep;s.files=s.files.filter(f=>s.items.some(t=>t.id===f.item));
    for(const a of listKeys)for(const row of s[a])Object.assign(row,{created:now,changed:now,author:person.id,by:person.id});
    s.history=[{id:uuid(),at:now,by:person.id,name:person.name,area:"meta",target:id,summary:"Projekt aus Vorlage angelegt",rev:1}];
    return checked(s);
  }
  return {uuid,idOk,localDay,dayOffset,days,iso,txt,str,same,safeURL,enums,names,schema,listKeys,access,minRole,lists,get,rank,order,columns,lane,done,root,child,activeItems,primary,pending,blocked,issueKey,sprintSummary,baseItem,createProject,sprint,checked,insert,change,remove,matchRule,ruleEffect,findRefs,apply,visibleCopy,fromTemplate};
}
if(typeof module!=="undefined"&&module.exports)module.exports=createProjectCore();
