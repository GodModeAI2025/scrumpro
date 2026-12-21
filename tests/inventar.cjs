"use strict"
// Werkzeuge mit Objektbezug. Jede Fundstelle wird am sichtbaren Ziel aktiviert.
const {assert,test,browser,fresh,go,db,save,opt,shut,act,form,wait,see,tab,sel}=require("./probe.cjs")
const inputs={cardDay:"itemDue",inSprint:"itemSprint",colAdd:"itemCol",bucketAdd:"itemBucket",newUnplanned:"itemSprint",retroAdd:"retroMark"}
const editors={
 bucketEdit:["buckets","editTitle"],column:["cols","editTitle"],label:["labels","editTitle"],editBoard:["boards","editTitle"],
 memberEdit:["members","newName"],changeSprint:["sprints","sprTitle"],releaseEdit:["releases","rTitle"],ruleEdit:["rules","ruleName"]
}
const cards={card:"content",crossCard:"content",tabTasks:"tasks",dependencies:"edges",cardMenu:"menu"}
const jumps={sprintBoard:["board","sprintPicker"],mineOf:["board","filterByPerson"],burn:["report","statSprint"]}
const base=[...Object.keys(cards),...Object.keys(inputs),...Object.keys(editors),"planTo","boardMenu","createUpdate","seeRelease"]
const expand=async p=>{
 const lists=p.locator("#workspace details:not([open]) > summary:visible")
 let count=0
 while(await lists.count()){await lists.first().click();assert.ok(++count<60)}
}
test(async()=>{
 const p=await fresh(await browser(),opt("mobile")?320:opt("tablet")?820:opt("narrow")?390:1376)
 const doc=await db(p),orig=doc.rev
 const rows=[],routes=await p.locator("#side [data-go]").evaluateAll(ns=>ns.map(n=>n.dataset.go))
 const scope=async (route,variant="")=>{
   await go(p,route)
   if(variant)await act(p,"look",variant)
   await expand(p)
   const visible=p.locator("#workspace button[data-act]:visible,#subnav button[data-act]:visible,#filters button[data-act]:visible")
   const cases=await visible.evaluateAll(ns=>ns.map((n,i)=>{
      const r=n.getBoundingClientRect()
      return {i,action:n.dataset.act,ref:n.dataset.ref||"",label:(n.getAttribute("aria-label")||n.innerText||n.title||"").trim().slice(0,120),disabled:n.disabled,w:Math.round(r.width),h:Math.round(r.height)}
   }))
   for(const t of cases){
     const {i,action:k,ref}=t
     if(!base.includes(k)||t.disabled)continue
     const entry={route,variant,...t},target=visible.nth(i)
     rows.push(entry)
     assert.equal(await target.getAttribute("data-act"),k)
     assert.equal(await target.getAttribute("data-ref")||"",ref)
     assert.ok(t.label.length>0)
     await target.click()
     await see(p,"#global")
     const title=await p.innerText("#modalHeading")
     if(cards[k]){
       const id=ref.split(".").at(-1),item=doc.items.find(c=>c.id===id)
       assert.ok(item&&title.includes(item.title),title+" / "+item?.title)
       assert.equal(await p.getAttribute("#global","data-item"),id)
       assert.equal(await p.getAttribute("#global","data-view"),k==="cardMenu"?"cardMenu":"item")
       if(k!=="cardMenu")assert.equal(await p.getAttribute("#global","data-part"),cards[k])
       entry.effect=title+" · "+cards[k]
     }else if(inputs[k]){
       const field=inputs[k]
       assert.equal(await p.inputValue("#"+field),ref)
       entry.effect=field+" = "+(ref||"ohne Sprint")
     }else if(editors[k]){
       const [key,field]=editors[k],row=doc[key].find(c=>c.id===ref)
       const value=await p.inputValue("#"+field)
       if(ref)assert.equal(value,row.title||row.name)
       entry.effect=title+" · "+field+" = "+value
     }else{
       if(k==="createUpdate"&&!ref){assert.ok(title.startsWith("Tagesbericht"));entry.effect=title;await shut(p);continue}
       const row=doc[k==="boardMenu"?"boards":k==="seeRelease"?"releases":"sprints"].find(x=>x.id===ref)
       if(!row)throw Error(k+" ohne Ziel")
       const detail=await p.innerText("#global")
       assert.ok(detail.includes(row.title),k+" · "+row.title+" · "+title)
       entry.effect=title+" · "+row.title
     }
     await p.keyboard.press("Escape");await p.locator("#global").waitFor({state:"hidden"})
   }
   for(const t of cases){
     const {i,action:k,ref}=t
     if(!Object.hasOwn(jumps,k)||t.disabled||variant)continue
     const entry={route,variant,...t},target=visible.nth(i),[after,field]=jumps[k]
     rows.push(entry)
     assert.ok(t.label.length>0)
     assert.equal(await target.getAttribute("data-act"),k);assert.equal(await target.getAttribute("data-ref"),ref)
     await target.click()
     await p.waitForSelector('#side [data-go="'+after+'"][aria-current=page]',{state:"attached"})
     assert.equal(await p.inputValue("#"+field),ref)
     entry.effect=field+" = "+ref
     await go(p,route);await expand(p)
   }
 }
 try{
   for(const route of routes){await scope(route);console.log(route,rows.length)}
   for(const v of ["list","tasks"])await scope("board",v)
   assert.ok(rows.length>150,"Zu wenige Ziele")
   assert.equal(rows.filter(x=>x.action==="cardDay").length,42)
   assert.equal((await db(p)).rev,orig)
   const names=new Map()
   for(const t of rows){
     assert.ok(Math.min(t.w,t.h)>=44,JSON.stringify(t))
     const key=[t.route,t.variant,t.label].join(" · ")
     if(!t.ref)continue
     if(names.has(key))assert.equal(names.get(key),t.ref,key)
     names.set(key,t.ref)
   }
 }finally{
   const failed=rows.filter(x=>!x.effect)
   if(failed.length)console.error("Ziel",failed[0])
   save("inventar.json",rows)
 }
})
