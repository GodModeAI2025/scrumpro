"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,choices,download,create}=require("./probe.cjs")
const {fixture}=require("./anhaenge.cjs")
test(async()=>{
 const calls=[],sample="Arbeitsgruppe/Team"
 let status=200,replies=[]
 const p=await fresh(await browser(),opt("mobile")?320:1420,{allow(u,r){
   if(!["api.github.com","gitlab.com","api.bitbucket.org"].includes(u.hostname))return false
   calls.push({path:u.pathname,method:r.request().method(),query:u.search,host:u.hostname})
   r.fulfill({status,headers:{"access-control-allow-origin":"*"},json:u.hostname==="api.bitbucket.org"?{values:replies}:replies})
   return true
 }})
 await create(p,"Versionsplanung","VP");await newCard(p,"Ziel prüfen")
 await tab(p,"files");await p.setInputFiles("#newFiles",fixture("Idee.md","Ziel für die erste Schnittstelle."))
 await wait(p,"#modalBody","Idee.md");await go(p,"code")
 await act(p,"browseFiles");await form(p,{fileQuery:"Versionsangabe"});await wait(p,"#matchingDocs","Keine Treffer.")
 await form(p,{fileScope:"backlog",fileQuery:"Schnittstelle"});await wait(p,"#matchingDocs","Idee.md")
 await act(p,"viewFile");await wait(p,"#modalBody","Schnittstelle");await shut(p)
 await act(p,"apiTools");const n=await p.locator("#cmdList details").count()
 assert.ok(n>12)
 const example=(await p.locator("#cmdList summary").first().innerText()).split(" ")[0]
 await p.fill("#cmdFilter",example);await c(p,"#cmdList summary");await see(p,"#cmdList pre")
 await layout(p,"werkzeuge",true);await act(p,"webmcp");await wait(p,"#modalHeading","WebMCP");await shut(p)
 for(const [vendor,base,host,branch,review]of [
   ["github","https://github.com","api.github.com","tree/","pulls"],
   ["gitlab","https://gitlab.com","gitlab.com","-/tree/","merge_requests"],
   ["bitbucket","https://bitbucket.org","api.bitbucket.org","branch/","pullrequests"]]){
   await go(p,"code");await act(p,"repoEdit","")
   await form(p,{repoProvider:vendor,repoOwner:"Falsch/Gruppe",repoName:"Team.git"})
   await submit(p);await wait(p,"#formIssue","Schrägstriche")
   await form(p,{repoOwner:"Arbeitsgruppe"});await submit(p);await idle(p)
   const repo=(await db(p)).repos.at(-1),src=base+"/"+sample
   assert.equal(repo.url,src)
   assert.equal(repo.vendor,vendor)
   if(vendor==="github"){
     await act(p,"repoFetch",repo.id);status=403;await submit(p);await wait(p,"#formIssue","HTTP 403");await shut(p);status=200
   }
   const issue={title:"Offene Frage "+vendor,number:8,iid:8,id:8,html_url:src+"/issues/8",state:"open",body:"Organisieren"}
   const start=(await db(p)).rev
   await act(p,"repoImport",repo.id);await p.setInputFiles("#repoFile",fixture("Daten.json",JSON.stringify([issue,issue,{...issue,pull_request:{}},{...issue,number:21,html_url:"https://woanders.example/20"}])))
   await submit(p);await see(p,"[name=scmRow]")
   assert.equal(await p.locator("[name=scmRow]").count(),1)
   await submit(p);await wait(p,"#formIssue","mindestens")
   await p.check("[name=scmRow]");await c(p,"#leaveEdit");await idle(p);assert.equal((await db(p)).rev,start)
   const sync=async(type,data,empty=false)=>{
      await go(p,"code");replies=data
      await act(p,"repoFetch",repo.id);await form(p,{repoType:type,repoPage:2})
      await submit(p);await wait(p,"#modalHeading",empty?"Keine Änderungen":"Änderungen prüfen")
      const call=calls.at(-1)
      assert.equal(call.host,host)
      assert.equal(call.method,"GET")
      assert.ok(call.query.includes("page=2"))
      assert.ok(call.path.endsWith("/"+(type==="reviews"?review:type)))
      if(!empty){
        await p.check("[name=scmRow]")
        if(type==="issues")await layout(p,"abgleich-"+vendor,true)
        await submit(p);await idle(p)
      }else await shut(p)
      return db(p)
   }
   const first=await sync("issues",[issue]);const x=first.items.at(-1)
   assert.equal(x.title,issue.title);assert.equal(x.links[0].url,issue.html_url)
   const duplicate=await sync("issues",[issue],true);assert.equal(duplicate.rev,first.rev)
   let later=await sync("branches",[{name:"feature/VP-1"}])
   assert.ok(later.items[0].links.at(-1).url.startsWith(src+"/"+branch))
   later=await sync("commits",[{sha:"aabbcc",commit:{message:"start VP-1"},html_url:src+"/commit/aabbcc"}])
   assert.equal(later.items[0].col,later.cols[1].id)
   later=await sync("reviews",[{title:"fix VP-1",number:3,web_url:src+"/pull/3"}])
   assert.equal(later.items[0].col,later.cols[3].id)
   later=await sync("issues",[{...issue,state:"closed"}])
   assert.equal(later.items.at(-1).col,later.cols[3].id)
   await go(p,"code");await act(p,"repoEdit",repo.id);await act(p,"repoRemove");await yes(p,"no")
   await act(p,"repoRemove");await yes(p);await idle(p)
   assert.equal((await db(p)).repos.length,0)
 }
 await p.reload();await wait(p,"#activeProject","Versionsplanung")
 const final=await snapshot(p);assert.equal(final.items.length,4);assert.equal(final.items[0].links.length,9)
 save("resultat.json",{stand:final.rev,anbieterproben:calls,transport:"lokale API-Antworten",werkzeuge:n})
})
