"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,download,choices}=require("./probe.cjs")
const {launch,social,menu,signup,invite,key,upload,expectWeb}=require("./webdienst.cjs")
const {createHash}=require("node:crypto")
const {mkdtempSync,rmSync}=require("node:fs")
const {tmpdir}=require("node:os")
const {join}=require("node:path")
test(async()=>{
 const {collector}=await import("../gateway/test/collector.mjs")
 const {local}=await import("../gateway/test/lab.mjs")
 const temp=mkdtempSync(join(tmpdir(),"scrumpro-stand-"))
 const client_id="atelier",redirect_uri="https://atelier.example/return"
 const opts={SCRUMPRO_DB:join(temp,"projekt.db")}
 let app,mailDone,existing
 try{
  existing=await local(null,opts)
  const founder=await existing.client().signup("Basis"),{id:org}=await founder.req("organizations",{op:"new",title:"Studio"})
  const prior=await founder.project("Buch","BU")
  const group=(await founder.get("organizations")),space=group.orgs.find(x=>x.id===org).spaces[0].id
  const mv={op:"moveProject",project:prior.project.id,org:group.privateId,to:space}
  await founder.req("organizations",{...mv,approve:(await founder.req("organizations",mv)).check})
  await existing.close()
  const {received,options}=await collector({after(fn){mailDone=fn}})
  app=await local(null,{...opts,...options,EDUCATION_DOMAINS:"studio.example",ORG_DOMAINS:JSON.stringify({"studio.example":org}),MCP_CLIENTS:JSON.stringify({[client_id]:{name:"Planung",redirects:[redirect_uri]}})})
  const config={url:app.origin+"/"},b=await browser(),p=await fresh(b,undefined,config)
  const loginMail="tea@studio.example",newKey=key()
  await create(p,"Sommerfest","FEST");await social(p)
  await signup(p,"Tea",key());await see(p,sel("verifyEmail"))
  const proof=async(kind)=>{
   const captured=received.at(-1).text.match(/#konto=[a-z]+&nachweis=[a-z0-9_-]+/i)?.[0]
   assert.ok(captured?.startsWith("#konto="+kind))
   await p.goto(config.url+captured);await wait(p,"#modalHeading",kind==="verify"?"bestätigen":"Passwort")
  }
  await act(p,"verifyEmail");await wait(p,".modal-toast","angefordert")
  assert.equal(received.length,2)
  await proof("verify");await submit(p);await wait(p,"#modalBody","Bestätigt")
  await upload(p);const master=await snapshot(p)
  await menu(p);await act(p,"orgs");await act(p,"joinMatched");await yes(p)
  await see(p,sel("leaveCloudOrg"));await no(p,sel("budgetWeb"))
  const leader=await fresh(b,undefined,config)
  await social(leader);await form(leader,{loginMail:founder.data.email,loginSecret:founder.data.password});await submit(leader)
  await act(leader,"orgs");await form(leader,{orgWebId:org});await act(leader,"accessProject",prior.project.id)
  await form(leader,{accessMode:"viewer"});await submit(leader);await yes(leader)
  await no(leader,"#accessMode")
  await act(p,"leaveCloudOrg");await yes(p);await wait(p,"#modalBody","Privater Bereich")
  await act(p,"budgetWeb");await c(p,"#editForm summary");await act(p,"eduStart");await yes(p);await see(p,"#orgWebId")
  await act(p,"budgetWeb");await c(p,"#editForm summary");await wait(p,"#modalBody","Gültig bis")
  await act(p,"eduEnd");await yes(p);await see(p,"#orgWebId")
  await act(p,"cloud");await act(p,"webOpen",prior.project.id);await expectWeb(p,"Buch")
  await no(p,"#actionMain");await menu(p);await act(p,"logout");await idle(p)
  await social(p);await act(p,"forgotPassword");await form(p,{lostMail:loginMail});await submit(p);await idle(p)
  await proof("reset");await form(p,{resetPass:newKey});await submit(p)
  await form(p,{loginMail,loginSecret:newKey});await submit(p);await see(p,sel("logout"))
  const resource=app.origin+"/mcp"
  for(const allow of [false,true]){
    const ver=key()+key(),state=key(),code_challenge=createHash("sha256").update(ver).digest("base64url")
    const params={response_type:"code",code_challenge,code_challenge_method:"S256",state,client_id,redirect_uri,resource,scope:"write"}
    const url=app.origin+"/oauth/authorize?"+new URLSearchParams(params)
    const w=await p.context().newPage()
    let receipt
    await w.route("https://atelier.example/**",async r=>{receipt=new URL(r.request().url());await r.fulfill({contentType:"text/html",body:"<title>Bestätigung</title>OK"})})
    await w.goto(url);await see(w,"#clientNo");await see(w,"#clientYes:disabled")
    const ids=await w.locator("input[name=mcpProject]").evaluateAll(ns=>ns.map(n=>n.value))
    assert.deepEqual(ids,[master.id])
    if(allow){await w.check("input[name=mcpProject]");await see(w,"#clientYes:enabled");await layout(w,"freigabe")}
    await w.click(allow?"#clientYes":"#clientNo")
    await w.waitForURL(/atelier\.example/);assert.equal(receipt.searchParams.get("state"),state)
    if(!allow)assert.equal(receipt.searchParams.get("error"),"access_denied")
    else{
      const data=new URLSearchParams({client_id,redirect_uri,grant_type:"authorization_code",code:receipt.searchParams.get("code"),resource,code_verifier:ver})
      const grant=await app.client().req("/oauth/token",data)
      const agent=app.client(grant.access_token)
      const result=await agent.rpc("tools/call",{name:"project_list",arguments:{}})
      assert.deepEqual(JSON.parse(result.content[0].text).map(x=>x.id),[master.id])
      await act(p,"apiTokens");await act(p,"revokeToken");await yes(p);await no(p,sel("revokeToken"))
      await agent.rpc("tools/list",{},401)
    }
    await w.close()
  }
  console.log("Kontobestätigung, Bereichsbeitritt, direkter Projektzugang nach Austritt, Monatskontingent, Passwortwechsel und MCP-Zustimmung")
 }finally{if(existing)await existing.close();if(app)await app.close();mailDone?.();rmSync(temp,{recursive:true,force:true})}
})
