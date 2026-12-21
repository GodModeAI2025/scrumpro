// Small, dependency-free UI and storage primitives used by this one-file build.
const $=(id)=>document.getElementById(id);
const $$=(q,root=document)=>Array.from(root.querySelectorAll(q));
const show=(id,b=true)=>{if($(id))$(id).hidden=!b};
const say=(id,s)=>{if($(id)&&$(id).textContent!==String(s))$(id).textContent=s};
const html=(id,s)=>{$(id).innerHTML=s};
const textOf=(id)=>$(id).value.trim();
const esc=(x)=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clean=(str,n=80)=>typeof str==="string"?str.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e\u2066-\u2069]/g,"").trim().slice(0,n):"";
const num=(n,a,b,d=a)=>Number.isFinite(+n)?Math.max(a,Math.min(+n,b)):d;
const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,"0")).join("");
const validId=s=>typeof s==="string"&&/^[a-f0-9]{32}$/.test(s);
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const dateText=(d,options={dateStyle:"medium",timeStyle:"short"})=>Number.isFinite(+new Date(d))?new Date(d).toLocaleString("de-DE",options):"–";
const twoDigits=n=>String(n).padStart(2,'0');
const readableTime=(s,always=false)=>{
  const t=Math.floor(Math.abs(+s)||0), h=Math.floor(t/3600);
  return (always||h?twoDigits(h)+":":"")+twoDigits(Math.floor(t%3600/60))+":"+twoDigits(t%60);
};
const localDate=(d=Date.now(),time=false)=>{const a=new Date(d);return new Date(+a-a.getTimezoneOffset()*60000).toISOString().slice(0,time?16:10)};
const startOfDay=()=>new Date(localDate()+"T00:00:00").valueOf();
const opts=(values,cur)=>values.map(it=>{const [key,label]=Array.isArray(it)?it:[it,it];return `<option value="${esc(key)}"${String(key)===String(cur)?" selected":""}>${esc(label)}</option>`}).join("");
const symbol=(d,w=21)=>`<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const glyphs={plus:"M12 5v14M5 12h14",back:"M20 12H4m7-7-7 7 7 7",forward:"M4 12h16m-7-7 7 7-7 7",check:"m5 12 4 4L19 6",calendar:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1m-9 3h1m3 0h1",close:"M6 6l12 12M6 18 18 6",copy:"M9 9h11v12H9zM5 16H4V3h11v2",down:"M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",dots:"M5 12h.2M12 12h.2M19 12h.2",team:"M2 20v-1a6 5 0 0 1 12 0v1M8 11a4 4 0 1 0 0-8 4 4 0 1 0 0 8M16 4a3.5 3.5 0 0 1 0 7m0 3q6 0 6 6",clock:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2",play:"M7 4v16l13-8Z",edit:"M5 15 16 4l4 4L9 19l-5 1Z M13 7l4 4",search:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0M16 16l5 5",trash:"M4 6h16M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",expand:"M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6",chat:"M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H3V6a2 2 0 0 1 2-2ZM8 10h8m-8 4h4",link:"M9 7l2-2a5 5 0 0 1 7 7l-2 2m-6-4-4 4a4 4 0 0 0 6 6l3-3m-6-2 6-6"};
Object.assign(glyphs,{
  home:"M3 11 12 3l9 8v9h-6v-6H9v6H3z",menu:"M3 6h18M3 12h18M3 18h18",
  select:"M7 9 12 4l5 5M7 15l5 5 5-5",downArrow:"M5 9l7 7 7-7",
  spark:"m10 4 2.45 6.55L19 13l-6.55 2.45L10 22l-2.45-6.55L1 13l6.55-2.45ZM19 2v6m-3-3h6",
  bell:"M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20a2.5 2.5 0 0 0 4 0M12 2v1",
  board:"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 7v9m4-9v5m4-5v7",
  run:"M5 8a9 9 0 1 1-1 6M5 3v5h5m5 4-5-3v6z",layers:"m3 7 9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4",
  flag:"M5 21V4m0 1c5-5 9 4 15-1v10c-6 5-10-4-15 1",
  graph:"M3 3h7v6H3zM14 15h7v6h-7zM14 3h7v6h-7zM6.5 9v9H14M17.5 9v6",
  retro:"M5 14a8 8 0 1 0 2-8l-3 3m0-5v5h5m3-2v5l-3 2",
  chart:"M3 3v18h18M8 16v-5m5 5V5m5 11V9",paper:"M5 3h9l5 5v13H5zM14 3v6h5M9 12h6m-6 4h6",
  rules:"M4 6h9m4 0h3m-7 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M4 17h3m4 0h9M7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  settings:"M12 8a4 4 0 1 1 0 8 4 4 0 1 1 0-8ZM10 2h4l.6 2.7 2 .8 2.5-1.2 2.2 3.5-2 1.8v4.8l2 1.8-2.2 3.5-2.5-1.2-2 .8L14 22h-4l-.6-2.7-2-.8-2.5 1.2-2.2-3.5 2-1.8V9.6l-2-1.8 2.2-3.5 2.5 1.2 2-.8Z",
  clip:"M8 12l7-7a4 4 0 0 1 5.7 5.7L10.4 21A6 6 0 0 1 2 12.6L13 2m4 6-9.6 9.6c-2 2-5-1-3-3L14 5",download:glyphs.down
});
const icon=(name,w)=>symbol(glyphs[name]||glyphs.dots,w);
const on=(id,evt,fn)=>$(id).addEventListener(evt,fn);
const click=(id,fn)=>on(id,"click",fn);
const delegate=(id,attr,fn)=>on(id,"click",e=>{const el=e.target.closest("[data-"+attr+"]");if(el&&!el.disabled)fn(el.getAttribute("data-"+attr),el,e)});
const beforeOpen=()=>document.activeElement?.matches("button,input,textarea,select")?document.activeElement:null;
const box=$("global");
let unmount,returnTo,alertTime;
function dropModal(){
  const f=unmount;unmount=null;f?.();
  html("modalBody","");box.querySelector(".modal-toast")?.remove();
}
function dismiss(){
  if(!box.open)return;
  box.close();dropModal();if(returnTo?.isConnected)returnTo.focus({preventScroll:true});returnTo=null;
}
function modal(title,content,options={}){
  if(!box.open)returnTo=beforeOpen();else dropModal();
  box.className=options.wide?"wide":"";
  box.dataset.view=options.view||"";
  say("modalHeading",title);html("modalBody",content);
  unmount=options.leave;
  if(!box.open)box.showModal();
  $("modalBody").scrollTop=0;($("modalBody").querySelector("[autofocus]")||$("modalHeading")).focus({preventScroll:true});
}
click("modalClose",dismiss);
box.addEventListener("cancel",e=>{e.preventDefault();dismiss()});
function toast(msg,ms=3800){
  clearTimeout(alertTime);
  const el=box.open?(box.querySelector(".modal-toast")||box.appendChild(document.createElement("div"))):$("toast");
  if(box.open){el.className="modal-toast";el.setAttribute("role","status")}
  el.textContent=msg;el.hidden=false;alertTime=setTimeout(()=>{el.hidden=true;show("toast",false)},ms);
}
function download(file,name,type="application/octet-stream"){
  const url=URL.createObjectURL(file instanceof Blob?file:new Blob([file],{type}));
  const a=document.createElement("a");
  a.href=url;a.download=name.replace(/[\/\\:\*\?\x00-\x1f"<>|]/g,"-");
  (box.open?box:document.body).append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),90000);
}
function exportJSON(data,name){download(JSON.stringify(data,null,2),name+".json","application/json;charset=utf-8")}
async function copyText(str,note="In die Zwischenablage kopiert.",field=null){
  try{await navigator.clipboard.writeText(str);toast(note)}
  catch{
    const el=field||document.createElement("textarea");if(!field){el.value=str;el.readOnly=true;el.setAttribute("aria-label","Zum Kopieren markieren");(box.open?$("modalBody"):document.body).append(el)}
    el.focus();el.select();let ok=false;
    try{ok=document.execCommand("copy")}catch{}
    if(!field&&ok)el.remove();
    toast(ok?note:"Text ist markiert. Wähle im Systemmenü „Kopieren“.");
  }
}
function getLocal(k,fallback=null,session=false){
  try{const val=(session?sessionStorage:localStorage).getItem(APP.slug+":"+k);return val===null?fallback:JSON.parse(val)}catch{return fallback}
}
function setLocal(k,value,session=false){
  try{const db=session?sessionStorage:localStorage;if(value==null)db.removeItem(APP.slug+":"+k);else db.setItem(APP.slug+":"+k,JSON.stringify(value));return true}
  catch{toast("Der Browser konnte die Änderung nicht sichern. Speicher prüfen und eine Datei exportieren.",6000);return false}
}
const idbReady=new Promise(resolve=>{
  try{
    const r=indexedDB.open(APP.slug+"-browser",1);
    r.onupgradeneeded=()=>r.result.createObjectStore("data");
    r.onsuccess=()=>{r.result.onversionchange=()=>r.result.close();resolve(r.result)};
    r.onerror=r.onblocked=()=>resolve(null);
  }catch{resolve(null)}
});
async function storage(op,writing=false){
  const db=await idbReady;
  if(!db)throw Error("Kein lokaler Speicher verfügbar. Nutze einen normalen Browser-Tab mit erlaubtem Seitenspeicher.");
  return new Promise((resolve,reject)=>{
    const tx=db.transaction("data",writing?"readwrite":"readonly"),store=tx.objectStore("data");
    let result,error;
    tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||tx.error||Error("Speichern abgebrochen."));
    function take(v){result=v}
    function fail(e){error=e;tx.abort()}
    try{op(store,take,fail)}catch(e){fail(e)}
  });
}
const readKey=k=>storage((db,out)=>{const r=db.get(k);r.onsuccess=()=>out(r.result)});
const writeKey=(k,v)=>storage(db=>{if(v===undefined)db.delete(k);else db.put(v,k)},true);
const scanKeys=prefix=>storage((db,out)=>{const r=db.getAllKeys(IDBKeyRange.bound(prefix,prefix+"\uffff"));r.onsuccess=()=>out(r.result)});
const updateKey=(k,change)=>storage((db,out,fail)=>{
  const r=db.get(k);
  r.onsuccess=()=>{
    try{const next=change(r.result);if(next===undefined)db.delete(k);else db.put(next,k);out(next)}
    catch(e){fail(e)}
  };
},true);
const safeError=e=>e?.name==="QuotaExceededError"?"Zu wenig Speicher. Lege eine Sicherung an und schaffe freien Platz.":clean(e?.message||String(e),300);
function warnStorage(e){toast(safeError(e),6200)}
function csv(rows){
  const field=s=>{const v=String(s??"");return '"'+((typeof s==="string"&&/^[\s]*[=@+\-]/.test(v)?"'":"")+v).replaceAll('"','""')+'"'};
  return "\ufeff"+rows.map(row=>row.map(field).join(";")).join("\r\n")+"\r\n";
}
function keepFocus(id,draw){
  const a=document.activeElement,within=$(id).contains(a),focus=within&&(a.id||a.dataset.focus);
  draw();
  if(focus){const el=$(focus)||$(id).querySelector('[data-focus="'+CSS.escape(focus)+'"]');el?.focus({preventScroll:true})}
}
function sizeOf(n){return n>1048575?(n/1048576).toFixed(1)+" MB":Math.ceil(n/1024)+" KB"}
async function toggleFull(el){
  try{if(document.fullscreenElement)await document.exitFullscreen();else await el.requestFullscreen()}
  catch{toast("Nutze die Vollbildfunktion deines Browsers.")}
}
const network=roomTransport(APP.slug,APP.prefix);
const roomURL=code=>(/^https?:/.test(location.protocol)?location.href.split(/[?#]/)[0]:"https://godmodeai2025.github.io/"+APP.slug+"/")+"#raum="+encodeURIComponent(code);
function consumeLink(){
  const hash=location.hash;if(!hash)return "";
  const code=network.parseCode(hash);
  if(hash.startsWith("#raum=")){
    try{history.replaceState(null,"",location.href.split('#')[0])}catch{}
    if(!code)toast("Der Link gehört zu keinem gültigen Raum dieser App.");
  }
  return code?.code||"";
}
function shareRoom(code,{title="Einladen",intro="",also="",setup}={}){
  const link=roomURL(code);
  if(!network.parseCode(code))return toast("Die Einladung ist noch nicht bereit.");
  modal(title,`<p class="note">${esc(intro||"Teile diese Einladung nur mit deinem Team. Sie enthält den Zugang zum Raum.")}</p>
    <canvas id="qr" class="share-qr" role="img" aria-label="QR-Code zum Raum"></canvas>
    <label>Einladungslink<input id="inviteUrl" type="text" readonly value="${esc(link)}"></label>
    <button class="primary" id="inviteCopy">${icon("copy")} Link kopieren</button>
    <label>Raumcode<input id="inviteCode" type="text" readonly value="${esc(code)}"></label>
    <div class="row"><button id="codeCopy">Code kopieren</button><button id="qrSave">QR-Code laden</button>${typeof navigator.share==="function"?'<button id="osShare">Teilen …</button>':''}</div>
    ${also}`,{view:"share"});
  network.qrCode($("qr"),link);
  click("inviteCopy",()=>copyText(link,"Link kopiert.",$("inviteUrl")));
  click("codeCopy",()=>copyText(code,"Code kopiert.",$("inviteCode")));
  click("qrSave",()=>$("qr").toBlob(b=>{if(b)download(b,APP.slug+"-Einladung.png")}));
  if($("osShare"))click("osShare",()=>navigator.share({title:APP.title,text:intro||"Zum Raum",url:link}).catch(e=>{if(e.name!=="AbortError")toast("Teilen ist hier nicht möglich. Kopiere den Link.")}));
  setup?.(link);
}
function routePanel(canRelay=true){
  return `<details class="connection"><summary>Verbindung und Datenschutz</summary><div class="stack tight">
    <p class="note">Nach dem Start eines Online-Raums vermitteln PeerJS und ein STUN-Dienst von Google die direkte WebRTC-Verbindung. Dabei fallen Netzwerkadressen an. Dein Gegenüber kann deine IP-Adresse erkennen. Gib nur vertrauten Personen Zugang.</p>
    ${canRelay?'<label class="check" id="relayLabel"><input type="checkbox" id="useRelay"> Raum über ein Relay öffnen</label><p class="note">Die längere Relay-Einladung nutzt eine verschlüsselte Verbindung über einen Vermittler. Ohne eigene Adresse läuft sie über das öffentliche n0-Testnetz mit begrenzter Kapazität. Für den Betrieb ein eigenes iroh-Relay verwenden. Gäste wählen dieselbe Adresse.</p><label>Eigenes iroh-Relay, optional<input id="relayServer" type="url" autocomplete="off" placeholder="https://relay.example"></label>':""}
    <p class="note">Bei gesperrtem Direktweg kann ein eigener TURN-Dienst helfen. Verwende kurzlebige Zugangsdaten. Sie bleiben im Tab.</p>
    <label>TURN-Adresse<input type="text" id="turnURL" autocomplete="off" placeholder="turns:turn.example:443"></label>
    <div class="two"><label>TURN-Nutzername<input type="text" id="turnUser" autocomplete="off"></label>
    <label>TURN-Passwort<input type="password" id="turnPass" autocomplete="off"></label></div>
  </div></details>`;
}
function readRoute(host,code){
  const parsed=network.parseCode(code);
  if(!parsed)throw Error("Prüfe den Raumcode oder den kompletten Einladungslink.");
  const relay=host?!!$("useRelay")?.checked:!!parsed.relayId;
  if(relay&&!$("relayServer"))throw Error("Für diesen Raum brauchst du eine Direktverbindung.");
  const answer={host,...parsed,relay,turn:relay?[]:network.extraServer(textOf("turnURL"),textOf("turnUser"),$("turnPass").value),
    url:relay?network.relayUrl(textOf("relayServer")):""};
  $("turnPass").value="";return answer;
}

// Separate the application protocol (admission, identity and snapshots) from the transport.
class Room {
  constructor(opts,events){
    this.opts=opts;this.cb=events;this.host=opts.host;this.key=opts.key;
    this.peers=new Set();this.waiting=new Set();this.disabled=false;
    this.map=new Map();this.ping=0;this.offset=0;this.best=Infinity;this.arrivals=new Map();
    this.token=opts.token||getLocal("visit:"+this.key,"",true)||uid();
    if(!this.host)setLocal("visit:"+this.key,this.token,true);
    this.wire=new network.Wire(opts,{
      status:s=>this.status(s),retry:()=>events.retry?.(),ready:code=>{
        this.code=code;this.ready=true;events.ready?.(code);
      },
      up:p=>this.opened(p),down:p=>this.lost(p),
      message:(p,x)=>this.receive(p,x)
    });
  }
  async start(){
    this.status(this.host?"Raum wird geöffnet …":"Raum wird gesucht …");
    try{await this.wire.run()}
    catch(e){if(!this.disabled){this.status(safeError(e)||"Die Verbindung konnte nicht starten.");this.cb.retry?.()}}
  }
  status(s){if(!this.disabled)this.cb.status?.(s)}
  opened(p){
    p.sendRaw=p.send;
    p.send=(obj)=>this.queue(p,obj);
    p.out=[];p.pieces=null;p.outSize=0;
    p.expiry=setTimeout(()=>{if(!p.hello)p.close()},18000);
    if(!this.host){
      this.gate=p;this.best=Infinity;
      p.send({op:"request",name:this.opts.name,token:this.token,ask:this.opts.ask||""});
      this.status("Anfrage übermittelt. Die Freigabe steht noch aus.");
      this.probe(p);clearInterval(this.ticker);this.ticker=setInterval(()=>this.probe(p),8000);
    }
  }
  probe(p){p.send({op:"sync",t:Date.now()})}
  queue(p,obj){
    if(this.disabled||p.gone)return false;
    const data=JSON.stringify(obj);
    if(data.length>9000000||p.outSize+data.length>18000000){
      this.status("Daten zu groß für den Liveversand. Sichere eine Datei.");return false;
    }
    const parts=data.length>12000?data.match(/[\s\S]{1,12000}/g):null;
    if(parts)for(const [i,d] of parts.entries())p.out.push({op:"fragment",i,n:parts.length,d});
    else p.out.push(obj);
    p.outSize+=data.length;this.flush(p);return true;
  }
  flush(p){
    if(this.disabled||p.flushing||p.gone)return;
    p.flushing=true;
    const next=()=>{
      if(this.disabled||p.gone)return;
      while(p.out.length&&p.bufferedAmount<170000){
        const x=p.out.shift();
        p.outSize=Math.max(0,p.outSize-(x.op==="fragment"?x.d.length:JSON.stringify(x).length));
        if(!p.sendRaw(x))return;
      }
      if(p.out.length)p.pump=setTimeout(next,24);else p.flushing=false;
    };next();
  }
  async receive(p,x){
    if(this.disabled||p.gone)return;
    if(x.op==="fragment"){
      if(!Number.isInteger(x.n)||x.n<2||x.n>750||typeof x.d!=="string"||x.d.length>12000)return p.close();
      if(x.i===0&&!p.pieces)p.pieces={parts:[],n:x.n};
      const z=p.pieces;
      if(!z||z.n!==x.n||x.i!==z.parts.length)return p.close();
      z.parts.push(x.d);
      if(z.parts.length!==z.n)return;
      p.pieces=null;
      x=JSON.parse(z.parts.join(""));
      if(!x||typeof x!=="object"||Array.isArray(x))return p.close();
    }
    if(this.host&&x.op==="sync"&&Number.isFinite(x.t)){p.send({op:"clock",t:x.t,stamp:Date.now()});return}
    if(!this.host&&x.op==="clock"&&Number.isFinite(x.t)&&Number.isFinite(x.stamp)){
      const now=Date.now(),span=now-x.t;if(span<=this.best+25||now-this.ping>30000){
        this.offset=x.stamp+span/2-now;this.ping=now;this.best=span;this.cb.clock?.(span)
      }
      return;
    }
    if(this.host&&x.op==="request"&&!p.hello){
      if(!validId(x.token)||!clean(x.name,48))return this.deny(p,"Kein gültiger Anzeigename.");
      if(this.peers.size+this.waiting.size>=(this.opts.limit||9))return this.deny(p,"Der Raum ist voll.");
      p.hello=true;p.token=x.token;p.name=clean(x.name,48);p.ask=clean(x.ask,48);p.key=uid();
      if([...this.peers,...this.waiting].some(other=>other.token===p.token))return this.deny(p,"Dieser Platz ist noch in einem anderen Tab aktiv. Schließe ihn oder warte kurz.");
      clearTimeout(p.expiry);this.waiting.add(p);p.send({op:"knock"});
      this.cb.request?.(p);return;
    }
    if(!this.host&&x.op==="knock"&&!p.accepted){
      p.hello=true;clearTimeout(p.expiry);this.cb.knock?.(p);return;
    }
    if(!this.host&&x.op==="accept"&&!p.accepted&&validId(x.id)){
      p.hello=p.accepted=true;p.key=x.id;this.id=x.id;this.ready=true;clearTimeout(p.expiry);this.peers.add(p);
      this.probe(p);this.cb.accept?.(p,x.value);return;
    }
    if(!this.host&&x.op==="bye"){
      const msg=clean(x.note,240)||"Der Raum ist geschlossen.";
      this.stop();this.cb.ended?.(msg);return;
    }
    if(p.accepted)await this.cb.data?.(p,x);
  }
  accept(p,value,id=p.key){
    if(!this.host||!this.waiting.has(p)||!validId(id))return false;
    this.waiting.delete(p);this.peers.add(p);
    p.key=id;p.accepted=true;p.send({op:"accept",id,value});
    this.cb.accept?.(p,value);return true;
  }
  deny(p,note="Diese Anfrage wurde abgelehnt."){
    if(!this.host)return;
    this.waiting.delete(p);p.send({op:"bye",note});p.accepted=false;
    if(this.peers.delete(p))this.cb.drop?.(p);
    setTimeout(p.close,350);
  }
  lost(p){
    if(p.gone)return;
    p.gone=true;clearTimeout(p.pump);clearTimeout(p.expiry);this.waiting.delete(p);
    const accepted=this.peers.delete(p);
    if(this.gate===p){
      this.ready=false;this.gate=null;clearInterval(this.ticker);
      this.status("Verbindung unterbrochen. Der Raum wird erneut gesucht.");
    }
    if(!this.disabled){if(accepted)this.cb.drop?.(p);this.cb.changed?.()}
  }
  send(msg){return !!this.gate?.accepted&&this.gate.send(msg)}
  broadcast(msg,except){for(const p of this.peers)if(p!==except)p.send(msg)}
  retry(){if(this.disabled)return;if(this.host){if(!this.wire.online&&!this.opts.relay)this.wire.retryNow()}else this.wire.retryNow()}
  now(){return Date.now()+this.offset}
  stop(notify){
    if(this.disabled)return;
    if(this.host&&notify)for(const p of [...this.peers,...this.waiting])p.send({op:"bye",note:notify});
    this.disabled=true;this.ready=false;clearInterval(this.ticker);
    for(const p of [...this.wire.links.values()]){clearTimeout(p.expiry);clearTimeout(p.pump)}
    if(notify)setTimeout(()=>this.wire.end(),320);else this.wire.end();
    this.peers.clear();this.waiting.clear();
  }
}
let mcpStatus="Dieser Browser stellt WebMCP hier nicht bereit.";
async function installTool(){
  const modern=typeof window.toolManager?.registerTool==="function";
  const api=modern?window.toolManager:[document.modelContext,navigator.modelContext].find(a=>typeof a?.registerTool==="function");
  if(!api)return;
  const {name,description,read}=features.webmcp,properties={};
  for(const [k,v] of Object.entries(read()))properties[k]={type:typeof v==="number"?"integer":typeof v};
  const fields={description,inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true},outputSchema:{type:"object",properties,required:Object.keys(properties),additionalProperties:false}};
  try{
    await api.registerTool(modern?{name,naturalLanguageProperties:{...fields,title:description},execute:async()=>read()}:{name,...fields,execute:async()=>read()});
    mcpStatus="Das Werkzeug ist in diesem Tab angemeldet.";
  }catch{mcpStatus="Der Browser hat die Anmeldung abgelehnt."}
  say("mcpState",mcpStatus);
}
async function compatibility(){
  modal("Browser testen",`<p class="note">Lokaler Funktionstest. Er sendet keine Daten und fragt keine Geräte ab.</p><div id="testRows" role="status" class="stack tight">Läuft …</div><p class="note">Kamera, Netzregeln und die Gegenstelle können den Einsatz trotzdem einschränken.</p>`,{view:"compat"});
  let saved=false;
  try{const id="test:"+uid();await writeKey(id,42);saved=(await readKey(id))===42;await writeKey(id)}catch{}
  const rows=[
    ["Seitenspeicher mit Schreibprobe",saved,"Privaten Modus beenden oder Website-Speicher erlauben."],
    ["Geschützter Kontext",isSecureContext&&crypto.subtle,"Diese Seite über HTTPS öffnen."],
    ["WebRTC für Direktverbindungen",network.directOK(),"Wähle ein Relay oder einen anderen Browser."],
    ["WASM-Relay als Ausweichweg",network.relayOK(),"Nutze eine Direktverbindung."],
    ...(features.check?.()||[])
  ];
  if($("testRows"))html("testRows",rows.map(([t,b,h])=>`<div><div class="line"><strong>${esc(t)}</strong><span class="tag ${b?"good":"bad"}">${b?"Verfügbar":"Fehlt"}</span></div>${b?"":'<p class="note">'+esc(h)+'</p>'}</div>`).join("")+'<hr><p class="note">WebMCP · '+esc(mcpStatus)+'</p>');
}
async function showLegal(){
  modal("Quellen und Lizenzen",$("sources").innerHTML+'<div id="allNotices" class="stack tight"><p class="note">Weitere Lizenztexte werden lokal ausgepackt …</p></div>',{wide:true});
  try{
    const buf=Uint8Array.from(atob($("relayNotices").textContent),s=>s.charCodeAt(0));
    const blob=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).blob();
    if(!$("allNotices"))return;
    html("allNotices",'<details><summary>Lizenzen der Relay-Bibliotheken</summary><pre tabindex="0" aria-label="Relay-Lizenztexte" id="noticeText"></pre></details><button id="noticeSave">Lizenztexte herunterladen</button>');
    say("noticeText",await blob.text());if($("noticeSave"))click("noticeSave",()=>download(blob,"RELAY-NOTICES.txt"));
  }catch{if($("allNotices"))html("allNotices",`<a href="https://github.com/GodModeAI2025/${APP.slug}/blob/main/docs/RELAY-NOTICES.txt" target="_blank" rel="noreferrer">Weitere Lizenztexte auf GitHub öffnen</a>`)}
}
function about(kind){
  if(kind==="licenses")return showLegal();
  if(kind==="privacy")return modal("Datenschutz",features.privacy+`<hr><h3>Verbindungen</h3><p>Die Online-Räume nutzen PeerJS zur Vermittlung und Google STUN zur Adressfindung oder ein optionales iroh-Relay. Netzwerkadressen fallen dabei an. Ein eigener TURN-Dienst oder ein Relay kann verschlüsselte Verbindungsdaten weiterleiten. Das n0-Testnetz hat begrenzte Kapazität.</p>
    <p>Wer den Link hat, kann den Zutritt anfragen. Gib ihn nur an vertraute Personen. Die Leitung verarbeitet die geteilten Inhalte. Beteiligte können sie sichern.</p>
    <p class="note">Browserdaten sind an die Webadresse und das Profil gebunden. Ein Löschen des Seitenspeichers entfernt lokale Daten. Sichere wichtige Arbeit zusätzlich als Datei.</p>`);
  if(kind==="webmcp"){
    const tool=features.webmcp;
    modal("WebMCP",`<p id="mcpState" class="notice">${esc(mcpStatus)}</p>${!document.modelContext?.registerTool&&!navigator.modelContext?.registerTool?'<p class="note">Falls Chrome die Vorschaufunktion anbietet, öffne <code>chrome://flags/#enable-webmcp-testing</code>, aktiviere WebMCP und starte den Browser neu. Sichere vorher deine Arbeit. Du brauchst außerdem einen kompatiblen Assistenten.</p>':""}<p>Mit WebMCP kann ein kompatibler Assistent über den Browser gezielt ein freigegebenes Werkzeug dieser Seite aufrufen.</p>
     <p>${esc(tool.description)}. Das Werkzeug darf nur lesen. ${esc(tool.privacy)}</p>
     <ol><li>Diese Seite in einem Browser mit WebMCP und Assistent öffnen.</li><li>Den Tab geöffnet lassen und die Beispielfrage stellen.</li><li>Falls der Browser fragt, <code>${esc(tool.name)}</code> freigeben.</li></ol>
     <label>Beispielfrage<textarea id="promptExample" readonly>${esc(tool.example)}</textarea></label><button id="copyPrompt">Frage kopieren</button>`);
    return click("copyPrompt",()=>copyText(tool.example,"Frage kopiert.",$("promptExample")));
  }
  modal("Hilfe für "+APP.title,features.help+'<hr><div class="row"><button id="morePrivacy">Datenschutz</button><button id="moreMCP">WebMCP</button><button id="moreLegal">Lizenzen</button></div>');
  click("morePrivacy",()=>about("privacy"));click("moreMCP",()=>about("webmcp"));click("moreLegal",showLegal);
}
function initApp(){
  click("compat",compatibility);click("info",()=>about("help"));
  delegate("footer","global",kind=>about(kind));installTool();
}
