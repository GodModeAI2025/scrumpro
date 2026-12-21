"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,choices}=require("./probe.cjs")
const find=(p,x)=>p.items.find(v=>v.id===x.id)
const drag=async(p,x,t,ref="col")=>{
 const from=p.locator('[data-drag="'+x.id+'"]')
 const to=p.locator('[data-drop="'+ref+'"][data-id="'+t.id+'"]')
 const top=ref==="col"?".colHead":".bar"
 await from.dragTo(to.locator(top).first(),{sourcePosition:{x:10,y:15},targetPosition:{x:36,y:13}})
}
const col=(x)=>'[data-drop="col"][data-id="'+x.id+'"]'
const cardOf=(x)=>'[data-drag="'+x.id+'"]'
async function check(p,x,t,r){
 await revision(p,r)
 const data=await db(p)
 assert.equal(find(data,x).col,t.id)
 assert.equal(await p.locator(col(t)+" "+cardOf(x)).count(),1)
 return data.rev
}
test(async()=>{
 const p=await fresh(await browser(),opt("mobile")?360:1550,{height:opt("mobile")?820:1700})
 const base=await db(p)
 const [x,y,z]=base.items,[todo,doing,,done]=base.cols,[first,second]=base.buckets
 await go(p,"board");await act(p,"look","cards")
 let v=base.rev
 await form(p,{sprintPicker:base.sprints[2].id})
 if(!opt("mobile")){
  await drag(p,x,doing)
  v=await check(p,x,doing,v)
  await drag(p,y,doing)
  await wait(p,"#toast","Limit")
  assert.equal((await db(p)).rev,v);assert.equal(find(await db(p),y).col,todo.id)
  await layout(p,"limit",true)
  await drag(p,x,todo)
  v=await check(p,x,todo,v)
 }
 await act(p,"cardMenu",x.id);await act(p,"move");await form(p,{moveTo:doing.id,moveWhere:"first"})
 await layout(p,"verschieben");await submit(p);await idle(p)
 v=await check(p,x,doing,v)
 assert.equal(await p.locator(col(doing)+" [data-drag]").first().getAttribute("data-drag"),x.id)
 await act(p,"cardMenu",y.id);await act(p,"move");await form(p,{moveTo:doing.id,moveWhere:"last"});await submit(p)
 await wait(p,"#formIssue","Limit");assert.equal((await db(p)).rev,v);await shut(p)
 await act(p,"column",doing.id)
 assert.equal(await p.isDisabled("#removeRow"),true)
 await form(p,{wip:1});await submit(p);await wait(p,"#formIssue","Limit")
 await form(p,{wip:0,editTitle:"Korrekturen"});await submit(p);await idle(p)
 assert.equal((await db(p)).cols[1].wip,0)
 await act(p,"column",doing.id);await form(p,{newRank:"0"});await submit(p);await idle(p)
 assert.equal(await p.locator(".column").first().getAttribute("data-id"),doing.id)
 await act(p,"cardMenu",y.id);await act(p,"move");await form(p,{moveTo:doing.id,moveWhere:z.id});await submit(p);await idle(p)
 const order=await p.locator(col(doing)+" [data-drag]").evaluateAll(els=>els.map(x=>x.dataset.drag))
 assert.equal(order.indexOf(y.id)+1,order.indexOf(z.id))
 v=(await db(p)).rev
 await act(p,"cardMenu",y.id);await act(p,"toggle");v=await check(p,y,done,v)
 await wait(p,"#global","Wieder öffnen");await act(p,"toggle");v=await check(p,y,todo,v)
 await shut(p)
 await act(p,"cardMenu",x.id);await act(p,"toggle");await yes(p,"no")
 assert.equal((await db(p)).rev,v)
 await act(p,"toggle");await yes(p);v=await check(p,x,done,v);await shut(p)
 await act(p,"tabTasks",x.id);await see(p,"#detailTabs");await shut(p)
 await act(p,"look","tasks");await act(p,"addTaskTo",todo.id)
 await form(p,{parent:y.id});await submit(p);await form(p,{itemName:"Quellen zählen",itemEstimate:2});await submit(p)
 await wait(p,"#modalBody","Quellen zählen");await shut(p)
 const child=(await db(p)).items.find(v=>v.title==="Quellen zählen")
 assert.equal(child.parent,y.id);assert.equal(child.col,todo.id)
 await layout(p,"aufgabenboard",true)
 await act(p,"look","list");await layout(p,"liste",true)
 const data=await db(p),colText=q=>data.cols.find(k=>k.id===q.col).title
 const n=await p.locator(".tableWrap tbody tr").count()
 for(const key of ["no","title","col","owners","due","points","hours"]){
   for(const dir of [1,-1]){
     await act(p,"sort",key)
     await see(p,"th[aria-sort="+(dir===1?"ascending":"descending")+"] "+sel("sort",key))
     const ids=await p.locator(".tableWrap tbody [data-act=card]").evaluateAll(els=>els.map(x=>x.dataset.ref))
     assert.equal(ids.length,n)
     const cells=ids.map(id=>find(data,{id})).map(q=>key==="col"?colText(q):key==="owners"?q.owners.map(id=>data.members.find(x=>x.id===id).name).join(", "):key==="hours"?data.times.filter(t=>t.item===q.id||find(data,{id:t.item})?.parent===q.id).reduce((a,b)=>a+b.minutes,0):q[key])
     assert.deepEqual(cells,[...cells].sort((a,b)=>dir*(typeof a==="number"?a-b:a.localeCompare(b,"de",{numeric:true,sensitivity:"base"}))),key)
   }
 }
 await act(p,"look","cards")
 await p.fill("#quick","Bodenschilder");await see(p,cardOf(z));assert.equal(await p.locator("article.card").count(),1)
 await act(p,"clearFilter")
 if(!opt("mobile")){
   await form(p,{filterByTag:z.labels[0]});await see(p,cardOf(z))
   await form(p,{filterByPerson:z.owners[0]});await see(p,cardOf(z))
   await act(p,"clearFilter")
 }
 await act(p,"filter");await layout(p,"filter")
 await form(p,{fTag:z.labels[0],fWho:z.owners[0],fDue:"span",fFrom:z.due,fTo:"2001-08-01",fDone:true,fName:"Heute wichtig"})
 await submit(p);await wait(p,"#formIssue","Ende")
 await form(p,{fTo:z.due});await submit(p);await idle(p)
 await see(p,cardOf(z));assert.equal(await p.locator("article.card").count(),1)
 await act(p,"clearFilter");await act(p,"filter");await c(p,"#savedFilters [data-load]");await idle(p)
 assert.equal(await p.locator("article.card").count(),1)
 await act(p,"filter");await c(p,"#savedFilters [data-delete]");await no(p,"#savedFilters");await shut(p);await act(p,"clearFilter")
 await act(p,"bulk");await act(p,"chooseAll");await wait(p,"#selection","8 ausgewählt")
 await act(p,"pickNone");await wait(p,"#selection","0 ausgewählt")
 for(const el of [x,y])await p.check('[data-select="'+el.id+'"]')
 await act(p,"editMany");await form(p,{mvOwner:base.members[4].id,mvLabel:base.labels[3].id,mvSpr:"free",mvCol:todo.id})
 await layout(p,"sammelaktion");await submit(p);await idle(p)
 for(const el of [x,y]){
  const d=find(await db(p),el)
  assert.ok(d.owners.includes(base.members[4].id)&&d.labels.includes(base.labels[3].id));assert.equal(d.sprint,"");assert.equal(d.col,todo.id)
 }
 assert.equal(find(await db(p),child).sprint,"")
 await go(p,"backlog");await form(p,{where:"assigned"});await see(p,cardOf(z));await no(p,cardOf(x))
 await form(p,{where:"free"});await see(p,cardOf(x));await no(p,cardOf(z))
 await act(p,"foldBucket",second.id);await no(p,cardOf(x));await act(p,"foldBucket",second.id);await see(p,cardOf(x))
 if(!opt("mobile")){
   const rev=(await db(p)).rev
   await drag(p,y,first,"bucket");await revision(p,rev)
   assert.equal(find(await db(p),y).bucket,first.id)
   assert.equal(find(await db(p),child).bucket,first.id)
 }
 await act(p,"newBucket");await form(p,{editTitle:"Leerer Abschnitt",editNote:"Abschnitt für später"});await submit(p);await idle(p)
 const bucket=(await db(p)).buckets.at(-1)
 await act(p,"bucketEdit",bucket.id);await c(p,"#removeRow");await yes(p,"no");await c(p,"#removeRow");await yes(p);await idle(p)
 assert.ok(!(await db(p)).buckets.some(x=>x.id===bucket.id))
 await act(p,"bucketAdd",first.id);await form(p,{itemName:"Eingangsstück"});await submit(p);await wait(p,"#global","Eingangsstück");await shut(p)
 assert.equal((await db(p)).items.at(-1).bucket,first.id)
 await go(p,"board");await act(p,"boardMenu");await act(p,"editBoard","")
 await form(p,{editTitle:"Nebenboard",editNote:"Leeres Board"});await submit(p);await idle(p)
 const b=(await db(p)).boards.at(-1)
 assert.equal(await p.inputValue("#boardPicker"),b.id)
 await act(p,"boardMenu");await act(p,"column");await form(p,{editTitle:"Unbenutzt",wip:3});await submit(p);await idle(p)
 const temp=(await db(p)).cols.at(-1)
 assert.equal(temp.board,b.id)
 await act(p,"column",temp.id);await c(p,"#removeRow");await yes(p);await idle(p)
 await act(p,"boardMenu");await act(p,"editBoard",b.id);await c(p,"#removeRow");await yes(p);await idle(p)
 assert.equal((await db(p)).boards.length,1);assert.equal(await p.inputValue("#boardPicker"),base.boards[0].id)
 await act(p,"colAdd",todo.id);await form(p,{itemName:"Zuordnungsprobe"});await submit(p);await wait(p,"#global","Zuordnungsprobe")
 const live=await db(p);assert.equal(live.items.at(-1).col,todo.id)
 await p.reload();await wait(p,"#activeProject",base.meta.title)
 assert.deepEqual((await snapshot(p)).items,live.items)
 save("resultat",{status:"geprüft",sortierungen:14,karten:live.items.length,ziehen:!opt("mobile"),stand:live.rev})
})
