"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c}=require("./probe.cjs")
test(async()=>{
 const log=[]
 const p=await fresh(await browser(),undefined,{allow(u,r){
   if(!["www.dropbox.com","drive.google.com","docs.google.com"].includes(u.hostname))return false
   log.push({url:u.href,referrer:r.request().headers().referer})
   r.fulfill({contentType:"text/html",body:"<!doctype html><html lang='de'><title>Freigabe</title><main>Freigegebenes Dokument</main></html>"});return true
 }})
 const docs=[
  ["drive.google.com/file/d/Probe2026/view?usp=sharing&resourcekey=Antwort","drive.google.com/file/d/Probe2026/preview?resourcekey=Antwort"],
  ["drive.google.com/open?id=Beispiel03","drive.google.com/file/d/Beispiel03/preview"],
  ["docs.google.com/spreadsheets/d/Budgetblatt/edit#gid=1","docs.google.com/spreadsheets/d/Budgetblatt/preview"],
  ["docs.google.com/document/d/Schriftprobe/edit","docs.google.com/document/d/Schriftprobe/preview"],
  ["docs.google.com/presentation/d/Vortrag91/edit","docs.google.com/presentation/d/Vortrag91/embed"],
  ["www.dropbox.com/scl/fi/Datei1/Bild.png?rlkey=Form&dl=0","www.dropbox.com/scl/fi/Datei1/Bild.png?rlkey=Form&raw=1"],
  ["dropbox.com/s/Anhang/Text.txt?dl=1","www.dropbox.com/s/Anhang/Text.txt?raw=1"],
  ["docs.google.com/spreadsheets/d/e/Tabelle91/pubhtml","docs.google.com/spreadsheets/d/e/Tabelle91/pubhtml"]
 ]
 const links=[...docs.map(([a])=>a),"drive.google.com.example/document/d/Kurs2026/edit","www.dropbox.com/home","extern.example/"]
 await create(p,"Vorschau","DOK");await newCard(p,"Satzplan")
 await act(p,"editCard");await c(p,"details:has(#itemLinks) summary")
 await form(p,{itemLinks:links.map((u,i)=>"Probe "+(i+1)+" | https://"+u).join("\n")})
 await submit(p);await see(p,"#detailTabs");await layout(p,"verweise")
 const source=(await db(p)).items[0]
 assert.equal(source.links.length,links.length)
 assert.equal(await p.locator(sel("cloudPreview")).count(),docs.length)
 assert.equal(log.length,0)
 for(const [i,[url,expected]] of docs.entries()){
  if(i===2)await tab(p,"files")
  await act(p,"cloudPreview",source.id+"."+i);await yes(p,"no")
  await no(p,"#cloudFrame");assert.equal(log.length,i)
  await act(p,"cloudPreview",source.id+"."+i);await yes(p)
  await see(p,"#cloudFrame")
  const frame=p.frameLocator("#cloudFrame")
  assert.equal(await frame.locator("main").textContent(),"Freigegebenes Dokument")
  assert.equal(log.length,i+1);assert.equal(log[i].url,"https://"+expected);assert.ok(!log[i].referrer)
  const policy=await p.getAttribute("#cloudFrame","sandbox")
  assert.ok(policy!==null&&!policy.includes("allow-top-navigation")&&!policy.includes("allow-popups"))
  if(url.includes("dropbox"))assert.equal(policy,"")
  if(i===2)await layout(p,"vorschau")
  await c(p,"#closeCloud");await see(p,"#detailTabs")
  assert.equal(await p.getAttribute("#detailTabs [aria-pressed=true]","data-side"),i>=2?"files":"content")
 }
 assert.deepEqual((await snapshot(p)).items[0].links,source.links)
 console.log("8 Vorschauwege mit Freigabe und Abbruch, keine Drittanfrage vor der Zustimmung und keine Übergabe der Projektadresse.")
})
