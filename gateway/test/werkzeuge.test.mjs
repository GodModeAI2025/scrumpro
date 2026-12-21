import test from "node:test"
import {assert,local,D,uid} from "./lab.mjs"
import {cmds} from "../database.mjs"
for(const mode of ["REST","MCP"])test(mode+" · jedes Werkzeug mit tatsächlicher Wirkung am Testprojekt",async t=>{
 const app=await local(t),h=await app.client().signup("Entwurf"),{actor,project:p}=await h.project("Bearbeitung","WB"),project=p.id
 const rule=D.insert("rules",{title:"Übernehmen",event:"start",kind:"",action:"take",arg:"",text:"",when:"",enabled:false})
 const repo=D.insert("repos",{title:"demo/project",owner:"demo",slug:"project",url:"https://github.com/demo/project",bucket:p.buckets[0].id,vendor:"github"})
 await h.batch(project,rule,repo)
 const widget=await h.token(project,"write"),c=app.client(widget.value)
 const viewer=app.client((await h.token(project)).value)
 const catalog=cmds.specs(true),seen=new Set(),names=catalog.map(x=>x.name)
 const map=list=>list.map(x=>x.name).sort()
 assert.deepEqual(map(await viewer.get("tools")),map(cmds.specs(false)))
 assert.deepEqual(map(await c.get("tools")),map(catalog))
 assert.deepEqual(map((await c.rpc("tools/list",{})).tools),map(catalog))
 const read=async()=> (await h.get("projects/"+project)).project
 const call=async(name,args={})=>{
   const spec=catalog.find(t=>t.name===name)
   assert.ok(spec,"Kein Werkzeug "+name)
   const input={...(name==="project_list"?{}:{project}),...args}
   if(spec.write)input.revision=(await read()).rev
   let data
   if(mode==="MCP"){
     const result=await c.rpc("tools/call",{name,arguments:input})
     assert.ok(!result.isError,name+" · "+(result.isError?result.content[0].text:""))
     data=JSON.parse(result.content[0].text)
   }else data=await c.req("tools/"+name,input)
   seen.add(name)
   assert.notEqual(data,undefined)
   return data
 }
 assert.equal((await call("project_list"))[0].id,project)
 assert.equal((await call("project_info")).actor,actor)
 assert.ok((await call("project_schema")).fields.items.includes("priority"))
 await viewer.req("tools/card_add",{project,revision:2,title:"Unzulässig"},400)
 await c.req("tools/card_add",{project,revision:1,title:"Veralteter Stand"},400)
 const value=await call("card_add",{title:"Sonnenwiese",data:{points:8,due:"2029-12-01",blocked:"Gelände prüfen",links:[{title:"Skizze",url:"https://datei.example/plan"}]}})
 assert.equal(value.revision,3)
 const item=value.targets[0],board=p.boards[0].id
 const other=(await call("card_add",{title:"Besprechung"})).targets[0]
 await call("card_assign",{item,target:actor})
 assert.equal((await call("my_work")).rows[0].id,item)
 await call("task_add",{item,title:"Absperren"})
 await call("card_comment",{item,text:"Übermorgen öffnen"})
 await call("card_start",{item})
 assert.equal(D.lane(await read(),(await call("card_context",{item})).item),"doing")
 await call("card_finish",{item});assert.ok(D.done(await read(),(await call("card_context",{item})).item))
 await call("card_reopen",{item});assert.equal(D.lane(await read(),(await call("card_context",{item})).item),"todo")
 await call("card_link",{item,target:other,kind:"depends"})
 assert.equal((await call("card_dependencies",{item})).outgoing[0].to,other)
 assert.equal((await call("card_context",{item})).tasks[0].parent,item)
 assert.equal((await call("work_search",{query:"Übermorgen"})).rows[0].id,item)
 assert.equal((await call("work_backlog")).count,2)
 assert.equal((await call("work_due")).rows[0].id,item)
 assert.equal((await call("work_blocked")).count,1)
 await call("document_attach",{item,title:"Text.txt",text:"Anlage Nr. 1"})
 const linked=(await call("document_search",{query:"Skizze"})).links
 assert.equal(linked.count,1);assert.equal(linked.rows[0].item,item)
 assert.equal(linked.rows[0].url,(await call("card_context",{item})).links[0].url)
 assert.equal((await call("work_search",{query:"datei.example"})).rows[0].id,item)
 const doc=(await call("document_search",{query:"Anlage"})).rows[0]
 assert.equal(Buffer.from((await call("document_content",{file:doc.id})).content,"base64").toString(),"Anlage Nr. 1")
 const when=Date.now()+3600e3
 await call("remind_at",{item,time:when,text:"Nicht vergessen"})
 assert.equal((await call("my_reminders"))[0].at,when)
 await call("remind_remove",{item});assert.equal((await call("my_reminders")).length,0)
 const sprint=(await call("sprints_create",{data:{title:"Woche 1",board,start:"2030-10-01",end:"2030-10-07"}})).targets[0]
 await call("items_update",{id:item,data:{sprint}})
 await call("sprint_begin",{sprint})
 assert.equal((await call("sprint_active"))[0].sprint.id,sprint)
 assert.equal((await call("sprint_summary",{sprint})).summary.points,8)
 await c.req("tools/sprint_finish",{project,sprint,target:sprint,revision:(await read()).rev},400)
 assert.equal((await read()).sprints[0].status,"active")
 await call("sprint_finish",{sprint});assert.equal((await call("sprint_velocity"))[0].id,sprint)
 assert.equal((await call("project_rule_log")).count,0)
 const sets={
   cols:{title:"Prüfpunkt",lane:"doing",wip:2,rank:40,tone:"blue",board},
   sprints:{title:"Woche 2",board,start:"2030-10-10",end:"2030-10-14"},
   buckets:{title:"Eingang 9",note:"Ideen",rank:110,tone:"blue"},
   labels:{title:"Hinweis",tone:"blue"},
   comments:{item,text:"Nachtrag"},
   times:{item,day:"2029-11-29",minutes:60,text:"Aufbau",owner:actor},
   releases:{title:"Eins",note:"Ausgabe",date:"2030-12-23",status:"open"},
   retro:{sprint,title:"Tipp",mark:"bright",votes:[],body:"Teilnahme",card:""},
   updates:{sprint,title:"Wochenbericht",text:"Gut im Plan"},
   boards:{title:"Nebenboard",note:"Zusatz",rank:444}
 }
 for(const [area,data] of Object.entries(sets)){
    const id=(await call(area+"_create",{data})).targets[0]
    if(area==="boards")assert.deepEqual(D.columns(await read(),id).map(c=>c.lane),["todo","doing","done"])
    const patch=data.title?{title:data.title+" 2"}:{text:data.text+" 2"}
    await call(area+"_update",{id,data:patch})
    const row=await call(area+"_get",{id})
    assert.equal(row.title||row.text,patch.title||patch.text,area)
    assert.ok((await call(area+"_list")).rows.some(x=>x.id===id))
    await call(area+"_remove",{id})
    assert.ok(!(await read())[area].some(x=>x.id===id))
 }
 for(const key of ["items","members","repos","files","rules"]){
   const data=await call(key+"_list"),first=data.rows[0]
   assert.ok(first);assert.deepEqual(await call(key+"_get",{id:first.id}),first)
 }
 assert.ok((await call("project_activity")).count>20)
 assert.deepEqual([...seen].sort(),names.sort())
 t.diagnostic(mode+" · "+seen.size+" verschiedene Werkzeuge aufgerufen")
})
