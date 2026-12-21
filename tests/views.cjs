"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act}=require("./probe.cjs")
test(async()=>{
 const b=await browser(),p=await fresh(b,opt("narrow")?390:opt("mobile")?320:opt("tablet")?820:1440)
 const source=await db(p)
 assert.equal(source.meta.title,"Lesegarten")
 const result={}
 const keys=await p.locator("#side [data-go]").evaluateAll(ns=>ns.map(n=>n.dataset.go))
 assert.equal(keys.length,17)
 for(const name of keys){
   await go(p,name)
   await layout(p,name)
   result[name]=await p.evaluate(()=>({
     title:document.querySelector("#pageTitle").innerText,
     buttons:[...document.querySelectorAll("#work button")].filter(b=>b.getClientRects().length).map(b=>[b.id||b.dataset.act,b.getAttribute("aria-label")||b.innerText.trim().slice(0,40),b.disabled]),
     content:document.querySelector("#workspace").innerText.length
   }))
   console.log(name,result[name].content)
   assert.ok(result[name].content>=15)
 }
 assert.equal((await db(p)).rev,source.rev)
 save("navigation.json",result)
})
