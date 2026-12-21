import test from "node:test"
import {assert,local,secret,D,uid,enroll} from "./lab.mjs"
import {createHmac} from "node:crypto"
import {collector} from "./collector.mjs"
import {mkdtempSync,rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"

test("Lokaler SMTP-Empfänger · Bestätigung, Einzelversand, Einladungen, Fälligkeit, Erinnerung und Passwortwechsel",async t=>{
 const {received,options}=await collector(t)
 const app=await local(t,options),h=await app.client().signup("Anna")
 const extract=()=>received.at(-1).text.match(/nachweis=([a-z0-9_-]{43})/i)?.[1]
 assert.ok(h.account.sent&&extract())
 const proof=extract();await h.req("proof",{kind:"verify",proof})
 await h.req("proof",{kind:"verify",proof},400)
 assert.ok((await h.get("session")).verified)
 const {project:p,actor}=await h.project(),path="projects/"+p.id
 const invite=await h.req(path+"/invitations",{role:"viewer",send:true,email:"rolle@studio.example"})
 assert.ok(received.at(-1).text.includes(invite.link))
 assert.deepEqual(received.at(-1).to,["<rolle@studio.example>"])
 const addr=["lea@studio.example","jana@studio.example"]
 const letter={via:"smtp",to:addr,title:"Stand",text:"Sprint. Ziel erreicht."}
 await h.req(path+"/send",letter)
 const got=received.at(-1);assert.deepEqual(got.to,addr.map(x=>"<"+x+">"))
 assert.ok(got.text.includes("Ziel erreicht.")&&!got.header.includes(addr[1]))
 await h.req(path+"/send",{...letter,title:"Stand\nNoch ein Titel"},400)
 const zone=["Europe/Berlin","Pacific/Kiritimati","America/New_York"].find(z=>Number(new Intl.DateTimeFormat("en",{hour:"2-digit",hourCycle:"h23",timeZone:z}).format(Date.now()))>=8)
 await h.req(path+"/alerts",{save:true,due:true,zone})
 const task=D.insert("items",D.baseItem(p,"Buchruecken",{owners:[actor],due:"2023-10-10"}))
 await h.batch(p.id,task)
 await h.req(path+"/reminders",{item:task.id,note:"Privater Zettel",at:Date.now()+10000})
 app.db.run("UPDATE reminders SET at=0")
 const count=received.length
 await app.cleanup();await app.cleanup()
 assert.equal(received.length,count+2)
 assert.equal(received.slice(count).filter(m=>m.text.includes("Buchruecken")).length,2)
 assert.equal(received.slice(count).filter(m=>m.text.includes("Privater Zettel")).length,1)
 assert.deepEqual(await h.get(path+"/reminders"),[])
 await h.req("forgot",{email:h.data.email})
 assert.ok(extract());const password=secret()
 await h.req("proof",{kind:"reset",proof:extract(),password})
 await h.get("session",401);await h.req("login",h.data,401)
 await h.req("login",{email:h.data.email,password});assert.equal((await h.get("session")).id,h.id)
 await h.req("verify",{});assert.ok(extract())
})
test("Kontrollierte Dienste · Arbeitszuordnung, Slack-Aktionen, Quellen, Modell, private Hinweise und Kontingent",async t=>{
 const temp=mkdtempSync(join(tmpdir(),"scrumpro-web-"))
 t.after(()=>rmSync(temp,{recursive:true,force:true}))
 const opts={SCRUMPRO_DB:join(temp,"projekt.db")}
 const first=await local(t,opts),h=await first.client().signup("Ola"),g=await first.client().signup("Ida"),v=await first.client().signup("Jule")
 const {project:p,actor}=await h.project(),path="projects/"+p.id,viewer=await enroll(h,v,p.id,"viewer")
 await enroll(h,g,p.id,"editor")
 const repos=["github","gitlab","bitbucket"].map(vendor=>D.insert("repos",{title:"demo/project",owner:"demo",slug:"project",url:"https://"+({github:"github.com",gitlab:"gitlab.com",bitbucket:"bitbucket.org"})[vendor]+"/demo/project",bucket:p.buckets[0].id,vendor}))
 const sprint=D.insert("sprints",D.sprint(p,"Probe","2030-10-01","2030-10-07"))
 await h.batch(p.id,...repos,sprint)
 await first.close()
 const mapping=["CQ","START"].map(channel=>({project:p.id,team:"TQ",channel,users:{UQ:h.id,VQ:v.id,AQ:g.id}}))
 const config={...opts,SLACK_SIGNING_SECRET:secret(),SLACK_BOT_TOKEN:secret(),SLACK_MAPPING:JSON.stringify(mapping),GIT_ALLOWED:JSON.stringify({[p.id]:repos.map(r=>r.data.url)}),OPENAI_API_KEY:secret(),AI_PROJECTS:p.id,AI_MODEL:"test-driver",AI_CALLS_PER_USER:1,GITHUB_READ_TOKEN:secret(),GITLAB_READ_TOKEN:secret(),BITBUCKET_READ_TOKEN:secret()}
 const calls=[],orig=globalThis.fetch
 let fail=false
 globalThis.fetch=async (target,init={})=>{
   const url=new URL(target)
   if(url.hostname==="127.0.0.1")return orig(target,init)
   const headers=new Headers(init.headers),body=init.body?JSON.parse(init.body):null
   calls.push({url,headers,body})
   if(url.host==="slack.com")return Response.json({ok:true,permalink:"https://probe.slack.com/archives/CQ/p12345678"})
   if(url.host==="api.openai.com")return fail?new Response("Test",{status:429}):Response.json({usage:{total_tokens:125},output_text:'{"text":"Daten OK"}'})
   if(["api.github.com","gitlab.com","api.bitbucket.org"].includes(url.host))return Response.json([{marker:"Quelle"}])
   throw Error("Fremde Verbindung blockiert")
 }
 t.after(()=>{globalThis.fetch=orig})
 const app=await local(null,config),owner=app.client(),editor=app.client(),reader=app.client()
 try{
  owner.set(h.session());editor.set(g.session());reader.set(v.session())
  const current=async()=>(await owner.get(path)).project
  await owner.req(path+"/alerts",{save:true,activity:true,personal:true})
  await editor.req(path+"/alerts",{save:true,daily:true,activity:true},403)
  assert.deepEqual(await editor.req(path+"/alerts",{}),[])
  const incoming=async(data,status=200)=>{
    const at=Math.floor(Date.now()/1000),interactive=!!data.trigger_id&&!!data.type,raw=interactive?new URLSearchParams({payload:JSON.stringify(data)}).toString():JSON.stringify(data)
    const sig="v0="+createHmac("sha256",config.SLACK_SIGNING_SECRET).update("v0:"+at+":"+raw).digest("hex")
    const res=await fetch(app.origin+"/api/slack",{method:"POST",headers:{"X-Slack-Request-Timestamp":String(at),"X-Slack-Signature":sig,"Content-Type":interactive?"application/x-www-form-urlencoded":"application/json"},body:raw})
    assert.equal(res.status,status,raw.slice(0,65)+" · "+res.status)
    return res.json()
  }
  let seq=0
  const msg=(text,more={},status)=>incoming({team_id:"TQ",channel_id:"CQ",user_id:"UQ",text,trigger_id:String(++seq),...more},status)
  assert.equal((await incoming({type:"url_verification",challenge:"Test"})).challenge,"Test")
  await msg("my",{channel_id:"FREMD"},403)
  await msg("new Karte",{user_id:"VQ"},403)
  assert.equal(viewer,(await reader.get(path)).actor)
  assert.ok((await msg("new Testlauf")).text.includes("Erstellt"))
  const item=(await current()).items[0],ref=D.issueKey(p,item)
  const menu=calls.find(c=>c.body?.blocks)?.body.blocks[1].elements[0]
  assert.equal(menu.options[0].value,"assign "+ref)
  await msg("",{type:"block_actions",actions:[{type:"overflow",action_id:menu.action_id,selected_option:menu.options[0]}]})
  assert.deepEqual((await current()).items[0].owners,[actor])
  await msg("follow "+ref)
  await msg("edit "+ref+" Testprojekt")
  assert.ok((await msg("my")).text.includes("Testprojekt"))
  assert.ok((await msg("show "+ref)).text.includes("Testprojekt"))
  await msg("comment "+ref+" Aus dem Team",{user_id:"AQ"})
  assert.equal((await current()).comments[0].text,"Aus dem Team")
  assert.ok(calls.some(c=>c.body?.channel==="UQ"))
  await msg("move "+ref+" "+D.columns(p,p.boards[0].id).find(col=>col.lane==="doing").title)
  assert.equal(D.lane(await current(),(await current()).items[0]),"doing")
  await msg("done "+ref);assert.ok(D.done(await current(),(await current()).items[0]))
  const lastView=()=>calls.findLast(r=>r.url.pathname.endsWith("/views.open")).body.view
  const sendForm=(value,view=lastView(),status=200,user="UQ")=>msg("",{type:"view_submission",channel_id:"",user_id:user,view:{
      callback_id:view.callback_id,private_metadata:view.private_metadata,state:{values:{entry:{input:typeof value==="string"?{value}:{selected_option:value}}}}
    }},status)
  const openAction=async op=>{
    const action={type:"overflow",action_id:"card_action",selected_option:menu.options.find(e=>e.value.startsWith(op+" "))}
    await msg("",{type:"block_actions",actions:[action]})
    return lastView()
  }
  await msg("",{type:"message_action",callback_id:"create_card",message:{text:"Neue Idee\nEin Satz",ts:"1234567.8"}})
  const pre=lastView()
  assert.equal(pre.blocks[1].element.initial_value,"Neue Idee")
  await sendForm("Fremde Wahl",pre,403,"AQ")
  assert.equal((await sendForm("Neue Idee")).response_action,"clear")
  await sendForm("Wiederholung",pre,400)
  const idea=(await current()).items.find(c=>c.title==="Neue Idee")
  assert.equal(idea.links[0].url,"https://probe.slack.com/archives/CQ/p12345678")
  assert.equal(idea.desc,"Neue Idee\nEin Satz")
  await msg("",{type:"message_action",callback_id:"append_card",message:{text:"Eine Ergänzung",ts:"1234567.9"}})
  assert.equal((await sendForm("fremd")).response_action,"errors")
  assert.equal((await sendForm(ref)).response_action,"clear")
  assert.ok((await current()).comments.some(r=>r.item===item.id&&r.text==="Eine Ergänzung"))
  assert.ok((await msg("search Ergänzung")).text.includes(ref))
  const editView=await openAction("edit")
  assert.equal(editView.blocks[1].element.initial_value,"Testprojekt")
  await msg("edit "+ref+" Aktualisiert")
  assert.equal((await sendForm("Zu spät")).response_action,"errors")
  assert.equal((await current()).items[0].title,"Aktualisiert")
  await openAction("edit")
  assert.equal((await sendForm("Testprojekt")).response_action,"clear")
  await openAction("comment")
  assert.equal((await sendForm("Über das Menü")).response_action,"clear")
  assert.ok((await current()).comments.some(c=>c.item===item.id&&c.text==="Über das Menü"))
  const moved=(await openAction("move")).blocks[1].element.options[0]
  assert.equal((await sendForm(moved)).response_action,"clear")
  assert.equal((await current()).items[0].col,moved.value)
  await msg("remind "+ref+" 15 Hinweis")
  app.db.run("UPDATE slack_reminders SET at=0")
  await app.cleanup()
  const dm=calls.findLast(x=>x.body?.channel==="UQ"&&x.body.text.includes("Hinweis"))
  assert.ok(dm)
  const button=dm.body.blocks[1].elements[1]
  assert.equal(button.action_id,"reminder_60")
  await msg("",{type:"block_actions",channel_id:"USERDM",actions:[button]})
  const next=app.db.get("SELECT * FROM slack_reminders WHERE item=?",item.id)
  assert.ok(Math.abs(next.at-Date.now()-3600000)<6000&&next.user===h.id)
  await owner.req(path+"/alerts",{save:true,activity:true,channels:["GAST"],events:["comments"]},400)
  await owner.req(path+"/alerts",{save:true,activity:true,channels:["START"],events:["comments"]})
  const alert=(await owner.req(path+"/alerts",{})).find(a=>a.kind==="activity")
  assert.deepEqual(alert.channels,["START"]);assert.deepEqual(alert.events,["comments"])
  const before=calls.length
  await msg("new Privat")
  assert.equal(calls.length,before)
  await msg("comment "+ref+" Kanalprobe")
  assert.equal(calls.length,before+1)
  assert.equal(calls.at(-1).body.channel,"START")
  await owner.req(path+"/send",{via:"slack",channel:"GAST",title:"Bericht",text:"Heute"},403)
  await msg("sprint start Probe");assert.equal((await current()).sprints[0].status,"active")
  await msg("sprint finish Probe");assert.equal((await current()).sprints[0].status,"closed")
  const url=app.origin+"/#web="+p.id+"&karte="+item.id
  await msg("",{event:{type:"link_shared",channel:"CQ",links:[{url}]}})
  assert.ok(!calls.some(c=>c.body?.unfurls))
  const hidden=await current()
  await owner.batch(p.id,D.change("meta",hidden.meta,{visibility:"public"}))
  assert.deepEqual((await app.client().get(path)).services,{})
  await msg("",{event:{type:"link_shared",channel:"CQ",links:[{url}]}})
  await msg("",{event:{type:"app_home_opened",user:"UQ"}})
  assert.ok(calls.some(c=>c.body?.unfurls?.[url].text.includes("Testprojekt")))
  assert.ok(calls.some(c=>c.url.pathname.endsWith("/views.publish")))
  await owner.req(path+"/send",{via:"slack",title:"Bericht",text:"Heute"})
  assert.equal(calls.at(-1).body.text,"Bericht\nHeute")
  for(const [j,{id}] of repos.entries()){
    for(const type of ["issues","branches","commits","reviews"]){
      const arg={id,type,page:2}
      await editor.req(path+"/git",arg,403)
      assert.equal((await owner.req(path+"/git",arg))[0].marker,"Quelle")
      const c=calls.at(-1)
      assert.equal(c.url.searchParams.get("page"),"2")
      assert.ok(j===1?c.headers.get("private-token")===config.GITLAB_READ_TOKEN:c.headers.get("authorization")==="Bearer "+(j===0?config.GITHUB_READ_TOKEN:config.BITBUCKET_READ_TOKEN))
    }
  }
  const input={goal:"Insel"}
  await reader.req(path+"/assist",{input},403)
  fail=true;await owner.req(path+"/assist",{input},502)
  fail=false
  for(const user of [owner,editor]){
    const result=await user.req(path+"/assist",{input})
    assert.equal(JSON.parse(result.output_text).text,"Daten OK")
    const call=calls.at(-1)
    assert.equal(call.url.pathname,"/v1/responses");assert.equal(call.body.store,false)
    assert.deepEqual(JSON.parse(call.body.input),input)
  }
  await editor.req(path+"/assist",{input},429)
  const counts=await owner.req(path+"/usage",{})
  assert.equal(counts.org.calls,2);assert.equal(counts.calls,2)
  assert.equal(counts.members[0].tokens,125)
  assert.ok(!JSON.stringify(await owner.get(path)).includes(config.OPENAI_API_KEY))
 }finally{await app.close()}
})
