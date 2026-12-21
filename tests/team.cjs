"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,choices,download,create,qr}=require("./probe.cjs")
const {fixture}=require("./anhaenge.cjs")
const text="Karte aus dem Team",project="Gemeinsame Ausgabe"
const until=(p,s)=>p.waitForSelector(s,{state:"visible",timeout:42000})
const table=async(p,a)=>{
 const backup=await snapshot(p)
 for(const key of ["items","files","comments","members","meta","history"])assert.deepEqual(backup[key],a[key],key)
 return backup.rev
}
test(async()=>{
 const b=await browser(),other=opt("mixed")?await browser(opt("webkit")?"chromium":"webkit"):b
 const h=await fresh(b),roomW=opt("mobile")?360:1250
 await create(h,project,"TEAM")
 await go(h,"team");await act(h,"memberEdit","");await form(h,{newName:"Teilnahme",newRole:"editor"})
 await submit(h);await idle(h)
 const m=(await db(h)).members.at(-1);assert.equal(m.name,"Teilnahme")
 await act(h,"memberEdit",m.id);await act(h,"memberToggle");await yes(h);await idle(h)
 assert.equal((await db(h)).members.at(-1).archived,true)
 await c(h,"#workspace summary");await act(h,"memberEdit",m.id);await act(h,"memberToggle");if(await h.isVisible("#decisionBody button"))await yes(h);await idle(h)
 assert.equal((await db(h)).members.at(-1).archived,false)
 await newCard(h,"Freigabeprobe");await shut(h);await h.click("#share")
 if(opt("relay")){await c(h,".connection summary");await h.check("#useRelay")}
 await h.click("#hostProject");await until(h,"#inviteUrl")
 const link=await h.inputValue("#inviteUrl"),code=await h.inputValue("#inviteCode")
 assert.ok(link.includes("#raum="))
 await qr(h);await act(h,"teamPanel");await act(h,"roomLink")
 assert.ok(await h.inputValue("#inviteUrl")===link)
 await shut(h)
 async function join(name,target,role,expectedRev,existing){
   const g=existing||await fresh(other,roomW,{},target?"":new URL(link).hash)
   if(target){
     await g.click("#share");await c(g,"#joinSection summary");await g.fill("#teamCode",code)
   }else assert.equal(await g.inputValue("#teamCode"),code)
   assert.ok(!g.url().includes(code))
   await g.fill("#attendee",name);await g.click("#joinProject")
   await until(h,"#requests "+sel("admit"))
   assert.ok(!(await g.locator("body").innerText()).includes(project))
   await act(h,"admit");await see(h,"#attachMember")
   if(role==="deny"){
      await act(h,"deny");await idle(g)
      await no(g,"#connectionBar");assert.equal((await db(h)).rev,expectedRev)
      assert.ok(!(await g.locator("body").innerText()).includes(project))
      return g
   }
   await form(h,{attachMember:role});await act(h,"grant")
   await wait(g,"#activeProject",project,31000);await wait(g,"#netIndicator","Verbunden")
   await idle(g);await idle(h)
   return g
 }
 const prior=await db(h)
 const viewer=await join("Leseteam",false,"deny",prior.rev)
 await join("Leseteam",true,"viewer",0,viewer)
 const v=(await db(h)).members.at(-1);assert.equal(v.role,"viewer")
 await go(viewer,"team");await no(viewer,sel("memberEdit"));await layout(viewer,"leseteam",true)
 await card(viewer,"Freigabeprobe");await no(viewer,sel("editCard"));await tab(viewer,"discuss");await no(viewer,"#postComment");await shut(viewer)
 const g=await join("Gast",false,m.id)
 await layout(g,"aufnahme",true)
 await go(g,"team");await no(g,sel("memberEdit"))
 await newCard(g,text);await tab(g,"discuss")
 await form(g,{addComment:"Offene Rückfrage"})
 await wait(h,"#workspace","Teilnahme");await newCard(h,"Parallele Planung")
 await shut(h)
 await revision(g,prior.rev+2)
 assert.equal(await g.inputValue("#addComment"),"Offene Rückfrage")
 await c(g,"#postComment button");await wait(g,"#modalBody","Offene Rückfrage")
 await sync()
 async function sync(){
    const doc=await db(h)
    for(const a of [g,viewer])await revision(a,doc.rev-1)
    return doc
 }
 await tab(g,"files")
 const data=Buffer.alloc(opt("relay")?220400:483411)
 for(let i=0;i<data.length;i++)data[i]=i%233
 await g.setInputFiles("#newFiles",fixture("Ideen.dat",data));await wait(g,"#global","Ideen.dat",60000)
 await sync()
 await card(h,text);await tab(h,"files")
 assert.deepEqual((await download(h,sel("saveFile"))).bytes,data)
 await card(viewer,text);await tab(viewer,"files");await no(viewer,"#newFiles")
 assert.deepEqual((await download(viewer,sel("saveFile"),null,60000)).bytes,data)
 await tab(viewer,"discuss");await wait(viewer,"#modalBody","Offene Rückfrage")
 await h.setInputFiles("#newFiles",fixture("Anweisung.txt","Lesen und abstimmen."))
 await wait(h,"#modalBody","Anweisung.txt");await wait(g,"#modalBody","Anweisung.txt",28000)
 assert.equal((await download(g,g.locator('[data-act=saveFile]').last())).text(),"Lesen und abstimmen.")
 const same=await sync();assert.ok(same.items.some(x=>x.title===text)&&same.comments.some(x=>x.text==="Offene Rückfrage"))
 await table(h,same);await table(g,same);await table(viewer,same)
 await go(h,"team");await act(h,"memberEdit",m.id);await form(h,{newRole:"viewer"});await submit(h);await idle(h)
 await revision(g,same.rev);await card(g,text);await no(g,sel("editCard"))
 await tab(g,"files");await no(g,"#newFiles");await shut(g)
 await act(h,"memberEdit",m.id);await form(h,{newRole:"editor"});await submit(h);await idle(h)
 await revision(g,same.rev+1);await card(g,text);await see(g,sel("editCard"));await shut(g)
 await act(h,"kick",v.id);await yes(h,"no");await wait(viewer,"#activeProject",project)
 await act(h,"kick",v.id);await yes(h);await no(viewer,"#connectionBar")
 assert.notEqual((await db(viewer)).id,same.id)
 await g.click("#manageConnection");await act(g,"leaveRoom");await yes(g,"no");await act(g,"leaveRoom");await yes(g)
 await no(g,"#connectionBar");await no(h,sel("kick",m.id));assert.notEqual((await db(g)).id,same.id)
 await h.click("#manageConnection");await act(h,"leaveRoom");await yes(h);await no(h,"#connectionBar")
 const after=await db(h)
 await h.reload();await wait(h,"#activeProject",project)
 await table(h,after);assert.deepEqual(after.files,same.files);assert.equal(after.rev,same.rev+2)
 save("resultat.json",{stand:after.rev,groesse:data.length,rollen:["Leitung","Lesen","Mitglied"],inhalte:after.items.map(x=>x.title)})
})
