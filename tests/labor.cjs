// Isolated browser contexts. Online signalling and access to GitHub Pages are opt-in.
"use strict";
const path=require("node:path"),fs=require("node:fs"),os=require("node:os")
const {pathToFileURL}=require("node:url")
const assert=require("node:assert/strict")
const pw=require("playwright")
const root=path.resolve(__dirname,".."),slug=require("../src/project.json").slug
const file=path.join(root,"index.html"),bytes=fs.readFileSync(file)
const directory=process.env.QA_OUTPUT||fs.mkdtempSync(path.join(os.tmpdir(),slug+"-"))
fs.mkdirSync(directory,{recursive:true})
const opt=k=>process.argv.includes("--"+k)
const remote="https://godmodeai2025.github.io/"+slug+"/"
const origin=opt("pages")?remote:opt("file")?pathToFileURL(file).href:"https://"+slug.toLowerCase()+".invalid/"
const out=name=>path.join(directory,name)
const save=(name,data)=>fs.writeFileSync(out(name),Buffer.isBuffer(data)?data:JSON.stringify(data,null,2))
const all=[],caught=[],unexpected=[],events=[],findings=[],signals=new Map()
function signal(ws){
 const id=new URL(ws.url()).searchParams.get("id")
 if(!id||signals.has(id)){ws.send('{"type":"ID-TAKEN"}');return}
 signals.set(id,ws)
 ws.onClose(()=>{if(signals.get(id)===ws)signals.delete(id)})
 ws.onMessage(packet=>{
   const {type,dst,payload}=JSON.parse(packet)
   if(type==="HEARTBEAT")return
   if(!["OFFER","ANSWER","CANDIDATE"].includes(type)||/Test-Runde|Person 91|Stimme 92|QA-137/.test(packet))caught.push("Unerwartete Vermittlungsdaten")
   const peer=signals.get(dst)
   if(peer)peer.send(JSON.stringify({type,src:id,dst,payload}))
   else if(type==="OFFER")ws.send(JSON.stringify({type:"EXPIRE",src:dst}))
 })
 ws.send('{"type":"OPEN"}')
}
function observe(p){
 p.setDefaultTimeout(7500)
 p.on("pageerror",e=>{const s=(String(e.message)+" "+(e.stack||"")).slice(0,320).replace(/#raum=\S+/g,"#…");caught.push(s);console.error(s)})
 p.on("console",m=>{if(m.type()==="error"&&/policy|violat|forbidden|TypeError/.test(m.text()))caught.push(m.text().split("https:")[0].slice(0,115))})
 p.on("dialog",d=>d.accept(d.type()==="prompt"?d.defaultValue():undefined))
}
async function browser(engine=opt("webkit")?"webkit":"chromium",extra={}){
 const b=await pw[engine].launch({...(engine==="chromium"&&process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),...extra})
 all.push(b);console.log(slug,b.browserType().name(),b.version(),opt("file")?"Datei":opt("pages")?"Pages":"lokale Testantwort")
 return b
}
async function page(b,width=1280,fragment="",init,config={}){
 const target=(config.url||origin)
 const c=await b.newContext({viewport:{width,height:config.height||900},hasTouch:width<580,colorScheme:config.theme||(width<580?"dark":"light"),acceptDownloads:true,locale:"de-DE",timezoneId:"Europe/Berlin",reducedMotion:"reduce"})
 c.on("page",observe)
 await c.addInitScript(()=>{
    window.clips=[]
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{clips.push(text)}}})
    window.addEventListener("unhandledrejection",e=>{console.error("TypeError Promise: "+String(e.reason).slice(0,120))})
 })
 await c.exposeBinding("noteButton",({page},...e)=>events.push([all.indexOf(page.context().browser()),width,...e]))
 await c.addInitScript(()=>{
    document.addEventListener("click",e=>{
       const b=e.target.closest?.('button,[role=button],summary,[type=submit],input[type=checkbox],a[href]')
       if(b)window.noteButton(b.id||(b.dataset.act?"act."+b.dataset.act:b.dataset.go?"go."+b.dataset.go:Object.keys(b.dataset)[0]||b.nodeName),(b.getAttribute("aria-label")||b.innerText||b.title||b.type||'').trim().slice(0,72),e.isTrusted).catch(()=>{})
    },true)
 })
 if(init)await init(c)
 if(!opt("live"))await c.routeWebSocket(/^wss?:/,signal)
 await c.route(/^https?:/,r=>{
    const u=new URL(r.request().url())
    u.hash=""
    if(u.href===target&&r.request().isNavigationRequest())return opt("pages")||config.url?r.continue():r.fulfill({contentType:"text/html",body:bytes})
    if(config.url&&u.origin===new URL(target).origin)return r.continue()
    if(opt("live")&&u.hostname==="euc1-1.relay.n0.iroh.link"&&u.pathname==="/ping")return r.continue()
    if(config.allow&&config.allow(u,r))return
    unexpected.push(u.hostname)
    return r.abort()
 })
 const p=await c.newPage()
 const response=await p.goto(target+fragment,{waitUntil:"domcontentloaded"})
 if(opt("pages")&&!config.url)assert.ok((await response.body()).equals(bytes),"HTML-Wechsel auf Pages")
 await p.waitForTimeout(140)
 return p
}
async function shot(p,name){
 await p.screenshot({path:out(name+".png"),animations:"disabled",mask:[p.locator('#inviteUrl,#inviteCode,#qr,#invitationURL,#orgPass,#orgKey,#tokenValue,#loginSecret,#orgLink,[autocomplete="new-password"],input[type=password]')]})
}
async function download(p,button,name,millis=18000){
 const [d]=await Promise.all([p.waitForEvent("download",{timeout:millis}),typeof button==="function"?button():typeof button==="string"?p.click(button):button.click()])
 assert.equal(await d.failure(),null)
 const buf=fs.readFileSync(await d.path());assert.ok(buf.length>0,"Leere Datei")
 console.log("Download",name||path.extname(d.suggestedFilename()),buf.length)
 if(name)save(name,buf)
 return {bytes:buf,name:d.suggestedFilename(),text:()=>buf.toString(),json:()=>JSON.parse(buf.toString())}
}
async function qr(p){
 const image=require("pngjs").PNG.sync.read(Buffer.from((await p.locator("#qr").evaluate(c=>c.toDataURL())).split(",")[1],"base64"))
 const got=require("jsqr")(new Uint8ClampedArray(image.data),image.width,image.height)
 assert.ok(got&&got.data===await p.inputValue("#inviteUrl"),"QR-Abgleich")
 const file=await download(p,'#qrSave')
 assert.ok(file.bytes.equals(require("pngjs").PNG.sync.write(image))||file.bytes.equals(Buffer.from((await p.locator("#qr").evaluate(c=>c.toDataURL())).split(",")[1],"base64")))
 for(const [b,f]of [["inviteCopy","inviteUrl"],["codeCopy","inviteCode"]]){
    await p.click("#"+b)
    assert.ok(await p.evaluate(f=>clips.at(-1)===document.getElementById(f).value,f),"Kopieren "+f)
 }
}
async function layout(p,name,screen=true){
 await p.waitForTimeout(200)
 const dims=await p.evaluate(()=>{
   const el=document.querySelector("#decisionBox[open]")||document.querySelector("dialog[open]")||document.documentElement
   const missing=[...el.querySelectorAll("button:not(:disabled),[role=button],summary")].filter(b=>b.getClientRects().length&&!b.closest('[hidden],[inert]')&&!b.textContent.trim()&&!b.getAttribute("aria-label")&&!b.getAttribute('aria-labelledby')&&!b.title).map(b=>b.id||b.className)
   const spans=[...el.querySelectorAll('button,summary')].filter(e=>e.clientWidth&&!e.closest('[hidden]')&&(e.scrollWidth>e.clientWidth+3||e.scrollHeight>e.clientHeight+3)).map(b=>[b.id||b.getAttribute("data-act")||b.innerText.slice(0,24),b.clientWidth,b.scrollWidth,b.clientHeight,b.scrollHeight])
   return {page:document.documentElement.scrollWidth-innerWidth,area:el.scrollWidth-el.clientWidth,missing,spans}
 })
 const issues=[]
 if(opt("axe")){
   if(!await p.evaluate(()=>!!window.axe))await p.evaluate(require("axe-core").source)
   const results=await p.evaluate(async()=>{
    const r=await axe.run(document.querySelector("dialog[open]")||document,{runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa","wcag22aa"]}})
    return r.violations.map(v=>[v.id,v.nodes.map(n=>[n.target,n.failureSummary])])
   })
   issues.push(...results)
 }
 if(screen)await shot(p,name)
 if(dims.page>1||dims.area>1||dims.missing.length||dims.spans.length||issues.length){
   console.error("Layout",name,JSON.stringify(dims).slice(0,380),issues.map(x=>x[0]))
   findings.push({name,dims,issues})
 }
}
function test(fn){
 ;(async()=>{try{
   await fn()
   assert.deepEqual(caught,[])
   assert.deepEqual(unexpected,[])
   if(findings.length&&!opt("collect"))throw Error("Layout prüfen: "+findings.map(f=>f.name).join(", "))
   console.log("OK",events.length,"Bedienungen,",findings.length,"Prüfhinweise")
 }catch(e){
   let i=0
   for(const b of all)for(const c of b.contexts())for(const p of c.pages()){
     console.error("Stand",i,await p.evaluate(()=>[...document.querySelectorAll('#modalHeading,#toast:not([hidden]),[role=alert]:not([hidden]),.modal-toast,#netIndicator,#decisionTitle,#pageTitle,#formIssue,#global :invalid')].filter(x=>x.getClientRects().length).map(e=>e.textContent?.trim().slice(0,112)).filter(Boolean)).catch(()=>""))
     await shot(p,"fehler-"+i++).catch(()=>{})
   }
   throw e
 }finally{
   save("pruefung.json",{events,findings,caught,unexpected})
   await Promise.all(all.map(b=>b.close()))
 }})().catch(e=>{console.error(e);process.exitCode=1})
}
async function common(p,tag){
 await layout(p,tag+"-start")
 assert.equal(await p.getAttribute('#barActions .git','href'),'https://github.com/GodModeAI2025/'+slug)
 for(const [id,target] of [['#compat','#testRows .good'],['#info','#moreMCP'],['[data-global=webmcp]','#copyPrompt'],['[data-global=privacy]','#modalBody p'],['[data-global=licenses]','#noticeSave']]){
   await p.click(id);await p.waitForSelector(target)
   if(id==="#compat")assert.match(await p.innerText("#testRows"),/Schreibprobe/)
   if(id==="#info"){await p.click("#moreMCP");await p.waitForSelector("#copyPrompt")}
   if(target==="#copyPrompt"){
     await p.click("#copyPrompt")
     assert.ok(await p.evaluate(()=>clips.at(-1)===document.getElementById("promptExample").value))
   }
   if(target==="#noticeSave"){
      await p.click("#allNotices summary")
      assert.ok((await download(p,"#noticeSave")).bytes.equals(fs.readFileSync(path.join(root,"docs/RELAY-NOTICES.txt"))))
      assert.ok(await p.locator("#modalBody pre").first().evaluate(n=>n.textContent.includes("MIT")))
   }
   await layout(p,tag+"-"+target.split(" ").at(-1).replace('#',''),false)
   await p.keyboard.press("Escape");await p.waitForSelector("#global",{state:"hidden"})
 }
}
module.exports={browser,page,assert,common,test,qr,save,shot,download,layout,origin,remote,file,out,opt,root}
if(require.main===module)test(async()=>{
 const b=await browser()
 for(const width of [320,1376]){
   const p=await page(b,width)
   await common(p,String(width))
   await p.context().close()
 }
})
