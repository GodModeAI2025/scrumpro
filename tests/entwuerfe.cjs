"use strict"
const {assert,test,browser,fresh,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,card,sameTab,origin,start,layout}=require("./probe.cjs")
test(async()=>{
 const b=await browser(),p=await fresh(b)
 await create(p,"Redaktion","RED");await newCard(p,"Hauptkarte");await shut(p)
 const q=await sameTab(p),s=await sameTab(p)
 for(const w of [p,q]){await card(w,"Hauptkarte");await act(w,"editCard")}
 await card(s,"Hauptkarte");await tab(s,"tasks");await act(s,"subitem")
 await form(p,{itemDesc:"Entwurf Seite A",itemEstimate:5})
 await form(q,{itemDesc:"Entwurf Seite B",itemEstimate:7})
 await form(s,{itemName:"Unfertige Teilaufgabe"})
 const ctx=p.context()
 for(const w of [p,q,s]){
   if(opt("crash")&&!opt("webkit")){
     const session=await ctx.newCDPSession(w),crash=w.waitForEvent("crash")
     session.send("Page.crash").catch(()=>{});await crash
   }
   await w.close({runBeforeUnload:false}).catch(()=>{})
 }
 const w=await ctx.newPage();await w.goto(origin);await start(w)
 await card(w,"Hauptkarte");await act(w,"editCard");await see(w,"#resumeDraft")
 await layout(w,"entwurf")
 const choose=async t=>form(w,{whichDraft:await w.locator("#whichDraft option").filter({hasText:t}).getAttribute("value")})
 await choose("Seite A");await wait(w,"#olderCaption","Seite A");await choose("Seite B");await wait(w,"#olderCaption","Seite B")
 await w.click("#resumeDraft")
 console.log("Entwurf nach Wiederöffnung",await w.inputValue("#itemName"),await w.inputValue("#itemDesc"))
 assert.equal(await w.inputValue("#itemName"),"Hauptkarte")
 assert.equal(await w.inputValue("#itemDesc"),"Entwurf Seite B")
 await submit(w);await see(w,"#detailTabs")
 await act(w,"editCard");await w.click("#resumeDraft")
 assert.equal(await w.inputValue("#itemDesc"),"Entwurf Seite A");assert.equal(await w.inputValue("#itemEstimate"),"5")
 await shut(w)
 await card(w,"Hauptkarte");await tab(w,"tasks");await act(w,"subitem");await w.click("#resumeDraft")
 assert.equal(await w.inputValue("#itemName"),"Unfertige Teilaufgabe")
 await submit(w);await see(w,"#detailTabs")
 const z=await db(w)
 assert.equal(z.items[0].desc,"Entwurf Seite B");assert.equal(z.items[1].parent,z.items[0].id)
 await card(w,"Hauptkarte");await act(w,"editCard");await w.click("#discardDraft")
 await shut(w);await card(w,"Hauptkarte");await act(w,"editCard")
 assert.equal(await w.locator("#resumeDraft").count(),0)
 save("retour.json",{values:z.items.map(x=>[x.title,x.desc,x.estimate]),absturz:opt("crash")&&!opt("webkit")})
})
