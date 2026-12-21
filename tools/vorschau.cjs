// Render a self-contained link preview using the project's own mark.
const {chromium}=require("playwright"),fs=require("node:fs"),path=require("node:path")
const root=path.resolve(__dirname,".."),mark=fs.readFileSync(path.join(root,"assets/mark.svg"),"utf8")
const html=`<!doctype html><html lang="de"><meta charset="UTF-8"><title>scrumpro</title>
<style>
*{box-sizing:border-box}
body{width:1200px;height:630px;display:grid;grid-template-columns:610px auto;font:24px/1.36 -apple-system,BlinkMacSystemFont,system-ui;color:white;margin:0;padding:0 40px 0 74px;background:radial-gradient(ellipse at 86% 28%,#197565 0%,transparent 49%),#0b342f}
section{display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
header{display:flex;align-items:center;gap:15px;letter-spacing:-.04em;font-size:34px;font-weight:650}
header div{display:grid;place-items:center;width:61px;height:61px;background:white;border-radius:17px}
h1{font-size:73px;line-height:1.04;font-weight:735;letter-spacing:-.055em;margin:56px 0 33px}
p{margin:0;color:#a6eed5;font-size:27px;font-weight:450;letter-spacing:-.018em;line-height:1.39}
aside{display:grid;place-items:center;position:relative}
.board{width:450px;display:flex;gap:10px;padding:18px;border:1px solid #ffffff54;background:#04272173;box-shadow:0 36px 70px #07262070;border-radius:32px;transform:rotate(-5deg)}
.board>div{flex:1;background:#effdf412;min-height:320px;border-radius:16px;font-weight:580;font-size:19px;color:#edfff8;padding:16px 13px}
.board>div:before{content:'';display:inline-block;width:10px;aspect-ratio:1;background:#a4a8f4;border-radius:50%;margin-right:7px}
.board>div:nth-child(2):before{background:#ffc888}.board>div:nth-child(3):before{background:#83e5bb}
.board>div:after{content:'';display:block;margin-top:18px;border-radius:12px;background:linear-gradient(90deg,#c7e9e84a 80%,transparent 80%) no-repeat 14px 20px/82% 7px,linear-gradient(90deg,#c7e9e834 64%,transparent 64%) no-repeat 14px 36px/82% 7px,#ffffff1a;box-shadow:0 98px #ffffff18;height:86px}
.card{position:absolute;min-width:303px;background:#e6fff6;color:#0c4c43;padding:22px 26px;border-radius:22px;transform:rotate(5deg);box-shadow:0 26px 49px #071d19a8;font-size:31px;font-weight:730;letter-spacing:-.04em}
.card small{display:block;font-size:20px;color:#32635a;letter-spacing:0;font-weight:530;margin-bottom:12px}
.card span{display:block;font-size:20px;background:#aee6d4;border-radius:29px;width:40px;line-height:32px;text-align:center;margin-top:25px}
.done{position:absolute;right:49px;bottom:130px;display:grid;place-items:center;box-shadow:0 12px 39px #07271b50;width:89px;aspect-ratio:1;border-radius:50%;background:#fdc27d}
</style>
<section><header><div>${mark}</div>${require("../src/project.json").title}</header>
<h1>Vom Backlog<br>zum Release.</h1><p>Sprints planen, Arbeit verteilen und<br>Fortschritt im Team besprechen.</p></section>
<aside><div class="board"><div>Backlog</div><div>In Arbeit</div><div>Fertig</div></div><div class="card"><small>Sprint 03</small>Prototyp testen<span>8</span></div><div class="done"><svg viewBox="0 0 60 60" width="56" height="56"><path d="M11 30l13 13 25-27" fill="none" stroke="#0f594e" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/></svg></div></aside></html>`
;(async()=>{
 const b=await chromium.launch()
 try{
   const p=await b.newPage({viewport:{width:1200,height:630}})
   await p.setContent(html)
   if(!await p.evaluate(()=>document.querySelector("h1").clientHeight<160&&document.body.scrollWidth===1200))throw Error("Textumbruch prüfen")
   await p.screenshot({path:path.join(root,"vorschau.png")})
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
