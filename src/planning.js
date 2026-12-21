let calAnchor=day(),holidaySet=null,planningLook="open";
function holidayList(){
  if(!holidaySet)holidaySet=JSON.parse(resourceText("days"));return holidaySet;
}
const isWeekend=d=>[0,6].includes(new Date(d).getUTCDay());
function noteHolidays(start,end,m=P.meta){
  const special=new Map();
  for(const k of m.countries)for(const [date,name] of holidayList()[k]?.[1]||[])if(date>=start&&date<=end)special.set(date,(special.has(date)?special.get(date)+" · ":"")+name);
  for(const d of m.holidays)if(d>=start&&d<=end)special.set(d,"Teamfrei");
  for(const d of m.working)special.delete(d);
  return special;
}
function daysOff(start,end,m=P.meta){
  const days=[],special=noteHolidays(start,end,m);
  for(let i=0;i<=Math.min(diffDay(start,end),370);i++){
    const date=plusDay(start,i);
    if((isWeekend(date)||special.has(date))&&!m.working.includes(date))days.push(date);
  }
  return days;
}
const sprintSpan=s=>s.start===s.end?fmtDay(s.end,true):fmtDay(s.start,s.start.slice(0,4)!==s.end.slice(0,4))+" – "+fmtDay(s.end,true);
const workdayLabel=n=>n+(n===1?" Arbeitstag":" Arbeitstage");
function planLimits(s){
  const count=workdays(s).length,v=forecast(P,s.board),points=D.sprintSummary(P,s.id).points;
  const cap=s.capacity||Math.round(count*v.perDay*10)/10;
  return {count,cap,pred:!s.capacity,points,over:!!cap&&points>cap};
}
function sprintTile(s,extra=false){
  const data=D.sprintSummary(P,s.id),est=planLimits(s);
  const closed=s.status==="closed",active=s.status==="active";
  const set=D.primary(P).filter(c=>c.sprint===s.id).sort(D.order);
  const earned=closed?s.velocity:data.earned;
  const total=closed?(P.trace.findLast(x=>x.sprint===s.id)?.points??s.startScope):data.points;
  return `<article class="well stack tight" ${!closed&&writeOK()?'data-drop="sprint" data-id="'+s.id+'"':""}>
    <div class="line"><div class="row">${tag(E.states[s.status],active?"mint":closed?"stone":"blue")}<h3>${esc(s.title)}</h3></div>${writeOK()&&!closed?miniButton("changeSprint","Bearbeiten · "+distinguish(P.sprints,s),s.id,"edit"):""}</div>
    <p class="note">${esc(obj("boards",s.board).title)} · ${sprintSpan(s)} · ${workdayLabel(est.count)}</p>
    ${s.goal?"<p>"+esc(s.goal)+"</p>":""}
    ${progress(earned,total,"Erledigte Punkte")}
    <div class="line"><span>${fmtNum(earned)} von ${fmtNum(total)} SP erledigt</span>
      ${closed?tag(s.carried.length+" übertragen"):est.cap?tag((est.pred?"Prognose ":"Kapazität ")+fmtNum(est.cap)+" SP"+(est.over?" · überplant":""),est.over?"rose":"mint"):""}</div>
    <div class="row">
      ${action("sprintBoard","Board",s.id,"soft")}${action("burn","Auswertung",s.id)}
      ${writeOK()&&!closed?action("planTo","Einplanen",s.id)+action(active?"endSprint":"startSprint",active?"Abschließen":"Starten",s.id,"primary"):""}
      ${action("createUpdate","Bericht",s.id)}${closed?action("openRetro","Rückblick",s.id):""}
    </div>
    ${extra?'<details><summary '+named(set.length+' '+(set.length===1?'Karte':'Karten')+' · '+distinguish(P.sprints,s))+'>'+set.length+' '+(set.length===1?'Karte':'Karten')+'</summary>'+set.map(c=>itemLine(c,{drag:!closed})).join("")+(closed||!writeOK()?"":action("inSprint","+ Karte",s.id))+'</details>':""}
  </article>`;
}
function boardSelect(){
  return selectField("Board","currentBoard",choices(P.boards),pickBoard);
}
function sprintView(){
  const all=P.sprints.filter(s=>s.board===pickBoard).sort((a,b)=>a.start.localeCompare(b.start)),f=forecast(),r=activeSprint();
  const open=all.filter(s=>s.status!=="closed"),closed=all.filter(s=>s.status==="closed");
  const list=planningLook==="closed"?closed.reverse():open;
  const free=D.primary(P).filter(c=>c.board===pickBoard&&!c.sprint).sort(D.order);
  return `<div class="stack"><div class="line">${boardSelect()}
    <div class="row">${manager()?action("days","Freie Tage"):""}${writeOK()?action("changeSprint","+ Sprint","","primary"):""}</div></div>
    <div class="tiles">${spark("Velocity",fmtNum(f.velocity)+" SP",f.count+" abgeschlossene Sprints")}
    ${spark("Geplant",open.filter(x=>x.status==="planned").length,"Weitere Sprints")}
    ${spark("Noch ohne Sprint",free.length,"Karten auf diesem Board")}
    ${spark("Aktuell",r?.title||"Kein Sprint",r?Math.max(0,diffDay(day(),r.end)+1)+" Kalendertage übrig":"")}</div>
    <div class="tabs">${[["open","Laufend und geplant"],["closed","Abgeschlossen"]].map(([k,t])=>action("sprintScope",t,k,"",'aria-pressed="'+(planningLook===k)+'"')).join("")}</div>
    <div class="visual"><section class="panel stack">
      ${list.map(s=>sprintTile(s,true)).join("")||empty(planningLook==="open"?"Die Planung ist offen":"Keine abgeschlossenen Sprints","Hier siehst du die Sprints dieses Boards.")}
      </section><section class="panel stack tight" data-drop="sprint" data-id="free">
      <div class="line"><h2>Ohne Sprint</h2>${writeOK()?action("newUnplanned","+ Karte"):""}</div>
      ${writeOK()?'<p class="note">Ziehe die Karte auf den gewünschten Sprint oder nutze „Einplanen“.</p>':""}
      ${free.map(c=>itemLine(c,{drag:true})).join("")||'<p class="note">Alle Karten sind eingeplant.</p>'}
      </section></div></div>`;
}
function projectDays(){
  const m=P.meta,regions=Object.entries(holidayList()).map(([id,[name]])=>({id,name:name+" ("+id+")"})).sort((a,b)=>a.name.localeCompare(b.name,"de"));
  const parse=id=>{
    const a=Array.from(new Set(textOf(id).split(/[\s,]+/).filter(Boolean)));
    if(!a.every(D.iso))throw Error("Datum im Format JJJJ-MM-TT eintragen.");return a.sort();
  };
  edit("Freie Tage des Teams",`<p>Samstage und Sonntage sind zunächst frei. Ergänze landesweite Feiertage und passe die Liste bei Bedarf pro Sprint an.</p>
    ${lineField("Land suchen","searchNation")}<div id="nationList">${fields(regions,m.countries,"nation")}</div>
    <p class="note">Kalenderdaten 2023 bis 2040. Regionale Ausnahmen und andere Jahre bitte manuell ergänzen.</p>
    <div class="two">${textField("Zusätzlich frei · JJJJ-MM-TT","teamOff",m.holidays.join("\n"))}${textField("Trotzdem Arbeitstag · JJJJ-MM-TT","teamWork",m.working.join("\n"))}</div>
    ${checkField("Freie Tage für bereits geplante Sprints neu berechnen. Ersetzt deren Ausnahmen.","recalculate",false)}`,()=>{
    const fields={countries:checkValues("nation"),holidays:parse("teamOff"),working:parse("teamWork")};
    const ops=[patch("meta",m,fields)];if($("recalculate").checked)for(const s of P.sprints.filter(x=>x.status==="planned"))ops.push(patch("sprints",s,{off:daysOff(s.start,s.end,fields)}));
    return commit(ops);
  });
  on("searchNation","input",()=>{$$("#nationList label").forEach(el=>{el.hidden=!fold(el.textContent).includes(fold(textOf("searchNation")))})});
}
function changeSprint(s){
  const prev=P.sprints.filter(x=>x.board===pickBoard&&!["closed"].includes(x.status)).map(x=>x.end).sort().at(-1);
  const first=s?.start||(prev&&prev>=day()?plusDay(prev,1):day()),last=s?.end||plusDay(first,13);
  const active=s?.status==="active";
  edit(s?"Sprint bearbeiten":"Sprint planen",`
    <div class="two">${lineField("Name","sprTitle",s?.title||"Sprint "+(P.sprints.filter(t=>t.board===pickBoard).length+1),'required maxlength="220"')}${numberField("Kapazität · 0 nutzt Prognose","sprCapacity",s?.capacity||0,0,1e6,"any")}</div>
    ${textField("Sprintziel","sprGoal",s?.goal||"",3,'maxlength="8000"')}
    <div class="two">${dateField("Beginn","sprFrom",first,"required")}${dateField("Letzter Tag","sprTo",last,"required")}</div>
    <div class="line"><p id="planInfo" class="note" role="status"></p><button id="weekReset" type="button">Projektvorgabe</button></div>
    <details><summary>Freie Tage anpassen</summary><div id="daysOff"></div></details>
    <p class="note">Bei Datumsänderungen werden neue Tage aus dem Projektkalender ergänzt.</p>`,()=>{
      const record={title:textOf("sprTitle"),goal:textOf("sprGoal"),start:textOf("sprFrom"),end:textOf("sprTo"),off:checkValues("dayOff"),capacity:+textOf("sprCapacity")};
      if(diffDay(record.start,record.end)<0||diffDay(record.start,record.end)>=371)throw Error("Die Sprintdauer muss 1 bis 371 Tage betragen.");
      if(record.off.length>diffDay(record.start,record.end))throw Error("Mindestens ein Arbeitstag ist nötig.");
      return commit(s?patch("sprints",s,record):add("sprints",D.sprint(P,record.title,record.start,record.end,{board:pickBoard,...record})));
    },{left:s&&!active?action("deleteSprint","Löschen",s.id,"danger"):""});
  const earlier=new Map();
  if(s)for(let i=0;i<=diffDay(first,last);i++){const date=plusDay(first,i);earlier.set(date,s.off.includes(date))}
  function draw(){
    const a=textOf("sprFrom"),b=textOf("sprTo"),n=diffDay(a,b)+1;
    if(!n||n<1||n>371){html("daysOff","");say("planInfo","Zeitraum prüfen.");return}
    const off=daysOff(a,b),special=noteHolidays(a,b),set=Array.from({length:n},(_,i)=>plusDay(a,i));
    const list=set.map(id=>({id,name:dateText(id+"T12:00:00",{weekday:"short",day:"numeric",month:"short"})+(special.has(id)?" · "+special.get(id):"")}));
    const checked=set.filter(d=>earlier.get(d)??off.includes(d));html("daysOff",fields(list,checked,"dayOff"));update();
  }
  function update(){
    const n=diffDay(textOf("sprFrom"),textOf("sprTo"))+1-checkValues("dayOff").length;
    say("planInfo",workdayLabel(n)+" · "+fmtNum(+textOf("sprCapacity")||n*forecast().perDay)+" SP");
  }
  on("daysOff","change",e=>{earlier.set(e.target.value,e.target.checked);update()});
  on("sprFrom","change",draw);on("sprTo","change",draw);on("sprCapacity","input",update);
  click("weekReset",()=>{earlier.clear();draw()});draw();
}
function sprintCards(s){
  const choices=D.primary(P).filter(c=>c.board===s.board&&!done(c)&&(!c.sprint||c.sprint===s.id||obj("sprints",c.sprint).status==="planned")).sort(D.order);
  if(!choices.length)return openCard(null,{board:s.board,sprint:s.id});
  const capacity=planLimits(s).cap;
  edit("Arbeit einplanen · "+s.title,`<p class="note">Häkchen ordnen dem Sprint zu. Entfernte Häkchen legen die Karte in die freie Planung zurück. Markierte Karten aus weiteren geplanten Sprints wechseln in diesen.</p>
    <p role="status" id="cardAmount"></p><div class="stack tight scrolled">
    ${choices.map(c=>`<label class="check"><input type="checkbox" name="sprintCards" value="${c.id}" ${tickMark(c.sprint===s.id)}><span>${esc(labelItem(c))} · ${fmtNum(c.points)} SP ${c.sprint&&c.sprint!==s.id?" · "+esc(obj("sprints",c.sprint).title):""}</span></label>`).join("")}</div>`,()=>{
      const selected=new Set(checkValues("sprintCards"));return commit(choices.filter(x=>selected.has(x.id)||x.sprint===s.id).map(c=>patch("items",c,{sprint:selected.has(c.id)?s.id:""})));
    });
  const update=()=>{
    const ids=checkValues("sprintCards"),sum=choices.filter(t=>ids.includes(t.id)).reduce((n,c)=>n+c.points,0)+D.sprintSummary(P,s.id).earned;
    say("cardAmount",fmtNum(sum)+" SP eingeplant"+(capacity?" · "+fmtNum(capacity)+" SP Kapazität"+(sum>capacity?" · überplant":""):""));
  };
  on("editForm","change",update);update();
}
async function startSprint(s){
  const data=planLimits(s),other=activeSprint(s.board);
  if(other)return toast("Schließe zuerst „"+other.title+"“ ab.");
  if(!data.count)throw Error("Bitte Arbeitstage ergänzen.");
  if(await askConfirm(s.title+" starten?",fmtNum(data.points)+" SP · "+workdayLabel(data.count)+"."+(data.over?" Die Planung übersteigt die Kapazität.":"")+" Der aktuelle Umfang wird für die Auswertung festgehalten.","Starten",false))await commit(patch("sprints",s,{status:"active"}));
}
function endSprint(s){
  const rest=D.primary(P).filter(c=>c.sprint===s.id&&!done(c)),data=D.sprintSummary(P,s.id);
  const incomplete=D.activeItems(P).filter(c=>c.sprint===s.id&&c.parent&&!done(c)&&done(getItem(c.parent)));
  const others=P.sprints.filter(t=>t.status==="planned"&&t.board===s.board);
  const rev=P.rev;
  edit(s.title+" abschließen",`<p>${data.finished} von ${data.total} Karten erledigt · ${fmtNum(data.earned)} SP. Der Abschluss bleibt in der Statistik erhalten.</p>
    ${incomplete.length?'<p class="notice bad">Noch '+incomplete.length+' offene Aufgaben bei erledigten Karten. Öffne bei Bedarf die zugehörigen Hauptkarten erneut.</p>':""}
    ${rest.length?selectField("Offene Karten und ihre Aufgaben übertragen","carryTo",choices(others,"In den Backlog"),others[0]?.id||"")+'<ul>'+rest.map(c=>'<li>'+esc(labelItem(c))+'</li>').join("")+'</ul>':""}
    ${checkField("Nach Abschluss den Sprintbericht anzeigen","reportAfter",true)}`,async()=>{
      if(P.rev!==rev)throw Error("Der Stand wurde geändert. Bitte öffne den Abschluss erneut.");
      const showReport=$("reportAfter").checked;
      const ops=[patch("sprints",s,{status:"closed"}),...rest.map(c=>patch("items",c,{sprint:textOf("carryTo")}))];
      if(!await commit(ops))return false;
      if(pickSprint===s.id)pickSprint=activeSprint(s.board)?.id||"*";
      if(showReport){updatePreview(s.id);return false}
      render();
    },{cta:"Sprint abschließen"});
}
async function removeSprint(s){
  if(await askConfirm("Geplanten Sprint entfernen?",s.title+" wird entfernt. Karten und Aufgaben bleiben im Backlog erhalten.")){
    const uses=P.items.filter(c=>c.sprint===s.id&&!c.parent).map(c=>patch("items",c,{sprint:""}));
    const more=["retro","updates"].flatMap(k=>P[k].filter(r=>r.sprint===s.id).map(r=>patch(k,r,{sprint:""})));
    if(await commit([...uses,...more,drop("sprints",s)]))dismiss();
  }
}

function monthHop(move){
  const d=new Date(calAnchor.slice(0,7)+"-01T12:00Z");
  d.setUTCMonth(d.getUTCMonth()+Number(move));calAnchor=d.toISOString().slice(0,10);render();
}
function calendarView(){
  const start=calAnchor.slice(0,7)+"-01",base=plusDay(start,-((new Date(start).getUTCDay()+6)%7)),end=plusDay(base,41);
  const days=Array.from({length:42},(_,i)=>plusDay(base,i)),cards=D.activeItems(P).filter(c=>c.board===pickBoard&&c.due);
  const sprints=P.sprints.filter(s=>s.board===pickBoard),special=noteHolidays(base,end),off=daysOff(base,end);
  const name=dateText(start+"T12:00:00",{year:"numeric",month:"long"});
  return `<div class="stack"><div class="line">${boardSelect()}
    <div class="row">${action("month","Zurück","-1")}${action("today","Heute")}${action("month","Weiter","1")}</div>
    ${dateField("Zum Datum","calendarDate",calAnchor)}</div>
    <div class="panel stack"><div class="line"><h2>${esc(name)}</h2>${action("calendarExport","Kalender laden · ICS")}</div>
    <div class="tableWrap" tabindex="0" role="region" aria-label="Monatsansicht"><div class="month">
      ${["Mo","Di","Mi","Do","Fr","Sa","So"].map(day=>"<b>"+day+"</b>").join("")}
      ${days.map(d=>`<section class="day ${off.includes(d)?"off":""} ${d===day()?"today":""}">
        <div class="line"><b>${d.slice(0,7)===start.slice(0,7)?Number(d.slice(8)):fmtDay(d)}</b></div>
        ${special.has(d)?tag(special.get(d),"stone"):""}
        ${sprints.filter(s=>[s.start,s.end].includes(d)).map(s=>action("sprintBoard",s.title+" · "+(s.start===d?"Start":"Ende"),s.id,"soft")).join("")}
        ${P.releases.filter(r=>r.date===d).map(r=>action("seeRelease",r.title,r.id,"soft")).join("")}
        ${cards.filter(c=>c.due===d).map(c=>action("card",(done(c)?"✓ ":"")+labelItem(c),c.id,"")).join("")}
        ${writeOK()?action("cardDay","+ Karte",d,"quiet",'aria-label="Karte für '+fmtDay(d,true)+'"'):""}
      </section>`).join("")}</div></div></div>
    <section class="panel stack"><h2>Nächste Fälligkeiten</h2>${cards.filter(c=>!done(c)&&c.due>=calAnchor).sort((a,b)=>a.due.localeCompare(b.due)).map(c=>itemLine(c)).join("")||'<p class="note">Keine offenen Karten ab '+fmtDay(calAnchor,true)+'.</p>'}</section></div>`;
}
function exportCalendar(){
  const encode=s=>s.replace(/\\/g,"\\\\").replace(/[;,]/g,t=>"\\"+t).replace(/[\n\r]+/g,"\\n");
  const stamp=new Date().toISOString().replaceAll(/[-:]/g,"").split(".")[0]+"Z";
  const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//scrumpro//DE","CALSCALE:GREGORIAN"];
  function add(id,title,from,to=from){
    lines.push("BEGIN:VEVENT","UID:"+id+"@scrumpro.invalid","DTSTAMP:"+stamp,"DTSTART;VALUE=DATE:"+from.replaceAll("-",""),"DTEND;VALUE=DATE:"+plusDay(to,1).replaceAll("-",""),"SUMMARY:"+encode(title),"END:VEVENT");
  }
  for(const s of P.sprints)if(s.board===pickBoard)add(s.id,s.title,s.start,s.end);
  for(const c of D.activeItems(P))if(c.board===pickBoard&&c.due)add(c.id,labelItem(c),c.due);
  for(const r of P.releases)if(r.date)add(r.id,"Release · "+r.title,r.date);
  lines.push("END:VCALENDAR");
  const foldLine=line=>{let width=0,out="";for(const ch of line){const n=new TextEncoder().encode(ch).length;if(width+n>74){out+="\r\n ";width=1}out+=ch;width+=n}return out};
  download(lines.map(foldLine).join("\r\n")+"\r\n",P.meta.code+".ics","text/calendar;charset=utf-8");
}
function releasesView(){
  return `<div class="stack"><div class="line"><p class="note">Releases bündeln Karten über Board- und Sprintgrenzen.</p>${writeOK()?action("releaseEdit","+ Release","","primary"):""}</div>
  ${[...P.releases].sort((a,b)=>(a.date||"9").localeCompare(b.date||"9")).map(r=>{
    const cards=D.primary(P).filter(c=>c.release===r.id),s=scopeMetrics(cards);
    return `<section class="panel stack"><div class="line"><h2>${esc(r.title)}</h2><div class="row">${tag(r.status==="open"?"Geplant":"Ausgeliefert",r.status==="open"?"amber":"mint")}${fmtDay(r.date,true)}</div></div>
      ${md(r.note)}${progress(s.earned,s.points)}
      <p>${s.finished} von ${s.total} Karten · ${fmtNum(s.remaining)} SP offen · ${s.blocked} blockiert</p>
      <div class="row">${action("seeRelease","Versionshinweise",r.id)}${writeOK()?action("releaseEdit","Bearbeiten",r.id)+action("releaseAdd","Karten zuordnen",r.id,"soft")+action("releaseState",r.status==="open"?"Als ausgeliefert markieren":"Erneut öffnen",r.id):""}</div>
      <details><summary>Karten anzeigen</summary>${cards.map(c=>itemLine(c)).join("")||"<p>Noch ohne Karten.</p>"}</details></section>`;
  }).join("")||empty("Noch kein Release","Fasse mehrere Lieferungen zu einem Meilenstein zusammen.")}</div>`;
}
function releaseEdit(r){
  edit(r?"Release bearbeiten":"Release planen",lineField("Bezeichnung","rTitle",r?.title||"",'required maxlength="220"')+dateField("Zieldatum","rDate",r?.date||"")+textField("Ziel und Hinweise","rNote",r?.note||"",4,'maxlength="8000"'),()=>{
    const data={title:textOf("rTitle"),date:textOf("rDate"),note:textOf("rNote")};
    return commit(r?patch("releases",r,data):add("releases",{...data,status:"open"}));
  },{left:r?action("releaseDelete","Entfernen",r.id,"danger"):""});
}
function assignRelease(r){
  const cards=D.primary(P);
  if(!cards.length)return openCard(null,{release:r.id});
  edit("Karten · "+r.title,'<p class="note">Markierte Karten werden hierhin verschoben. Jede Karte hat höchstens ein Release.</p>'+
    fields(cards.map(c=>({id:c.id,title:labelItem(c)+(c.release&&c.release!==r.id?" · "+obj("releases",c.release).title:"")})),cards.filter(c=>c.release===r.id).map(c=>c.id),"releaseSelection"),()=>{
    const chosen=checkValues("releaseSelection");
    return commit(cards.filter(c=>c.release===r.id||chosen.includes(c.id)).map(c=>patch("items",c,{release:chosen.includes(c.id)?r.id:""})));
  });
}
function showRelease(r){
  const cards=D.primary(P).filter(c=>c.release===r.id),text=["# "+r.title,fmtDay(r.date,true),r.note,...[true,false].flatMap(b=>["\n## "+(b?"Ausgeliefert":"Noch offen"),...cards.filter(c=>done(c)===b).map(c=>"- "+labelItem(c))])].join("\n");
  modal("Versionshinweise",md(text)+'<div class="row"><button id="copyRelease">Kopieren</button><button id="downloadRelease">Markdown laden</button></div>');
  click("copyRelease",()=>copyText(text));click("downloadRelease",()=>download(text,r.title+".md","text/markdown"));
}
async function handlePlan(act,id){
  const s=obj("sprints",id),r=obj("releases",id);
  switch(act){
    case "changeSprint":return changeSprint(s);
    case "deleteSprint":return removeSprint(s);
    case "planTo":return sprintCards(s);
    case "startSprint":return startSprint(s);
    case "endSprint":return endSprint(s);
    case "days":return projectDays();
    case "sprintScope":planningLook=id;return render();
    case "sprintBoard":pickBoard=s.board;pickSprint=s.id;return go("board");
    case "newUnplanned":return openCard(null,{sprint:""});
    case "inSprint":return openCard(null,{sprint:s.id,board:s.board});
    case "burn":pickBoard=s.board;statScope=s.id;return go("report");
    case "month":return monthHop(id);
    case "today":calAnchor=day();return render();
    case "cardDay":return openCard(null,{due:id});
    case "calendarExport":return exportCalendar();
    case "releaseEdit":return releaseEdit(r);
    case "releaseAdd":return assignRelease(r);
    case "seeRelease":return showRelease(r);
    case "releaseState":{
      const next=r.status==="open"?"delivered":"open",open=D.primary(P).filter(c=>c.release===id&&!done(c));
      if(next==="delivered"&&open.length&&!await askConfirm("Trotz offener Arbeit ausliefern?",open.length+" offene Karten. Der Status der Karten bleibt unverändert.","Als ausgeliefert markieren",false))return;
      return commit(patch("releases",r,{status:next}));
    }
    case "releaseDelete":{
      if(await askConfirm("Release entfernen?",r.title+" wird entfernt. Die Karten bleiben erhalten.")&&await commit([...P.items.filter(c=>c.release===id&&!c.parent).map(c=>patch("items",c,{release:""})),drop("releases",r)]))dismiss();return;
    }
    default:return false;
  }
}
