"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,download,choices}=require("./probe.cjs")
const {unzipSync}=require("fflate")
const keys=async p=>{
 await shut(p)
 if(await p.isVisible("#helpKeys"))await p.click("#helpKeys")
 else{await c(p,"#mobileMenu");await c(p,"#navKeys")}
}
test(async()=>{
 const b=await browser(),p=await fresh(b,undefined,{allow(u,r){if(u.hostname==="scrumpro.invalid"&&u.pathname==="/api/status"){r.fulfill({status:404,body:"static"});return true}}})
 for(const [how,target] of [["#moreLegal","#noticeSave"],["#morePrivacy","#modalBody p"]]){
  await c(p,"#info");await c(p,how);await see(p,target);await c(p,"#modalClose");await idle(p)
 }
 if(await p.isVisible("#mobileMenu")){
   await c(p,"#mobileMenu");await c(p,"#editMe");await see(p,"#myName");await shut(p)
 }
 await keys(p);await act(p,"search");await form(p,{masterQuery:"unauffindbar-27",searchArchive:true})
 await wait(p,"#searchCount","0 Treffer")
 await keys(p);await act(p,"projects");await c(p,"#importFrom");await see(p,"#openBundle")
 await c(p,"#modalBody summary")
 if(await p.isVisible(sel("persist"))){
   await act(p,"persist");await see(p,"#global .modal-toast");assert.match(await p.innerText("#global .modal-toast"),/Speicher aktiv|Keine dauerhafte/)
 }
 await shut(p);await keys(p);await act(p,"projects");await c(p,"#webArea")
 await wait(p,"#modalHeading","Eigener Webdienst");await act(p,"teamPanel");await see(p,"#hostProject");await shut(p)
 await c(p,"#info");await act(p,"newProject");await form(p,{createTitle:"Buchzeichen",createCode:"BUCH"})
 await submit(p);await wait(p,"#activeProject","Buchzeichen")
 await go(p,"home");await act(p,"switchBoard");await wait(p,"#pageTitle","Teamboard")
 await keys(p);await act(p,"newCard");await form(p,{itemName:"Erste Seite"})
 await submit(p);await see(p,"#detailTabs");await act(p,"cardMenu");await act(p,"comments")
 await form(p,{addComment:"Gespräch"});await p.click("#postComment button");await act(p,"commentEdit")
 await act(p,"deleteComment");await yes(p,"no");assert.equal((await db(p)).comments.length,1)
 await act(p,"deleteComment");await yes(p);await no(p,sel("commentEdit"));assert.equal((await db(p)).comments.length,0)
 await act(p,"cardMenu");await act(p,"tabTime");await act(p,"logTime");await form(p,{worked:"0.5",workNote:"Entwurf"})
 await submit(p);await act(p,"editTime");await act(p,"deleteTime");await yes(p,"no")
 assert.equal((await db(p)).times[0].minutes,30)
 await act(p,"deleteTime");await yes(p);await no(p,sel("editTime"))
 assert.equal((await db(p)).times.length,0)
 await act(p,"cardMenu");await act(p,"attachments");await see(p,"#newFiles");await shut(p)
 if(await p.isVisible("#dismissInfo")){await c(p,"#dismissInfo");await no(p,"#dismissBanner")}
 await go(p,"team");await act(p,"mineOf")
 await wait(p,"#pageTitle","Teamboard")
 const mine=(await db(p)).members[0].id
 assert.equal(await p.inputValue("#filterByPerson"),mine)
 await act(p,"clearFilter")
 await card(p,"Erste Seite");await act(p,"cardMenu");await act(p,"archive");await yes(p);await idle(p)
 await keys(p);await act(p,"search");await form(p,{masterQuery:"Erste Seite"})
 await wait(p,"#searchCount","0 Treffer");await p.check("#searchArchive")
 await wait(p,"#searchCount","1 Treffer");await p.focus("#masterQuery");await p.keyboard.press("Enter")
 await wait(p,"#modalHeading","Erste Seite");await act(p,"cardMenu");await act(p,"archive")
 if(await p.isVisible("#decisionBody button"))await yes(p)
 await p.waitForFunction(()=>document.querySelector("#dismissInfo")?.offsetWidth)
 await shut(p);await c(p,"#dismissInfo");await no(p,"#dismissBanner")
 assert.equal((await snapshot(p)).items[0].archived,false)
 const r=await fresh(b,undefined,{},"",ctx=>ctx.addInitScript(()=>Object.defineProperty(window,"indexedDB",{value:undefined})))
 await see(r,"#downloadRecovery");await layout(r,"ohne-speicher")
 await newCard(r,"Zettel für Sicherung");await shut(r)
 const bundle=(await download(r,"#downloadRecovery")).bytes,recovered=unzipSync(bundle)
 const doc=JSON.parse(Buffer.from(recovered["project.json"]).toString())
 assert.equal(doc.project.items.at(-1).title,"Zettel für Sicherung")
 await p.click("#backup");await p.setInputFiles("#openBundle",{name:"Sicherung.zip",mimeType:"application/zip",buffer:bundle})
 await form(p,{copyTitle:"Zurückgeholt"});await submit(p);await idle(p);await wait(p,"#activeProject","Zurückgeholt")
 assert.ok((await db(p)).items.some(c=>c.title==="Zettel für Sicherung"))
 console.log("Menüs, Archiv, Löschentscheidungen, gesperrter Speicher, Sicherung und erneuter Import geprüft.")
})
