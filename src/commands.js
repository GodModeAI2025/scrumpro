// Command contracts are shared verbatim by the in-app reference, REST and MCP.
function projectCommands(core){
  const map=new Map(),types={project:{type:"string",description:"Projekt-ID"},id:{type:"string",description:"Kennung im Projekt"},data:{type:"object",additionalProperties:true},limit:{type:"integer",minimum:1,maximum:500},offset:{type:"integer",minimum:0},revision:{type:"integer",minimum:1},query:{type:"string",maxLength:400},item:{type:"string"},sprint:{type:"string"},file:{type:"string"},target:{type:"string"},kind:{type:"string"},time:{type:"integer"},title:{type:"string"},content:{type:"string"},text:{type:"string"}};
  const command=(name,summary,req,optional,write,run)=>{
    const args=[...req,...optional];
    map.set(name,{name,description:summary+(write?" Benötigt den aktuellen Projektstand im Feld revision.":""),write,run,
      inputSchema:{type:"object",properties:Object.fromEntries(args.map(k=>[k,types[k]])),required:req,additionalProperties:false}});
  };
  const read=(name,desc,fn,req=[],opt=[])=>command(name,desc,["project",...req],opt,false,fn);
  const write=(name,desc,fn,req=[],opt=[])=>command(name,desc,["project","revision",...req],opt,true,fn);
  const page=(rows,a)=>({count:rows.length,rows:rows.slice(a.offset||0,(a.offset||0)+(a.limit||100))});
  const operations=(ops)=>({ops});
  const requireRow=(p,k,id)=>{
    const row=core.get(p,k,id);if(!row)throw Error("Eintrag nicht vorhanden.");return row;
  };
  const findItem=(p,id)=>{
    const found=p.items.find(c=>c.id===id||core.issueKey(p,c)===id||"#"+c.no===id);if(!found)throw Error("Karte nicht gefunden.");return found;
  };
  command("project_list","Zugängliche Projekte auflisten",[],[],false,c=>c.projects);
  read("project_info","Beschreibung, Rollen und Stand",({p,actor})=>({id:p.id,revision:p.rev,actor,meta:p.meta,role:core.get(p,"members",actor)?.role||"viewer"}));
  read("project_schema","Feldlisten, erlaubte Werte und Zugriffsrollen",()=>({fields:core.schema,values:core.enums,access:core.minRole}));
  read("project_activity","Projektverlauf in absteigender Reihenfolge",({p},a)=>page(p.history,a),[],["limit","offset"]);
  read("my_work","Mir zugeordnete offene Arbeit",({p,actor},a)=>page(core.activeItems(p).filter(c=>c.owners.includes(actor)&&!core.done(p,c)),a),[],["limit","offset"]);
  read("work_due","Unerledigte Arbeit mit Fälligkeitsdatum",({p},a)=>page(core.activeItems(p).filter(c=>c.due&&!core.done(p,c)).sort((x,y)=>x.due.localeCompare(y.due)),a),[],["limit","offset"]);
  read("work_blocked","Alle blockierten Karten und Aufgaben",({p},a)=>page(core.activeItems(p).filter(c=>core.blocked(p,c)),a),[],["limit","offset"]);
  read("work_backlog","Ungeplante Karten",({p},a)=>page(core.primary(p).filter(c=>!c.sprint).sort(core.order),a),[],["limit","offset"]);
  read("work_search","In Karten, Aufgaben, Kommentaren, Dokumenten suchen",({p},a)=>{
    const q=a.query.toLowerCase(),body=c=>[core.issueKey(p,c),c.title,c.desc,c.criteria,...c.links.flatMap(l=>[l.title,l.url]),...p.comments.filter(t=>t.item===c.id).map(t=>t.text),...p.files.filter(f=>f.item===c.id).flatMap(f=>[f.title,f.content,f.summary,...f.parts])].join(" ");
    return page(p.items.filter(c=>body(c).toLowerCase().includes(q)),a);
  },["query"],["limit","offset"]);
  read("sprint_summary","Sprintleistung und Verlauf",({p},a)=>({sprint:requireRow(p,"sprints",a.sprint),summary:core.sprintSummary(p,a.sprint),trace:p.trace.filter(t=>t.sprint===a.sprint)}),["sprint"]);
  read("sprint_active","Aktive Sprints und ihre Karten",({p})=>p.sprints.filter(s=>s.status==="active").map(s=>({sprint:s,cards:core.primary(p).filter(c=>c.sprint===s.id)})));
  read("sprint_velocity","Lieferleistung abgeschlossener Sprints",({p})=>p.sprints.filter(s=>s.status==="closed").map(s=>({id:s.id,title:s.title,board:s.board,points:s.velocity})));
  read("card_context","Karte, Aufgaben, Gespräch, Zeiten, Dateien und externe Verweise",({p},a)=>{
    const item=findItem(p,a.item),rows=k=>p[k].filter(x=>x.item===item.id);
    return {item,links:item.links,tasks:core.child(p,item),comments:rows("comments"),files:rows("files"),times:rows("times")};
  },["item"]);
  read("card_dependencies","Eingehende und ausgehende Beziehungen",({p},a)=>{
    const item=findItem(p,a.item);
    return {outgoing:item.edges,incoming:p.items.flatMap(c=>c.edges.filter(e=>e.to===item.id).map(e=>({from:c.id,kind:e.kind})))};
  },["item"]);
  read("project_rule_log","Regeläufe anzeigen",({p},a)=>page(p.history.filter(h=>!!h.rule),a),[],["limit","offset"]);
  read("document_search","Dateien und Verweise finden. Externe Links werden nicht abgerufen.",({p},a)=>{
    const q=a.query.toLowerCase(),matches=xs=>xs.join(" ").toLowerCase().includes(q);
    const files=p.files.filter(f=>matches([f.title,f.content,f.summary,...f.parts]));
    const links=p.items.flatMap(c=>c.links.filter(l=>matches([l.title,l.url])).map(l=>({item:c.id,title:l.title,url:l.url})));
    return {...page(files,a),links:page(links,a)};
  },["query"],["limit","offset"]);
  read("document_content","Anhang laden, base64-kodiert",async(ctx,a)=>{
    const f=requireRow(ctx.p,"files",a.file);return {id:f.id,title:f.title,mime:f.mime,digest:f.digest,content:await ctx.readFile(f)};
  },["file"]);
  read("my_reminders","Meine privaten Erinnerungen",ctx=>ctx.reminders());
  write("remind_at","Private Erinnerung setzen",(ctx,a)=>ctx.remind(findItem(ctx.p,a.item).id,a.time,a.text),["item","time"],["text"]);
  write("remind_remove","Private Erinnerung entfernen",(ctx,a)=>ctx.remind(findItem(ctx.p,a.item).id,0),["item"]);
  write("document_attach","Textdatei an Karte anhängen",(ctx,a)=>ctx.attach(findItem(ctx.p,a.item),a.title,a.text),["item","title","text"]);
  write("card_add","Karte mit Vorgabewerten anlegen",({p},a)=>operations([core.insert("items",core.baseItem(p,a.title,{...a.data,title:a.title}))]),["title"],["data"]);
  write("task_add","Teilaufgabe anlegen",({p},a)=>{
    const c=findItem(p,a.item);
    return operations([core.insert("items",core.baseItem(p,a.title,{...a.data,title:a.title,board:c.board,parent:c.id,kind:"task"}))]);
  },["item","title"],["data"]);
  write("card_comment","Beitrag zu einer Karte ergänzen",({p},a)=>operations([core.insert("comments",{text:a.text,item:findItem(p,a.item).id})]),["item","text"]);
  for(const [suffix,verb,lane] of [["finish","abschließen","done"],["start","starten","doing"],["reopen","wieder öffnen","todo"]]){
    write("card_"+suffix,"Karte "+verb,({p},a)=>{
      const c=findItem(p,a.item),dest=core.columns(p,c.board).find(x=>x.lane===lane);if(!dest)throw Error("Keine passende Zielspalte.");
      return operations([core.change("items",c,{col:dest.id})]);
    },["item"]);
  }
  write("card_assign","Eine Person der Karte hinzufügen",({p},a)=>{
    const c=findItem(p,a.item),person=requireRow(p,"members",a.target);
    return operations([core.change("items",c,{owners:[...new Set([...c.owners,person.id])]})]);
  },["item","target"]);
  write("card_link","Beziehung setzen oder mit kind remove entfernen",({p},a)=>{
    const c=findItem(p,a.item),id=findItem(p,a.target).id,edges=c.edges.filter(e=>e.to!==id);
    if(a.kind!=="remove")edges.push({to:id,kind:a.kind});
    return operations([core.change("items",c,{edges})]);
  },["item","target","kind"]);
  write("sprint_begin","Sprint aktivieren",({p},a)=>operations([core.change("sprints",requireRow(p,"sprints",a.sprint),{status:"active"})]),["sprint"]);
  write("sprint_finish","Sprint abschließen und offene Karten in den Backlog oder Zielsprint übertragen",({p},a)=>{
    const source=requireRow(p,"sprints",a.sprint);
    if(a.target){
      const dest=requireRow(p,"sprints",a.target);
      if(dest.id===source.id||dest.status==="closed"||dest.board!==source.board)throw Error("Anderen offenen Sprint desselben Boards auswählen.");
    }
    return operations([
      core.change("sprints",source,{status:"closed"}),
      ...core.primary(p).filter(c=>c.sprint===a.sprint&&!core.done(p,c)).map(c=>core.change("items",c,{sprint:a.target||""}))
    ]);
  },["sprint"],["target"]);
  for(const area of core.listKeys){
    const title=core.names[area],fields=core.schema[area];
    read(area+"_list",title+" · Übersicht",({p},a)=>page(p[area],a),[],["limit","offset"]);
    read(area+"_get",title+" · Einzelansicht",({p},a)=>requireRow(p,area,a.id),["id"]);
    if(["files","members","rules","repos"].includes(area))continue;
    const validData=(data,creating=false)=>{
      if(!data||typeof data!=="object"||Object.keys(data).some(k=>!fields.split(" ").includes(k)))throw Error("Bitte Feldliste prüfen.");
      if(area==="sprints"&&Object.keys(data).some(k=>!["title","start","end","board","off","capacity","goal"].includes(k)))throw Error("Nutze die Sprintbefehle für Statuswechsel.");
      return data;
    };
    write(area+"_update",title+" · Felder ändern · "+fields,({p},a)=>operations([core.change(area,requireRow(p,area,a.id),validData(a.data))]),["id","data"]);
    if(!["items"].includes(area)){
      write(area+"_create",title+" · Eintrag anlegen · "+fields,({p},a)=>{
        const data=validData(a.data,true),record=area==="sprints"?core.sprint(p,data.title,data.start,data.end,data):data;
        const op=core.insert(area,record),ops=[op];
        if(area==="boards")for(const [rank,lane] of ["todo","doing","done"].entries()){
          ops.push(core.insert("cols",{title:core.enums.lanes[lane],tone:["stone","indigo","mint"][rank],rank:rank*100,wip:0,lane,board:op.id}));
        }
        return operations(ops);
      },["data"]);
      write(area+"_remove",title+(area==="boards"?" · Leeres Board samt Spalten entfernen":" · Entfernen"),({p},a)=>{
        const ops=[core.remove(area,requireRow(p,area,a.id))];
        if(area==="boards"){
          if(p.items.some(c=>c.board===a.id)||p.sprints.some(s=>s.board===a.id))throw Error("Dieses Board enthält noch Karten oder Sprints.");
          for(const col of core.columns(p,a.id))ops.push(core.remove("cols",col));
        }
        return operations(ops);
      },["id"]);
    }
  }
  const specs=writeOK=>[...map.values()].filter(cmd=>writeOK||!cmd.write).map(({run,...cmd})=>cmd);
  async function invoke(name,ctx,input={}){
    const cmd=map.get(name);
    if(!cmd||cmd.write&&!ctx.write)throw Error("Werkzeug nicht freigegeben.");
    const {required,properties}=cmd.inputSchema;
    if(!input||typeof input!=="object"||required.some(k=>!Object.hasOwn(input,k))||Object.keys(input).some(k=>!Object.hasOwn(properties,k)))throw Error("Argumente prüfen.");
    for(const [k,v] of Object.entries(input)){
      const f=properties[k];
      if(f.type==="integer"?(!Number.isSafeInteger(v)||v<f.minimum||v>f.maximum):typeof v!==f.type||v===null||Array.isArray(v)||v?.length>f.maxLength)throw Error("Argument prüfen · "+k);
    }
    if(cmd.write&&input.revision!==ctx.p.rev)throw Error("Der Stand wurde geändert. Aktuelle Revision laden.");
    const result=await cmd.run(ctx,input);
    if(cmd.write&&result?.ops)return ctx.commit(result.ops);
    return result;
  }
  return {specs,invoke};
}
if(typeof module!=="undefined"&&module.exports)module.exports=projectCommands;
function toolCatalog(){
  const registry=projectCommands(D);
  modal("Schnittstellen und Werkzeuge",`<p>Der selbst betriebene Webdienst stellt diese Befehle über REST und MCP bereit. Persönliche Token werden für ein Projekt und einen Zeitraum vergeben. Schreibzugriff erfordert zusätzlich den aktuellen Projektstand.</p>
    <p class="note">WebMCP in diesem Tab gibt nur die Zusammenfassung frei, die unter „WebMCP“ beschrieben ist.</p>
    ${lineField("Werkzeug suchen","cmdFilter","","autofocus")}
    <div class="row">${action("cloud","Webdienst")}${action("webmcp","WebMCP im Browser")}</div>
    <div id="cmdList" class="stack tight"></div>`,{wide:true});
  const all=registry.specs(true);
  function showCommands(){
    const q=fold(textOf("cmdFilter")),list=all.filter(a=>fold(a.name+" "+a.description).includes(q));
    html("cmdList",'<b>'+list.length+' Werkzeuge</b>'+list.map(t=>'<details><summary>'+esc(t.name)+' · '+(t.write?"Ändern":"Lesen")+'</summary><p>'+esc(t.description)+'</p><pre class="docText" tabindex="0">'+esc(JSON.stringify(t.inputSchema,null,2))+'</pre></details>').join(""));
  }
  showCommands();on("cmdFilter","input",showCommands);
}
