"use strict"
const lab=require("./labor.cjs")
const {assert,browser,page,opt,save,qr,layout,download,origin}=lab
const start=async(p)=>{await p.waitForSelector("#workspace > *",{timeout:19000});return p}
async function fresh(b,w=opt("mobile")?320:1410,config={},url="",init){return start(await page(b,w,url,init,config))}
const wait=(p,s,v,t=11000)=>p.waitForFunction(([s,v])=>document.querySelector(s)?.textContent.includes(v),[s,v],{timeout:t})
const idle=p=>p.waitForSelector("#global",{state:"hidden"})
const no=(p,s)=>p.waitForSelector(s,{state:"hidden"})
const c=(p,s)=>p.locator(s).first().click()
const see=(p,s)=>p.locator(s).first().waitFor({state:"visible"})
const sel=(a,id)=>'[data-act="'+a+'"]'+(id===undefined?'':'[data-ref="'+id+'"]')
const act=(p,a,id,within="")=>c(p,within?within+" "+sel(a,id):"#global[open] "+sel(a,id)+",body:not(:has(#global[open])) "+sel(a,id))
const esc=p=>p.keyboard.press("Escape")
async function shut(p){
 for(let i=0;i<4;i++){
   if(!await p.isVisible("dialog[open]"))return
   await esc(p);await p.waitForTimeout(38)
 }
 assert.fail("Dialog bleibt offen")
}
async function go(p,key){
 await shut(p)
 const side='#side [data-go="'+key+'"]'
 if(await p.isVisible(side))await p.click(side)
 else if(await p.isVisible('#mobileTabs [data-go="'+key+'"]'))await p.click('#mobileTabs [data-go="'+key+'"]')
 else{await p.click("#mobileMenu");await p.click('#navAll [data-go="'+key+'"]')}
 await p.waitForSelector(side+'[aria-current=page]',{state:"attached"})
 await idle(p)
}
const form=(p,values)=>Object.entries(values).reduce(async(prev,[s,v])=>{
 await prev
 const node=p.locator(s.startsWith(".")||s.startsWith("#")||s.startsWith("[")?s:"#"+s).first()
 const type=await node.evaluate(n=>n.type)
 if(type==="checkbox"||type==="radio")return node.setChecked(!!v)
 if(type==="select-multiple"||type==="select-one")return node.selectOption(v)
 return node.fill(String(v))
},Promise.resolve())
const yes=(p,k="yes")=>p.click('#decisionBody [data-answer="'+k+'"]')
const submit=p=>p.click("#commitEdit")
async function create(p,title="Projekt Nord",code="NORD",temp=""){
 await shut(p)
 if(await p.isVisible("#plusProject"))await p.click("#plusProject")
 else{await p.click("#mobileMenu");await p.click("#manageSpace");await p.click("#newProject")}
 await form(p,{createTitle:title,createCode:code,...(temp?{template:temp}:{})})
 await submit(p);await idle(p);await wait(p,"#activeProject",title)
}
async function newCard(p,title,extra={}){
 await shut(p)
 if(await p.isVisible("#actionMain"))await p.click("#actionMain")
 else await p.click("#mobileTabs [data-go=create]")
 await form(p,{itemName:title,...extra});await submit(p);await no(p,"#itemName")
 await wait(p,"#global",title)
}
async function db(p,key=""){
 return p.evaluate(async key=>{
   const db=await new Promise((ok,fail)=>{const q=indexedDB.open("scrumpro-browser");q.onerror=()=>fail(q.error);q.onsuccess=()=>ok(q.result)})
   const current=JSON.parse(sessionStorage.getItem("scrumpro:tabProject")||localStorage.getItem("scrumpro:lastProject"))
   try{return await new Promise((ok,fail)=>{
      const s=db.transaction("data").objectStore("data")
      const r=key==="keys"?s.getAllKeys():s.get(key||"project:"+current);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
   })}finally{db.close()}
 },key)
}
async function sameTab(p){const w=await p.context().newPage();await w.goto(origin);return start(w)}
const revision=async(p,after=0)=>p.waitForFunction(n=>Number(document.querySelector("#saved")?.textContent.match(/Stand (\d+)/)?.[1])>n,after,{timeout:14500})
const choices=(p,id)=>p.locator("#"+id+" option").evaluateAll(els=>els.map(e=>({label:e.textContent,value:e.value})))
module.exports={...lab,go,form,db,wait,act,sel,yes,no,c,esc,see,shut,idle,submit,fresh,newCard,create,sameTab,revision,choices,start}

async function card(p,title){
 await shut(p);await p.click("#globalSearch");await p.fill("#masterQuery",title)
 await p.locator("#searchResults button[data-act=card]").filter({hasText:title}).first().click()
 await see(p,"#detailTabs");await wait(p,"#modalHeading",title)
}
async function tab(p,name){
 await p.click('#detailTabs [data-side="'+name+'"]')
 await see(p,'#detailTabs [data-side="'+name+'"][aria-pressed=true]')
}
async function snapshot(p){
 await shut(p);await p.click("#backup")
 const data=(await download(p,'[data-act=exportDoc]')).json()
 assert.equal(data.format,"scrumpro-1")
 await shut(p);return data.project
}
module.exports={...module.exports,card,tab,snapshot}
