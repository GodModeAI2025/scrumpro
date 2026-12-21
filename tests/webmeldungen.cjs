"use strict"
const {assert,test,browser,fresh,go,layout,save,act,form,submit,wait,see,newCard,idle,no,yes,c}=require("./probe.cjs")
const {social,menu,expectWeb,key}=require("./webdienst.cjs")
const {mkdtempSync,rmSync}=require("node:fs")
const {join}=require("node:path")
const {tmpdir}=require("node:os")
test(async()=>{
 const {local}=await import("../gateway/test/lab.mjs")
 const {collector}=await import("../gateway/test/collector.mjs")
 const tmp=mkdtempSync(join(tmpdir(),"scrumpro-kanal-")),opts={SCRUMPRO_DB:join(tmp,"board.sqlite")}
 const orig=globalThis.fetch,messages=[],loginMail="lea@studio.example",loginSecret=key()
 let app,mailDone
 try{
  app=await local(null,opts)
  const h=app.client(),owner=await h.req("signup",{name:"Lea",email:loginMail,password:loginSecret})
  h.data=owner
  const {project}=await h.project("Nachrichten","FEED")
  await app.close()
  const {received,options}=await collector({after(fn){mailDone=fn}})
  const channels=["Planung","Austausch"].map((name,i)=>({name,channel:"C"+i,team:"T",users:{U:owner.id},project:project.id}))
  globalThis.fetch=async (target,init={})=>{
    const url=new URL(target)
    if(url.hostname==="127.0.0.1")return orig(target,init)
    if(url.origin==="https://slack.com"&&url.pathname==="/api/chat.postMessage"){
      messages.push(JSON.parse(init.body))
      return Response.json({ok:true})
    }
    throw Error("Fremde Verbindung blockiert")
  }
  app=await local(null,{...opts,...options,SLACK_SIGNING_SECRET:key(),SLACK_BOT_TOKEN:key(),SLACK_MAPPING:JSON.stringify(channels)})
  const p=await fresh(await browser(),undefined,{url:app.origin+"/"})
  await social(p);await form(p,{loginMail,loginSecret});await submit(p)
  await act(p,"webOpen",project.id);await expectWeb(p,"Nachrichten")
  const open=async()=>{await menu(p);await act(p,"serviceNotes");await see(p,"#notifyRoom")}
  const count=()=>app.db.get("SELECT count(*) AS n FROM notices").n
  await open();await no(p,"#slackOptions")
  await form(p,{notifyDaily:true,notifyPersonal:true,notifyRoom:true})
  const channel=id=>'input[name="slackChannels"][value="'+id+'"]'
  await see(p,"#slackOptions");await p.uncheck(channel("C0"))
  await submit(p);await wait(p,"#formIssue","Mindestens")
  await p.check(channel("C1"));await p.uncheck('[name="slackEvents"][value="files"]')
  await layout(p,"kanalwahl",true)
  await submit(p);await wait(p,"#decisionBody","Austausch")
  await yes(p,"no");assert.equal(count(),0)
  await submit(p);await yes(p);await idle(p);assert.equal(count(),3)
  await open();assert.ok(await p.isChecked(channel("C1")))
  assert.ok(!await p.isChecked(channel("C0"))&&!await p.isChecked('[name="slackEvents"][value="files"]'))
  await newCard(p,"Ziel prüfen")
  assert.equal(messages.length,1);assert.equal(messages[0].channel,"C1")
  await open();await form(p,{notifyRoom:false});await submit(p);await idle(p)
  assert.equal(count(),2)
  await newCard(p,"Bleibt im Projekt")
  assert.equal(messages.length,1)
  await go(p,"updates");await act(p,"dailyUpdate");await c(p,"#postUpdate")
  await form(p,{deliveryBody:"Offene Punkte",deliveryVia:"slack",deliveryChannel:"C1"})
  await no(p,"#receivers");await layout(p,"kanalbericht",true);await submit(p)
  await wait(p,"#decisionBody","Austausch");await yes(p,"no");assert.equal(messages.length,1)
  await form(p,{deliveryChannel:"C0"});await submit(p);await wait(p,"#decisionBody","Planung");await yes(p);await idle(p)
  assert.equal(messages.length,2);assert.equal(messages[1].channel,"C0");assert.ok(messages[1].text.endsWith("Offene Punkte"))
  await act(p,"dailyUpdate");await c(p,"#postUpdate");await form(p,{deliveryVia:"smtp",receivers:"team@studio.example",deliveryBody:"Nur der Testtext"})
  await no(p,"#deliveryChannel");await submit(p);await wait(p,"#decisionBody","team@studio.example");await yes(p);await idle(p)
  assert.ok(received.at(-1).text.includes("Nur der Testtext"));assert.equal(messages.length,2)
  save("resultat.json",{pruefung:"Zwei freigegebene Kanäle, Auswahl, Rückfrage, Widerruf, gezielter Einzelversand",nachrichten:messages.map(m=>m.channel),smtp:"nur lokaler Empfänger"})
 }finally{
  globalThis.fetch=orig;await app?.close();await mailDone?.();rmSync(tmp,{recursive:true,force:true})
 }
})
