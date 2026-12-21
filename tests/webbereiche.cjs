"use strict"
const {assert,test,go,layout,db,save,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,download,choices}=require("./probe.cjs")
const {launch,social,menu,signup,invite,key,upload,expectWeb}=require("./webdienst.cjs")
const org=async(p,id)=>{
 await form(p,{orgWebId:id});await p.waitForFunction(id=>document.querySelector("#orgCode")?.value===id,id)
}
const load=async p=>{await menu(p);await act(p,"orgs");await see(p,"#orgWebId")}
const view=async p=>{await see(p,"#orgWebId");return p.inputValue("#orgWebId")}
const openPass=async p=>{
 await act(p,"orgAccess");await submit(p);await see(p,"#orgLink")
 await c(p,"#copyPass")
 const ref=await p.inputValue("#orgLink");assert.ok(await p.evaluate(v=>window.clips.at(-1)===v,ref));await act(p,"orgs")
 return new URL(ref).hash
}
const join=async(p,u)=>{await signup(p,u,key());await c(p,"#orgYes");await view(p)}
test(async()=>{
 const {app,open}=await launch()
 try{
  const p=await open()
  await create(p,"Sommerfest","FEST");await newCard(p,"Zelt aufbauen")
  await social(p);await signup(p,"Karl",key());await upload(p)
  const project=(await snapshot(p)).id
  await load(p);const personal=await view(p)
  await act(p,"newCloudOrg");await form(p,{orgNewName:"Gestaltung"});await submit(p)
  await wait(p,"#orgWebId","Gestaltung")
  const group=await view(p);assert.notEqual(group,personal)
  await act(p,"webSpace","");await form(p,{spaceWebTitle:"Werkraum"});await submit(p)
  await wait(p,"#modalBody","Werkraum")
  const sid=app.db.get("SELECT id FROM spaces WHERE org=? AND title='Werkraum'",group).id
  await act(p,"webSpace",sid);await form(p,{spaceWebTitle:"Kurs 11"});await submit(p)
  await wait(p,"#modalBody","Kurs 11")
  await act(p,"budgetWeb");await form(p,{webBudget:"26.50",webLimit:"31",orgContact:"Finanzen"})
  await submit(p);await view(p);await act(p,"budgetWeb")
  assert.equal(Number(await p.inputValue("#webBudget")),26.5)
  assert.equal(await p.inputValue("#orgContact"),"Finanzen")
  const csv=(await download(p,sel("orgCSV"))).text();assert.ok(csv.includes("Anfragen")&&csv.includes("Organisation"))
  await act(p,"requestPlan");await form(p,{orgTopic:"capacity",orgExtra:"250",orgNote:"Teamtag"})
  await submit(p);await view(p);await act(p,"budgetWeb")
  await wait(p,"#modalBody","Teamtag");await layout(p,"ausgaben")
  await load(p);await org(p,group)
  const q=await open(await openPass(p));await c(q,"#noThanks");await idle(q);await q.context().close()
  const ref=await openPass(p),r=await open(ref)
  await act(p,"orgAccess");await c(p,"#modalBody summary");await act(p,"webRevoke");await yes(p)
  await view(p);await r.context().close()
  const g=await open(await openPass(p));await join(g,"Frida")
  const who=app.db.get("SELECT id FROM accounts WHERE name='Frida'").id
  await load(p);await org(p,group);await layout(p,"organisation")
  await act(p,"orgAccess");await act(p,"webColleague",who)
  await form(p,{orgRole:"billing"});await submit(p);await view(p)
  await org(g,group);await see(g,sel("budgetWeb"));await no(g,sel("orgAccess"));await no(g,sel("moveSpace"))
  await act(p,"orgAccess");await act(p,"webColleague",who)
  await form(p,{orgRole:"member"});await submit(p);await view(p)
  await act(p,"accessSpace",sid);await form(p,{orgMember:who,accessMode:"editor"});await submit(p);await yes(p)
  await view(p);await org(p,personal)
  await act(p,"moveProject",project);await form(p,{transferWeb:sid})
  await submit(p);await wait(p,"#decisionBody","Frida");await layout(p,"transfer");await yes(p,"no")
  assert.equal(app.db.orgs.folder(project).org,personal)
  await submit(p);await yes(p);await view(p);await org(p,group)
  assert.equal(app.db.orgs.folder(project).id,sid)
  await act(p,"policies");await form(p,{detectAuto:true,summarizeAuto:true});await submit(p);await yes(p);await view(p)
  assert.ok(app.db.doc(project).meta.autoSummary&&app.db.doc(project).meta.autoDeps)
  await act(g,"cloud");await act(g,"webOpen",project);await expectWeb(g,"Sommerfest")
  await newCard(g,"Sitzplan");await shut(g)
  const state=app.db.doc(project);assert.equal(state.items[1].title,"Sitzplan")
  await act(p,"moveSpace",sid);await submit(p);await wait(p,"#decisionBody","Frida")
  await yes(p);await view(p)
  assert.equal(app.db.orgs.folder(project).org,personal)
  await g.bringToFront();await wait(g,"#activeProject","Lesegarten")
  await act(p,"orgAccess");await act(p,"webColleague",who);await act(p,"removeColleague",who);await yes(p);await view(p)
  await act(p,"deleteCloudOrg");await yes(p);await wait(p,"#modalBody","Privater Bereich")
  assert.ok(!app.db.get("SELECT * FROM orgs WHERE id=?",group))
  assert.equal(app.db.doc(project).items[1].title,"Sitzplan")
  await social(g);await act(g,"userEdit");await c(g,"#editForm summary");await form(g,{deleteEmail:"frida@studio.example"})
  await act(g,"deleteAccount");await yes(g,"no");await shut(g)
  console.log("Zwei Konten mit Budgetänderung, CSV, Rechtevorschau, Rücknahme, Freigabe und Rechteentzug über Bereichswechsel")
 }finally{await app.close()}
})
