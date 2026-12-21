const D=createProjectCore(),{enums:E,insert:add,change:patch,remove:drop,dayOffset:plusDay,days:diffDay,localDay:day}=D;
const tickMark=(ok)=>ok?"checked":"";
const viewLabels={home:"Überblick",mine:"Meine Aufgaben",inbox:"Postfach",board:"Board",backlog:"Backlog",sprint:"Sprints",timeline:"Kalender",graph:"Abhängigkeiten",release:"Releases",retro:"Retrospektive",report:"Auswertung",updates:"Berichte",team:"Team",activity:"Aktivität",rules:"Regeln",code:"Integrationen",settings:"Projekt einrichten"};
const navIcons={home:"home",mine:"check",inbox:"bell",board:"board",sprint:"run",backlog:"layers",timeline:"calendar",release:"flag",graph:"graph",retro:"retro",report:"chart",activity:"clock",updates:"paper",team:"team",rules:"rules",code:"link",settings:"settings"};
const initial=(name="")=>String(name).trim().split(/\s+/).slice(0,2).map(w=>[...w][0]).join("").toUpperCase();
const zoneDay=(at,tz)=>{
  try{const pts=new Intl.DateTimeFormat("sv-SE",{timeZone:tz,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date(at));const v=k=>pts.find(p=>p.type===k).value;return [v("year"),v("month"),v("day")].join("-")}
  catch{return day(at)}
};
const fmtNum=(n,places=1)=>Number(n||0).toLocaleString("de-DE",{maximumFractionDigits:places});
const fmtDay=(d,year=false)=>d?dateText(d+"T12:00:00",{day:"numeric",month:"short",...(year?{year:"numeric"}:{})}):"–";
const activeRows=(p,items)=>items.filter(c=>!c.archived);
const fold=s=>String(s||"").normalize("NFD").replace(/\p{Diacritic}/gu,"").toLowerCase();
const clip=(s,n)=>Array.from(String(s||"")).length>n?Array.from(String(s)).slice(0,n-1).join("")+"…":String(s||"");
let P=null,profile=null,orgs=[],spaces=[],library=[],me="",route="board",pickBoard="",pickSprint="*",boardLook="cards",saveTime=0,localMeet=null,gate=null,noticeUntil=0,remembered=null,latestDay=day(),chosenCards=new Set(),fileCache=new Map();
const obj=(area,id,p=P)=>D.get(p,area,id);
const member=(id=me,p=P)=>obj("members",id,p);
const role=(p=P,id=me)=>member(id,p)?.role||"viewer";
const writeOK=()=>!!P&&E.roles[role()]&&D.access[role()]>=1&&!P.meta.closed&&(!localMeet||localMeet.host||localMeet.ready)&&(!gate||gate.online);
const manager=()=>D.access[role()]>=2&&writeOK();
const onlineGuest=()=>!!localMeet&&!localMeet.host;
const myArea=()=>!onlineGuest()&&!gate;
const projectRow=(id=P?.id)=>library.find(e=>e.id===id);
const spaceLabel=(id)=>spaces.find(w=>w.id===id)?.name||"Geteilt";
const getItem=id=>obj("items",id);
const col=(c,p=P)=>obj("cols",c.col,p);
const done=(c,p=P)=>D.done(p,c);
const keyOf=(c,p=P)=>D.issueKey(p,c);
const labelItem=(c,p=P)=>keyOf(c,p)+" · "+c.title;
const person=(id,p=P)=>member(id,p)?.name||"Früheres Mitglied";
const columnList=id=>D.columns(P,id||pickBoard);
const activeSprint=(board=pickBoard)=>P.sprints.find(s=>s.status==="active"&&s.board===board);
const tag=(text,tone="stone",pill=false)=>`<span class="${pill?"pill":"tag"}" data-tone="${Object.hasOwn(E.colors,tone)?tone:"stone"}">${esc(text)}</span>`;
const mini=(key,a="")=>icon(key,18)+esc(a);
const rowTitle=s=>'<div class="line"><h2>'+esc(s)+'</h2></div>';
// Include the object in a control's accessible name, even in a list of like-named actions.
const labelAreas=Object.fromEntries(Object.entries({
  sprints:"sprintBoard burn planTo endSprint startSprint createUpdate openRetro inSprint",
  members:"mineOf",buckets:"bucketAdd",releases:"releaseAdd releaseEdit releaseState seeRelease",
  retro:"retroVote retroAction",rules:"testRule historyRule ruleEdit ruleSwitch",
  items:"relationEdit"
}).flatMap(([area,keys])=>keys.split(" ").map(k=>[k,area])));
const distinguish=(list,row)=>{
  const label=row.name||row.title;
  return list.some(x=>x.id!==row.id&&(x.name||x.title)===label)?label+" · Nr. "+(list.indexOf(row)+1):label;
};
const named=name=>'aria-label="'+esc(name)+'"';
const action=(act,label,ref="",cls="",extra="")=>{
  if(ref&&P&&!extra.includes("aria-label")&&Object.hasOwn(labelAreas,act)){
    const area=labelAreas[act],row=obj(area,ref);
    if(row)extra+=" "+named(label+" · "+(area==="items"?labelItem(row):distinguish(P[area],row)));
  }
  return `<button type="button" class="${cls}" data-act="${esc(act)}" data-ref="${esc(ref)}" ${extra}>${esc(label)}</button>`;
};
const miniButton=(act,label,ref="",ico="dots",cls="")=>`<button type="button" title="${esc(label)}" aria-label="${esc(label)}" data-act="${esc(act)}" data-ref="${esc(ref)}" class="icon-btn tiny ${cls}">${icon(ico,19)}</button>`;
const empty=(title,text,buttons="",ico="layers")=>`<div class="empty">${icon(ico,30)}<h3>${esc(title)}</h3><p>${esc(text)}</p>${buttons}</div>`;
const spark=(title,value,detail="")=>`<div class="spark"><span>${esc(title)}</span><b>${esc(value)}</b>${detail?'<span>'+esc(detail)+'</span>':""}</div>`;
const progress=(value,total,label="Fortschritt")=>`<progress value="${num(value,0,Math.max(1,total))}" max="${Math.max(total,1)}" aria-label="${esc(label)}"></progress>`;
const lineField=(label,id,value="",extra="")=>`<label>${esc(label)}<input type="text" id="${id}" value="${esc(value)}" ${extra}></label>`;
const textField=(label,id,value="",lines=3,extra="")=>`<label>${esc(label)}<textarea id="${id}" rows="${lines}" ${extra}>${esc(value)}</textarea></label>`;
const selectField=(label,id,options,current,extra="")=>`<label>${esc(label)}<select id="${id}" ${extra}>${opts(options,current)}</select></label>`;
const checkField=(label,id,checked,extra="")=>`<label class="check"><input type="checkbox" id="${id}" ${tickMark(checked)} ${extra}>${esc(label)}</label>`;
const dateField=(label,id,value="",extra="")=>`<label>${esc(label)}<input type="date" id="${id}" value="${D.iso(value)?value:""}" ${extra}></label>`;
const numberField=(label,id,value=0,min=0,max=1e6,step=1)=>`<label>${esc(label)}<input type="number" id="${id}" value="${num(value,min,max)}" min="${min}" max="${max}" step="${step}" required></label>`;
const choices=(items,none=null)=>[...(none!==null?[["",none]]:[]),...items.map(r=>[r.id,r.name||r.title])];
const fields=(list,selected,name)=>`<div class="choiceGrid scrolled">${list.map(x=>`<label class="check"><input type="checkbox" name="${name}" value="${esc(x.id)}" ${tickMark(selected.includes(x.id))}>${esc(x.name||x.title)}</label>`).join("")}</div>`;
const checkValues=name=>$$('input[name="'+name+'"]:checked',$("modalBody")).map(el=>el.value);
const validDay=n=>D.iso(n)?n:day();
const avatar=(id,p=P)=>{const a=member(id,p);return a?`<span class="avatar" data-tone="${esc(a.tone)}" role="img" aria-label="${esc(a.name)}" title="${esc(a.name)}">${esc(initial(a.name))}</span>`:""};
const badges=(ids,p=P)=>ids.length?'<div class="thumbs">'+ids.slice(0,4).map(id=>avatar(id,p)).join("")+(ids.length>4?tag("+"+(ids.length-4)):"")+'</div>':"";
const dateTag=(c,p=P)=>{
  if(!c.due)return "";
  const d=diffDay(day(),c.due);
  if(done(c,p))return tag(c.finished&&day(c.finished)>c.due?"Verspätet":"Im Plan","stone");
  return tag(d===0?"Heute":(d<0?"Überfällig · ":d===1?"Morgen · ":d<=3?"Bald · ":"")+fmtDay(c.due),d<0?"rose":d<=3?"amber":"stone");
};
function workdays(s){
  const set=new Set(s.off),all=[];
  for(let i=0;i<=diffDay(s.start,s.end)&&i<=370;i++){
    const d=plusDay(s.start,i);if(!set.has(d))all.push(d);
  }
  return all;
}
function forecast(p=P,board=pickBoard){
  const past=p.sprints.filter(s=>s.board===board&&s.status==="closed");
  const delivered=past.reduce((n,s)=>n+s.velocity,0),work=past.reduce((n,s)=>n+workdays(s).length,0);
  return {count:past.length,sum:delivered,perDay:work?delivered/work:0,velocity:past.length?delivered/past.length:0};
}
function scopeMetrics(cards,p=P){
  let n=0,pts=0,finished=0,blocked=0,late=0,noOwner=0;
  const ids=new Set();
  for(const c of cards){
    ids.add(c.id);
    const completed=done(c,p);if(completed){n++;finished+=c.points}
    pts+=c.points;if(D.blocked(p,c))blocked++;
    if(!completed&&c.due&&c.due<day())late++;
    if(!completed&&!c.owners.length)noOwner++;
    for(const t of D.child(p,c))ids.add(t.id);
  }
  const hours=p.times.filter(t=>ids.has(t.item)).reduce((n,t)=>n+t.minutes,0)/60;
  const rate=forecast(p,cards[0]?.board||pickBoard).velocity;
  const cycles=cards.filter(c=>c.started&&c.finished>=c.started);
  const duration=cycles.reduce((n,c)=>n+c.finished-c.started,0)/Math.max(1,cycles.length)/864e5;
  return {points:pts,remaining:pts-finished,earned:finished,total:cards.length,finished:n,blocked,late,noOwner,hours,
    cycle:duration,throughput:cards.filter(c=>c.finished>Date.now()-14*864e5).length,
    predict:rate?Math.ceil((pts-finished)/rate):null};
}
function makeExample(person){
  const p=D.createProject("Lesegarten","LG",person);
  const today=day(),now=Date.now();
  p.meta.description="Ein fiktiver Lesegarten für das nächste Nachbarschaftsfest. Plane Wege, Tauschregale und die Eröffnung.";
  p.meta.autoDeps=true;p.boards[0].title="Lesegarten";p.cols[1].wip=3;
  const people=["Mika","Nuri","Jule","Ari"].map((name,i)=>({id:uid(),name,role:"editor",archived:false,tone:["peach","rose","blue","mint"][i],created:now,changed:now,author:person.id}));
  p.members.push(...people);
  p.buckets[0].title="Eingang";p.buckets[1].title="Eröffnung";p.buckets[2].title="Zweite Etappe";
  const addStamp=x=>Object.assign(x,{created:now-864e5*15,changed:now,author:person.id});
  const spr=(n,off,status,vel)=>addStamp(D.sprint(p,"Sprint "+n,plusDay(today,off),plusDay(today,off+13),{status,capacity:26,velocity:vel,closedAt:vel?now+(off+13)*864e5:0,
    off:Array.from({length:14},(_,j)=>plusDay(today,off+j)).filter(d=>[0,6].includes(new Date(d).getUTCDay()))}));
  p.sprints=[spr(1,-33,"closed",18),spr(2,-19,"closed",23),spr(3,-5,"active",0),spr(4,9,"planned",0)];
  p.sprints[2].goal="Einen barrierearmen Rundgang mit einem klaren Leitsystem vorbereiten.";
  const release=addStamp({id:uid(),title:"Eröffnung",date:plusDay(today,24),note:"Die erste Route mit Leserinnen und Lesern erproben.",status:"open"});
  p.releases.push(release);
  const docs=[
    ["Sitzinseln im Schatten planen",0,3,0,2,1],["Fragen zum Bücherregal sammeln",0,2,2,1,3],["Bodenschilder für den Rundgang entwerfen",1,5,0,0,2],["Stufenlose Route vor Ort testen",1,3,1,3,0],
    ["Faltblatt für die Eröffnung prüfen",2,3,2,4,0],["Zwei Standorte für das Regal vergleichen",2,2,1,2,2],["Vorlesezeiten abstimmen",3,5,3,0,-1],["Buchtausch beschreiben",3,3,2,4,2],
    ["Einladung für den Probetag schreiben",0,5,2,1,6],["Sitzhöhe mit Gästen erproben",0,3,0,3,12],["Schild mit hoher Lesbarkeit drucken",0,5,1,2,9],
    ["Tauschbox wetterfest gestalten",0,8,1,3,16],["Karte der Lieblingsplätze",0,5,0,0,18],["Bücherspenden sortieren",0,2,2,1,22]
  ];
  docs.forEach(([title,k,points,tag,owner,delta],i)=>{
    const row=addStamp(D.baseItem(p,title,{no:++p.seq,col:p.cols[k].id,points,order:i*1024,labels:[p.labels[tag].id],
      owners:[p.members[owner].id],sprint:i<8?p.sprints[2].id:i<10?p.sprints[3].id:"",bucket:p.buckets[i<11?1:i===11?0:2].id,
      release:i<11?release.id:"",due:plusDay(today,delta),desc:"## Ziel\n"+title+".\n\nDie nächsten Schritte im Team abstimmen und den Stand dokumentieren.",
      criteria:"Ergebnis ist dokumentiert.\nEine zweite Person hat Rückmeldung gegeben.",kind:i===6?"action":"story",priority:i===2?"high":"none"}));
    if(k>0)row.started=now-4*864e5;
    if(k===3)row.finished=now-(i===6?2:1)*864e5;
    p.items.push(row);
  });
  p.items[4].edges=[{kind:"depends",to:p.items[2].id}];p.items[10].edges=[{kind:"blocked",to:p.items[4].id}];
  for(const [idx,title,loc] of [[0,"Flächen ausmessen",0],[0,"Schattenverlauf markieren",0],[2,"Farben auswählen",3],[2,"Pfeile zeichnen",1],[2,"Beschriftung vergleichen",0],[5,"Wegebreite kontrollieren",3],[5,"Nutzfläche ausmessen",2]]){
    const c=p.items[idx];
    p.items.push(addStamp(D.baseItem(p,title,{no:++p.seq,kind:"task",parent:c.id,col:p.cols[loc].id,sprint:c.sprint,bucket:c.bucket,release:c.release,owners:c.owners,estimate:1.5,order:p.seq*1024})));
  }
  const sp=p.sprints[2],mm=D.sprintSummary(p,sp.id);sp.startScope=mm.points;sp.plan=D.primary(p).filter(c=>c.sprint===sp.id).map(c=>c.id);
  p.trace=[5,2,1].map((delta,j)=>({at:now-delta*864e5,sprint:sp.id,...mm,earned:[0,5,8][j],finished:j}));
  p.comments.push(addStamp({id:uid(),item:p.items[2].id,text:"Sollen wir die Richtung auch mit einer gut tastbaren Kante zeigen?"}));
  p.times.push(addStamp({id:uid(),item:p.items[16].id,owner:person.id,minutes:80,day:plusDay(today,-1),text:"Kontraste verglichen"}));
  const history=[[2,"Prüffrage ergänzt"],[7,"Karte abgeschlossen"],[4,"Abhängigkeit ergänzt"]];
  for(const [i,t] of history)p.history.unshift({id:uid(),at:now-i*600000,by:p.items[i].owners[0],name:D.get(p,"members",p.items[i].owners[0]).name,area:"items",target:p.items[i].id,summary:D.issueKey(p,p.items[i])+" · "+t,rev:1});
  return D.checked(p);
}
