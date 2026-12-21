let statScope="",statRelease="",graphDone=true,graphExtra=false,graphQuery="",graphZoom=1;
function reportSet(){
  const s=obj("sprints",statScope);
  const items=D.primary(P).filter(c=>c.board===pickBoard&&(!s||c.sprint===s.id)&&(!statRelease||c.release===statRelease));
  const ids=new Set(items.flatMap(c=>[c.id,...D.child(P,c).map(t=>t.id)]));
  const times=P.times.filter(t=>ids.has(t.item));
  return {s,items,ids,times,m:scopeMetrics(items)};
}
function tableGrid(head,rows,label="Daten"){
  return '<div class="tableWrap" tabindex="0" role="region" aria-label="'+esc(label)+'"><table><thead><tr>'+head.map(t=>'<th scope="col">'+esc(t)+'</th>').join("")+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map((v,i)=>i?'<td>'+esc(v)+'</td>':'<th scope="row">'+esc(v)+'</th>').join("")+'</tr>').join("")+'</tbody></table></div>';
}
const burnRows=s=>{
  const v=forecast(P,s.board),totalDays=diffDay(s.start,s.end)+1;
  const samples=P.trace.filter(t=>t.sprint===s.id).sort((a,b)=>a.at-b.at),closed=s.status==="closed";
  const days=workdays(s),total=days.length||1;
  const first=s.status==="planned"?D.sprintSummary(P,s.id).points:s.startScope;
  let left=first,scope=first,earned=0,passed=0,pi=0,projected;
  const last=closed?s.end:day();
  const output=[{date:"Start",ideal:first,scope:first,remaining:first,earned:0,forecast:null}];
  for(let i=0;i<totalDays;i++){
    const d=plusDay(s.start,i),rest=s.off.includes(d);
    if(!rest)passed++;
    while(pi<samples.length&&(day(samples[pi].at)<=d||(closed&&d===s.end))){
      const point=samples[pi++];scope=point.points;earned=point.earned;left=Math.max(0,scope-earned);
    }
    const known=d<=last&&s.status!=="planned";
    if(known)projected=left;
    else if(!rest)projected=Math.max(0,(projected??first)-v.perDay);
    output.push({date:d,rest,scope:known?scope:null,remaining:known?left:null,ideal:Math.max(0,first*(total-passed)/total),earned:known?earned:null,
      forecast:v.perDay&&d>=last&&!closed?(projected??first):null});
  }
  return output;
};
function trendPlot(points,series,title){
  const maxV=Math.max(1,...points.flatMap(r=>series.map(([k])=>Math.ceil(r[k]||0)))),N=points.length;
  const width=690,h=215,top=20,w=560,ox=83,y=n=>top+h-h*(n/maxV),x=i=>ox+w*i/Math.max(1,N-1);
  const seriesLines=series.map(([k,name,tone,style])=>{
    let draw=false,line="",dots="";
    points.forEach((v,i)=>{if(v[k]==null){draw=false;return}
      line+=(draw?" L":"M")+x(i)+" "+y(v[k]);draw=true;
      if(N<35||k==="remaining"&&i===N-1)dots+=`<circle cx="${x(i)}" cy="${y(v[k])}" r="3" fill="var(--${tone})"><title>${esc(v.date)} · ${name} · ${fmtNum(v[k])}</title></circle>`;
    });
    return `<path d="${line}" fill="none" stroke="var(--${tone})" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="${style||"none"}"/>${dots}`;
  }).join("");
  const names=series.filter(([k])=>points.some(r=>r[k]!==null)).map(([k,name,tone,style])=>'<span style="color:var(--'+tone+');border-bottom:3px '+(style?"dashed":"solid")+' currentColor">'+name+'</span>').join("");
  const pos=[...new Set(Array.from({length:Math.min(7,N)},(_,i)=>Math.round(i*(N-1)/(Math.min(7,N)-1))))];
  const grid=Array.from({length:5},(_,i)=>maxV*i/4).map(n=>`<line x1="${ox}" x2="${ox+w}" y1="${y(n)}" y2="${y(n)}" stroke="var(--stroke)"/><text x="${ox-8}" y="${y(n)+5}" text-anchor="end">${fmtNum(n,2)}</text>`).join("");
  const dates=pos.map(i=>`<text x="${x(i)}" y="${top+h+26}" text-anchor="middle">${D.iso(points[i].date)?fmtDay(points[i].date):esc(clip(points[i].date,9))}</text>`).join("");
  return `<div class="row">${names}</div><div class="chartWrap" tabindex="0" role="region" aria-label="${esc(title)}">
    <svg role="img" aria-label="${esc(title)} in Story Points. Werte stehen in der Tabelle." viewBox="0 0 ${width} 278">${grid}${seriesLines}${dates}</svg></div>`;
}
const pointCell=v=>v==null?"–":fmtNum(v,2);
function burndown(s){
  const rows=burnRows(s),empty=!P.trace.some(t=>t.sprint===s.id)&&s.status==="closed";
  return `<section class="panel stack">
    <div class="line"><h2>Burndown · ${esc(s.title)}</h2>${tag(E.states[s.status])}</div>
    <p class="note">${sprintSpan(s)} · ${workdayLabel(workdays(s).length)}. Freie Tage reduzieren die Ideallinie nicht. Die Prognose nutzt die erreichten Punkte je Arbeitstag bisheriger Sprints.</p>
    ${empty?'<p>Nur Abschlusswert vorhanden · '+fmtNum(s.velocity)+' SP.</p>':trendPlot(rows,[["ideal","Ideal","stone","5 5"],["scope","Umfang","violet","2 6"],["remaining","Rest","accent"],["forecast","Prognose","amber","9 5"]],"Verlauf bis Sprintende")+
      '<details><summary>Tageswerte</summary>'+tableGrid(["Datum","Umfang","Erledigt","Rest","Ideal","Prognose"],rows.map(r=>[r.date+(r.rest?" · frei":""),...[r.scope,r.earned,r.remaining,r.ideal,r.forecast].map(pointCell)]),"Tageswerte")+'</details>'}
    ${s.status==="closed"?'<p>'+s.actual.length+' abgeschlossen · '+s.carried.length+' übertragen · '+fmtNum(s.velocity)+' SP geliefert.</p>':""}
    <div class="row">${action("createUpdate","Sprintbericht",s.id,"soft")}${!empty?action("burnCSV","Verlauf als CSV",s.id):""}</div>
    </section>`;
}
function reportView(){
  const sprints=P.sprints.filter(s=>s.board===pickBoard).sort((a,b)=>b.start.localeCompare(a.start));
  if(statScope!=="*"&&!sprints.some(s=>s.id===statScope))statScope=activeSprint()?.id||"*";
  if(!obj("releases",statRelease))statRelease="";
  const {s,items,times,m}=reportSet(),closed=sprints.filter(v=>v.status==="closed").reverse(),v=forecast(),members=P.members.map(person=>{
    const assigned=items.filter(c=>c.owners.includes(person.id)),tracked=times.filter(t=>t.owner===person.id);
    return [person.name,assigned.length,assigned.filter(c=>done(c)).length,fmtNum(assigned.reduce((sum,c)=>sum+c.points,0)),fmtNum(tracked.reduce((n,t)=>n+t.minutes/60,0),2)];
  });
  const upcoming=m.remaining===0?"Ziel erreicht":m.predict?m.predict+(m.predict===1?" Sprint":" Sprints"):"Daten fehlen";
  const amount=items.reduce((sum,x)=>sum+x.estimate+D.child(P,x).reduce((a,c)=>a+c.estimate,0),0);
  const attention=items.filter(c=>!done(c)&&(D.blocked(P,c)||c.due&&c.due<=day()||!c.owners.length));
  const boardTitle=obj("boards",pickBoard).title;
  const scope=s?s.title:"Gesamtes Board",release=obj("releases",statRelease)?.title||"Alle Releases";
  const printRows=attention.map(c=>[keyOf(c)+" · "+c.title,col(c).title,
    c.owners.map(id=>person(id)).join(", ")||"Offen",fmtDay(c.due,true),
    [D.blocked(P,c)?(c.blocked?"Blockiert":"Abhängigkeit offen"):"",c.due&&c.due<day()?"Überfällig":c.due===day()?"Heute fällig":"",!c.owners.length?"Ohne Zuweisung":""].filter(Boolean).join(" · ")]);
  return `<div class="stack reportPage">
    <header class="printReport"><div class="line"><strong>scrumpro · Auswertung</strong><span>Stand ${esc(dateText(Date.now()))}</span></div>
      <h1>${esc(P.meta.title)}${P.meta.title!==boardTitle?" · "+esc(boardTitle):""}</h1>
      <p>${esc(scope)} · ${esc(release)}${$("demoTag").hidden?"":" · Beispiel"}</p>
    </header>
    <div class="line no-print"><div class="row">
      ${boardSelect()}${selectField("Zeitraum","statSprint",[["*","Gesamtes Board"],...choices(sprints)],statScope)}
      ${selectField("Lieferung","statRelease",choices(P.releases,"Alle Releases"),statRelease)}</div>
      <div class="row no-print">${action("openPrint","Druck / PDF")}${action("reportCSV","Karten als CSV")}</div></div>
    <div class="tiles">
      ${spark("Abgeschlossen",m.finished+" / "+m.total,"Hauptkarten")}
      ${spark("Erreicht",fmtNum(m.earned)+" SP",fmtNum(m.remaining)+" SP offen")}
      ${spark("Durchlaufzeit",fmtNum(m.cycle,2)+(fmtNum(m.cycle,2)==="1"?" Tag":" Tage"),"Start bis Fertigstellung")}
      ${spark("Durchsatz",m.throughput,"Fertig in 14 Tagen")}
      ${spark("Blockiert",m.blocked,m.late+" überfällig")}
      ${spark("Prognose",upcoming,"Aus bisheriger Velocity")}
      ${spark("Ohne Zuweisung",m.noOwner,"Offene Karten")}
      ${P.meta.trackHours?spark("Arbeitszeit",fmtNum(m.hours,2)+" h",fmtNum(amount,2)+" h geplant"):""}
    </div>
    ${statRelease?'<p class="note">Kennzahlen und Teamtabelle sind auf die Lieferung gefiltert. Diagramme zeigen jeweils ganze Sprints.</p>':""}
    ${s?burndown(s):""}
    <section class="printReport itemReport panel"><h2>Braucht Aufmerksamkeit</h2>
      ${attention.length?tableGrid(["Karte","Status","Zuständig","Fällig","Hinweise"],printRows,"Aufmerksamkeit"):
        "<p>Keine blockierten, unbesetzten oder fälligen Karten.</p>"}
    </section>
    <div class="visual"><section class="panel stack"><h2>Arbeit je Spalte</h2>
      ${columnList().map(t=>{
        const count=items.filter(c=>c.col===t.id).length;
        return '<div class="stack tight"><div class="line">'+tag(t.title,t.tone)+'<b>'+count+(t.wip?" / "+t.wip+(t.wip===1?" Platz":" Plätze"):"")+'</b></div>'+progress(count,t.wip||items.length,t.title)+'</div>';
      }).join("")}</section>
    <section class="panel stack"><h2>Velocity</h2><p>Ø ${fmtNum(v.velocity)} SP je abgeschlossenem Sprint</p>
      ${closed.length>1?trendPlot(closed.map((s,i)=>({date:"Nr. "+(i+1),sp:s.velocity,scope:s.startScope||null})),[["scope","Start","stone","6 5"],["sp","Geliefert","accent"]],"Sprintvergleich"):""}
      ${closed.length?tableGrid(["Nr.","Sprint","Start (SP)","Geliefert (SP)"],closed.map((s,i)=>[i+1,s.title,s.startScope||"–",s.velocity]),"Velocity"):'<p class="note">Ein Abschluss liefert die erste Messung.</p>'}
    </section></div>
    <section class="panel stack"><h2>Team</h2>
      <p class="note">Bei geteilter Zuständigkeit erscheint die Karte für jede zugewiesene Person. Das Board zählt sie einmal.</p>
      ${tableGrid(["Name","Karten","Erledigt","SP",...(P.meta.trackHours?["Stunden"]:[])],members.map(r=>r.slice(0,P.meta.trackHours?5:4)),"Team und Kapazität")}
    </section>
    ${P.meta.trackHours?`<section class="panel stack"><div class="line"><h2>Zeiten</h2>${action("timesCSV","Zeiten als CSV")}</div>
      ${times.length?tableGrid(["Datum","Person","Karte","Stunden","Notiz"],times.map(t=>[t.day,person(t.owner),keyOf(getItem(t.item)),fmtNum(t.minutes/60,2),t.text]),"Buchungen"):"<p>Noch keine Zeiten erfasst.</p>"}</section>`:""}
    <section class="panel stack tight no-print"><h2>Braucht Aufmerksamkeit</h2>
    ${attention.length?attention.map(c=>itemLine(c)).join(""):
      "<p>Keine blockierten, unbesetzten oder fälligen Karten.</p>"}</section></div>`;
}
function finishCharts(){
  for(const node of $$(".chartWrap,.tableWrap",$("workspace")))node.onkeydown=e=>{
    if(e.target!==node||!["End","Home","ArrowRight","ArrowLeft"].includes(e.key))return;
    e.preventDefault();node.scrollLeft=e.key==="End"?node.scrollWidth:e.key==="Home"?0:node.scrollLeft+(e.key==="ArrowLeft"?-1:1)*node.clientWidth*.55;
  };
}
function graphView(){
  return `<div class="stack">
    <div class="line"><div class="row">${boardSelect()}${checkField("Erledigte Karten","showComplete",graphDone)}${checkField("Verwandte und Duplikate","related",graphExtra)}</div>
    <div class="row">${action("zoomGraph","Kleiner","-1")}${action("zoomGraph","Größer","1")}</div></div>
    ${lineField("Netz eingrenzen","graphSearch",graphQuery,'placeholder="Kürzel, Nummer oder Titel"')}
    <section class="panel stack"><div class="row">${tag("Blockiert durch","rose")}${tag("Abhängig von · gestrichelt","amber")}${tag("Erledigt oder weiterer Bezug","stone")}</div>
    <p class="note">Von links nach rechts lesen. Aufgaben erscheinen unter ihrer Hauptkarte. Externe Karten zeigen ihr Board. Zyklen werden als Rückverbindung dargestellt.</p>
    <div id="netGraph"></div><div id="graphList"></div></section></div>`;
}
function drawNetwork(){
  const map=new Map(),edges=[],near=new Set();
  for(const c of D.activeItems(P)){
    for(const e of c.edges){
      const other=getItem(e.to);if(other?.archived||(!graphExtra&&["related","duplicate"].includes(e.kind)))continue;
      const to=D.root(P,c),from=D.root(P,other);
      if(to.board!==pickBoard&&from.board!==pickBoard||!graphDone&&(done(to)||done(from)))continue;
      const name=labelItem(c)+" · "+E.edge[e.kind]+" · "+labelItem(other);
      if(graphQuery&&!fold(name).includes(fold(graphQuery)))continue;
      if(!D.same(to.id,from.id)){
        map.set(from.id,from);map.set(to.id,to);near.add(from.id);near.add(to.id);
      }
      edges.push({from,to,kind:e.kind,name,source:c});
    }
  }
  if(!edges.length){
    html("netGraph",empty("Keine sichtbaren Verknüpfungen","Öffne eine Karte und füge bei „Bezüge“ eine Abhängigkeit hinzu. Alternativ kannst du im Beschreibungstext eine Nummer wie #2 erwähnen.",action("navigate","Zum Board","board")));html("graphList","");return;
  }
  const picked=Array.from(near).slice(0,200),visible=new Set(picked);
  const usage=edges.filter(e=>e.from.id!==e.to.id&&visible.has(e.from.id)&&visible.has(e.to.id));
  const levels=new Map(),count=new Map(picked.map(id=>[id,0])),links=new Map(picked.map(id=>[id,[]]));
  for(const {from,to} of usage){links.get(from.id).push(to.id);count.set(to.id,count.get(to.id)+1)}
  const queue=picked.filter(id=>!count.get(id));
  for(let id of queue){
    if(!levels.has(id))levels.set(id,0);
    for(const out of links.get(id)){
      count.set(out,count.get(out)-1);levels.set(out,Math.max(levels.get(out)||0,levels.get(id)+1));
      if(!count.get(out))queue.push(out);
    }
  }
  let max=Math.max(0,...levels.values());
  for(const k of picked)if(!levels.has(k))levels.set(k,++max);
  const w=Math.round(182*graphZoom),h=Math.round(115*graphZoom),gap=78,margin=38;
  const columns=Array.from({length:max+1},()=>[]);
  for(const k of picked)columns[levels.get(k)].push(k);
  const high=Math.max(1,...columns.map(x=>x.length)),coords=new Map();
  columns.forEach((set,n)=>set.forEach((k,i)=>coords.set(k,{x:margin+n*(w+gap),y:margin+((high-set.length)/2+i)*(h+44)})));
  const width=(max+1)*(w+gap)+margin*2,height=high*(h+44)+2*margin;
  const curves=usage.map(({from,to,kind,name})=>{
    const a=coords.get(from.id),b=coords.get(to.id),x=a.x+w,y=a.y+h/2,u=b.x,v=b.y+h/2;
    const clr=done(from)?"stone":kind==="blocked"?"rose":kind==="depends"?"amber":"stone";
    const path=u>x?`M${x} ${y} C${x+42} ${y} ${u-42} ${v} ${u} ${v}`:`M${x} ${y} Q${x+29} ${y} ${x+29} ${a.y-19} L${u-14} ${b.y-19} Q${u-29} ${v} ${u} ${v}`;
    return `<path d="${path}" fill="none" stroke="var(--${clr})" stroke-width="2.4" ${kind==="depends"?'stroke-dasharray="6 4"':""}><title>${esc(name)}</title></path><path d="M${u} ${v}l-9 -6v12z" fill="var(--${clr})"/>`;
  }).join("");
  const buttons=picked.map(id=>{
    const c=map.get(id),{x,y}=coords.get(id),external=c.board!==pickBoard;
    const extra=external?obj("boards",c.board).title:col(c).title;
    return `<button type="button" class="edge" data-act="card" data-ref="${id}" title="${esc(labelItem(c)+" · "+extra)}" style="--lines:${graphZoom<1?1:2};left:${x}px;top:${y}px;width:${w}px;height:${h}px;${external?"background:var(--subtle);border-style:dashed":""}">
      <b>${keyOf(c)} ${done(c)?"✓":""}</b><span>${esc(c.title)}</span><small class="truncate">${esc(extra)}</small></button>`;
  }).join("");
  html("netGraph",(near.size>200?'<p class="notice">Die Grafik zeigt die ersten 200 Karten. Suche einen Teilbereich oder nutze die vollständige Liste.</p>':"")+
    (buttons?`<div class="tableWrap" role="region" tabindex="0" aria-label="Abhängigkeitsgrafik"><div class="graphNodes" style="width:${width}px;height:${height}px">
      <svg width="${width}" height="${height}" aria-hidden="true">${curves}</svg>${buttons}</div></div>`:""));
  html("graphList",'<h3>'+edges.length+' Beziehungen</h3>'+edges.map(e=>action("dependencies",e.name,e.source.id,"bigLink")).join(""));
  finishCharts();
}
