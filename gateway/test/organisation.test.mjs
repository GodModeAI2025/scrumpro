import test from "node:test"
import {assert,local,D,uid,enroll} from "./lab.mjs"
import {hash} from "../database.mjs"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
const list=(u)=>u.get("organizations")
const read=async(u,id)=>(await list(u)).orgs.find(o=>o.id===id)
const create=async(h,title)=>(await h.req("organizations",{op:"new",title})).id
const op=(h,org)=>(op,data={},code)=>h.req("organizations",{op,org,...data},code)
const invite=async (h,g,org)=>{
 const pass=await op(h,org)("invite")
 const key=pass.link.split("=").at(-1),payload={op:"pass",key}
 assert.equal((await g.req("organizations",payload)).title,(await read(h,org)).title)
 assert.ok((await read(h,org)).passes.find(r=>r.id===pass.id).opened)
 await g.req("organizations",{...payload,action:"accept"})
 await g.req("organizations",{...payload,action:"accept"},410)
 assert.equal((await read(g,org)).role,"member")
}
const role=async(c,project)=>{
 const {project:p,actor}=await c.get("projects/"+project)
 return D.get(p,"members",actor).role
}
test("Organisationsrollen, Arbeitsbereiche, Rechtevorschau, Rücknahme und Übergabe",async t=>{
 const app=await local(t,{EDUCATION_DOMAINS:"studio.example"}),{client,db}=app
 const h=await client().signup("Ina"),g=await client().signup("Arno"),f=await client().signup("Lore")
 const {project:p}=await h.project("Inselwoche","WOC"),id=p.id,path="projects/"+id
 const priv=(await list(h)).privateId,org=await create(h,"Lesekreis"),run=op(h,org)
 const org2=await create(h,"Kurs"),tg=(await read(h,org2)).spaces[0].id
 const space=(await read(h,org)).spaces[0].id
 await run("space",{title:"Semester",space})
 await run("space",{title:"Nebenprojekte"})
 assert.equal((await read(h,org)).spaces.length,2)
 const link=await run("invite")
 await run("revoke",{id:link.id})
 await g.req("organizations",{op:"pass",key:link.link.split("=").at(-1),action:"accept"},410)
 await invite(h,g,org)
 assert.equal((await read(g,org)).members.length,0)
 assert.equal((await read(g,org)).budget,null)
 await op(g,org)("invite",{},403)
 await op(g,org)("budget",{limit:5,cents:1000,contact:"AG"},403)
 await run("member",{user:g.id,role:"people"})
 assert.ok((await read(g,org)).people)
 await invite(g,f,org)
 await op(g,org)("member",{user:f.id,role:"admin"},403)
 await run("member",{user:g.id,role:"billing"})
 await op(g,org)("budget",{limit:5,cents:1000,contact:"AG"})
 await op(g,org)("request",{kind:"capacity",amount:25,note:"Juni"})
 assert.equal((await read(h,org)).config.limit,5)
 assert.equal((await read(h,org)).requests[0].amount,25)
 await run("education",{},403)
 db.run("UPDATE accounts SET verified=? WHERE id=?",Date.now(),h.id)
 await run("education");assert.equal((await read(h,org)).budget.plan,"Bildung")
 await run("cancelEducation");assert.equal((await read(h,org)).budget.plan,"Eigenbetrieb")
 await run("member",{user:g.id,role:"member"})
 const gv=await enroll(h,g,id,"viewer"),pending=await h.req(path+"/invitations",{role:"viewer"})
 await run("assign",{user:g.id,role:"editor",space})
 const request={project:id,to:space},move=(v={})=>op(h,priv)("moveProject",{...request,...v})
 const old=await move()
 assert.deepEqual(old.projects[0].changes.map(c=>[c.from,c.to]),[["viewer","editor"]])
 assert.equal(await role(g,id),"viewer")
 await run("assign",{user:f.id,role:"viewer",space})
 await op(h,priv)("moveProject",{...request,approve:old.check},409)
 await f.get(path,403)
 assert.equal((await read(h,priv)).spaces[0].projects.length,1)
 const preview=await move()
 assert.equal(preview.projects[0].changes.length,2)
 await move({approve:preview.check})
 assert.equal(await role(g,id),"editor");assert.equal(await role(f,id),"viewer")
 await g.req("invitation",{key:pending.link.split("=").at(-1),action:"accept"},410)
 await h.req(path+"/owner",{actor:gv},409)
 assert.equal(await role(h,id),"owner")
 const who=async()=>D.get((await h.get(path)).project,"members",gv)
 await h.req(path+"/batch",{id:uid(),ops:[D.change("members",await who(),{role:"viewer"})]},403)
 await run("settings",{autoDeps:true,autoSummary:false})
 assert.equal((await g.get(path)).project.meta.autoDeps,true)
 await run("member",{user:g.id,role:"admin"})
 assert.equal(await role(g,id),"admin")
 await op(g,org)("remove",{user:h.id},409)
 await op(h,org)("leave",{},409)
 await run("member",{user:g.id,role:"member"})
 assert.equal(await role(g,id),"editor")
 const changes={space,to:tg}
 const ahead=await run("moveSpace",changes)
 assert.equal(ahead.projects[0].changes.length,2)
 assert.equal(await role(g,id),"editor");assert.equal(await role(f,id),"viewer")
 assert.equal((await read(h,org)).spaces.find(x=>x.id===space).users.length,2)
 await run("moveSpace",{...changes,approve:ahead.check})
 assert.equal(await role(g,id),"viewer")
 await f.get(path,403)
 assert.equal((await read(h,org2)).spaces.find(x=>x.id===space).projects[0].id,id)
 await run("remove",{user:f.id});await op(g,org)("leave");await run("delete")
 assert.equal(await read(h,org),undefined)
 await invite(h,f,org2)
 await op(h,org2)("assign",{project:id,user:f.id,role:"editor"})
 assert.equal(await role(f,id),"editor")
 await op(h,org2)("member",{user:f.id,role:"admin"})
 const actor=(await f.get(path)).actor
 await h.req(path+"/owner",{actor})
 assert.equal(await role(f,id),"owner")
 await op(h,org2)("member",{user:f.id,role:"member"},409)
 await op(h,org2)("leave")
 assert.equal(await role(f,id),"owner")
 assert.equal(await role(h,id),"admin")
})
test("Speicherobergrenze, gleicher Anhang im Team, abgebrochene Übertragung und historische Datei",async t=>{
 const {db,client,cleanup}=await local(t,{PROJECT_BYTES:"19"})
 const h=await client().signup("Nina"),g=await client().signup("Kai")
 const {project:p}=await h.project(),id=p.id,path="projects/"+id
 await enroll(h,g,id,"editor")
 const add=D.insert("items",D.baseItem(p,"Buch"))
 await h.batch(id,add)
 const c=client((await h.token(id,"write")).value)
 const text=Buffer.from("Text Nr. 1"),digest=hash(text),bytes=Buffer.from("Liegen"),other=hash(bytes)
 const put=path+"/files/"
 await h.req(put+digest,text);await h.req(put+other,bytes)
 await g.req(put+digest,text)
 await g.req(put+hash("Nacht"),Buffer.from("Nacht"),413)
 const note={title:"Buch.txt",item:add.id,digest,mime:"text/plain",size:text.length,parts:[],summary:"",content:text.toString()}
 const row=D.insert("files",note),row2=D.insert("files",{...note,title:"Kopie.txt"})
 await h.batch(id,row);const {project:q}=await g.batch(id,row2)
 await c.req("tools/document_attach",{project:id,revision:q.rev,item:add.id,title:"Zu groß",text:"Zu viel!"},413)
 assert.equal((await g.get(path)).project.rev,q.rev)
 assert.deepEqual(await h.get(put+digest),text)
 await h.batch(id,...q.files.map(f=>D.remove("files",f)))
 db.run("UPDATE files SET at=0")
 db.run("UPDATE fileclaims SET at=0")
 await cleanup()
 assert.equal(db.get("SELECT count(*) AS n FROM files").n,1)
 await g.get(put+digest,404)
 const restored=await h.req(path+"/archive",{rev:q.rev})
 assert.deepEqual(await h.get("projects/"+restored.project.id+"/files/"+digest),text)
 assert.equal(restored.project.files.length,2)
})
test("Domänenbeitritt, konfiguriertes Platzlimit, Zusatzkontingent und Rechnungsverweis",async t=>{
 const temp=mkdtempSync(join(tmpdir(),"scrumpro-stand-"))
 t.after(()=>rmSync(temp,{recursive:true,force:true}))
 const opts={SCRUMPRO_DB:join(temp,"projekt.db")}
 const first=await local(t,opts),h=await first.client().signup("Tom"),g=await first.client().signup("Greta")
 const org=await create(h,"Werkstatt"),space=(await read(h,org)).spaces[0].id
 const {project:p}=await h.project(),priv=(await list(h)).privateId,arg={project:p.id,to:space}
 const check=await op(h,priv)("moveProject",arg)
 await op(h,priv)("moveProject",{...arg,approve:check.check})
 await first.close()
 const args={plan:"Schule",perUser:25,seats:1,seatCents:125,extra:{[new Date().toISOString().slice(0,7)]:10},receipts:[{id:"A1",date:"2026-04-04",cents:125,url:"https://portal.example/01"}]}
 const next=await local(null,{...opts,ORG_DOMAINS:JSON.stringify({"studio.example":org}),ORG_LIMITS:JSON.stringify({[org]:args})})
 try{
  const owner=next.client(),guest=next.client()
  owner.set(h.session());guest.set(g.session())
  assert.equal((await list(guest)).match,null)
  await op(guest,org)("match",{},403)
  next.db.run("UPDATE accounts SET verified=? WHERE id=?",Date.now(),g.id)
  assert.equal((await list(guest)).match.id,org)
  await op(guest,org)("match")
  assert.equal((await read(guest,org)).count,2)
  await op(owner,org)("assign",{space,user:g.id,role:"viewer"})
  await op(owner,org)("assign",{space,user:g.id,role:"editor"},409)
  assert.equal(await role(guest,p.id),"viewer")
  const budget=(await read(owner,org)).budget
  assert.equal(budget.seats,1);assert.equal(budget.allowed,35)
  assert.equal(budget.receipts[0].url,"https://portal.example/01")
  assert.equal((await read(guest,org)).budget,null)
 }finally{await next.close()}
})
