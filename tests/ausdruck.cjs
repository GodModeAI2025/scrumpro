"use strict"
const {assert,test,browser,fresh,go,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,revision}=require("./probe.cjs")
const {fixture}=require("./anhaenge.cjs")
const labels=["Änderung gesichert","Rückgängig","Karten als CSV","Druck / PDF","Browser testen","Als Projektdatei","Hinweis ausblenden"]
const normal=t=>t.replace(/[\s\u200B\u00ad]+/g,"").normalize("NFC")

async function readPDF(bytes){
 const {getDocument}=await import("pdfjs-dist/legacy/build/pdf.mjs")
 const job=getDocument({data:new Uint8Array(bytes),useSystemFonts:true,isEvalSupported:false})
 try{
  const doc=await job.promise,plain=[]
  for(let i=1;i<=doc.numPages;i++){
    const page=await doc.getPage(i)
    const data=await page.getTextContent()
    plain.push(data.items.map(t=>t.str||"").join(" "))
  }
  return plain
 }finally{await job.destroy()}
}
test(async()=>{
 const p=await fresh(await browser(),opt("mobile")?320:1340)
 const records=[]
 const project=await db(p),cur=project.sprints[2],release=project.releases[0]
 await p.evaluate(()=>{window.calls=0;window.print=()=>window.calls++})
 async function paper(key,required,missing=[]){
   const links=await p.locator(".reportPage .rowItem button.bigLink").evaluateAll(nodes=>nodes.map(el=>[el.querySelector(".faint").textContent,el.querySelector(".title").textContent]))
   const pre=await p.evaluate(()=>window.calls)
   await act(p,"openPrint")
   assert.equal(await p.evaluate(()=>window.calls),pre+1)
   await p.emulateMedia({media:"print"})
   const surface=await p.evaluate(()=>({
     text:document.body.innerText,buttons:[...document.querySelectorAll("button")].filter(n=>n.getClientRects().length).length,
     rows:[...document.querySelectorAll(".itemReport tbody tr")].map(tr=>tr.cells[0].innerText),
     shade:getComputedStyle(document.documentElement).colorScheme
   }))
   assert.equal(surface.buttons,0)
   assert.equal(surface.shade,"light")
   assert.deepEqual(surface.rows,links.map(([ref,name])=>ref+" · "+name))
   const validate=text=>{
     const flat=normal(text)
     for(const word of required.concat(links.flat()))assert.ok(flat.includes(normal(word)),key+" fehlt "+word)
     for(const word of labels.concat(missing))assert.ok(!flat.includes(normal(word)),key+" unerwartet "+word)
   }
   validate(surface.text)
   let pages=[]
   if(!opt("webkit")){
     const content=await p.pdf({format:"A4",preferCSSPageSize:true,printBackground:!opt("mobile")})
     save(key+".pdf",content)
     pages=await readPDF(content)
     save(key+"-seiten.json",pages)
     validate(pages.join(" "))
     for(const page of pages)assert.ok(normal(page).length>4,"Leere Seite")
     if(key==="lang"){
       assert.ok(pages.length>=3)
       for(const page of pages.filter(s=>s.includes("Druckzeile")))assert.ok(normal(page).includes("KarteStatusZuständigFälligHinweise"))
     }
   }
   records.push({key,seiten:pages.length,zuordnung:surface.rows})
   await p.emulateMedia({media:"screen"})
   await see(p,"#statSprint")
   assert.equal(await p.isVisible(".printReport"),false)
 }
 await go(p,"report")
 await form(p,{statSprint:cur.id,statRelease:release.id})
 await paper("auswahl",[project.meta.title,cur.title,release.title,"Burndown","Team","Stand"],["Alle Releases"])
 await form(p,{statSprint:"*",statRelease:""})
 await paper("gesamt",[project.meta.title,"Gesamtes Board","Alle Releases","Velocity","Braucht Aufmerksamkeit"])
 await create(p,"Prüfprojekt Frühling & Sommer","NORD")
 await go(p,"sprint")
 await act(p,"changeSprint","")
 await form(p,{sprTitle:"Werkstatttag",sprFrom:"2030-10-01",sprTo:"2030-10-01",sprCapacity:8})
 await wait(p,"#planInfo","1 Arbeitstag ·")
 await submit(p);await idle(p)
 const one=(await db(p)).sprints.at(-1)
 await newCard(p,"Zugewiesene Arbeit am Bahnhof",{itemSprint:one.id,itemDue:"2018-01-03","[name=itemOwners]":true})
 await shut(p)
 await go(p,"report")
 await form(p,{statSprint:one.id})
 await paper("ein-tag",["Werkstatttag","1 Arbeitstag.","Überfällig","Zugewiesene Arbeit am Bahnhof"],["1 Arbeitstage","Beispiel"])
 const titles=Array.from({length:60},(_,i)=>"Druckzeile "+String(i+1).padStart(3,"0")+" mit vielen Zeichen Äßé und Freigabe")
 const old=(await db(p)).rev
 await p.click("#backup")
 await p.setInputFiles("#importTab",fixture("Zeilen.tsv","Titel\tPunkte\n"+titles.map(t=>t+"\t3").join("\n"),"text/csv"))
 await submit(p);await idle(p);await revision(p,old)
 await go(p,"report")
 await form(p,{statSprint:"*"})
 await paper("lang",["Prüfprojekt Frühling & Sommer",...titles],["Lesegarten"])
 await form(p,{statSprint:one.id})
 await paper("erneut",["Werkstatttag","Zugewiesene Arbeit am Bahnhof"],titles)
 save("druck.json",records)
})
