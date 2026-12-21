// No automatic request to a remote viewer. Only bounded text and image previews.
const unpack64=s=>typeof Uint8Array.fromBase64==="function"?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),x=>x.charCodeAt(0));
function pack64(data){
  if(data.toBase64)return data.toBase64();
  let s="";for(let i=0;i<data.length;i+=16000)s+=String.fromCharCode(...data.subarray(i,i+16000));return btoa(s);
}
const digestBytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
const resourceBytes=name=>fflate.gunzipSync(unpack64(officeResources[name]));
const resourceText=name=>fflate.strFromU8(resourceBytes(name));
let pdfEngine;
async function loadPDF(bytes){
  if(!pdfEngine){
    const src=name=>URL.createObjectURL(new Blob([resourceBytes(name)],{type:"text/javascript"}));
    pdfEngine=import(src("pdf")).then(async lib=>{
      lib.GlobalWorkerOptions.workerSrc=src("worker");
      // A file URL has an opaque origin. Avoid a cross-origin worker wrapper there.
      if(location.protocol==="file:")await import(lib.GlobalWorkerOptions.workerSrc);
      return lib;
    }).catch(e=>{pdfEngine=null;throw e});
  }
  const api=await pdfEngine;
  const task=api.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true,enableXfa:false,disableFontFace:false,maxImageSize:16e6,stopAtErrors:false});
  try{return await task.promise}
  catch(e){await task.destroy().catch(()=>{});throw e}
}
function parseOffice(bytes){
  let limit=20e6,count=0;
  const records=fflate.unzipSync(bytes,{filter(file){
    if(!/^(word\/(document|header\d+|footer\d+)|xl\/(sharedStrings|worksheets\/sheet\d+)|ppt\/slides\/slide\d+|content)\.xml$/.test(file.name))return false;
    if(file.originalSize>6e6||(limit-=file.originalSize)<0||++count>180)throw Error("Dokument zu groß für die Vorschau.");
    return true;
  }});
  const tags=(doc,k)=>Array.from(doc.getElementsByTagNameNS("*",k));
  let out=[],ss=[];
  for(const name of Object.keys(records).sort((a,b)=>a.localeCompare(b,"de",{numeric:true}))){
    const xml=fflate.strFromU8(records[name]);if(/<!DOCTYPE|<!ENTITY/i.test(xml))continue;
    const doc=new DOMParser().parseFromString(xml,"application/xml");
    if(name==="xl/sharedStrings.xml"){ss=tags(doc,"si").map(x=>x.textContent);continue}
    const rows=name.startsWith("xl/")?tags(doc,"row").map(row=>tags(row,"c").map(x=>{
      const v=x.textContent;return x.getAttribute("t")==="s"?ss[Number(v)]||"":v;
    }).join("\t")):tags(doc,"p").map(p=>p.textContent);
    out.push(rows.join("\n").slice(0,80000));
    if(out.join("").length>=80000)break;
  }
  return out.join("\n\n").slice(0,80000).trim();
}
function summarizeLocal(s){
  const pool=s.trim().split(/[\n]+|(?<=[.!?])\s+/).map(v=>v.trim()).filter(v=>v.length>2).slice(0,1100);
  const words=t=>fold(t).split(/[^\p{L}\d]+/u).filter(w=>w.length>=5);
  const counts=new Map();
  for(const w of words(s))counts.set(w,(counts.get(w)||0)+1);
  const score=t=>new Set(words(t)),weight=t=>Array.from(score(t)).reduce((n,k)=>n+Math.log(1+(counts.get(k)||1)),0)/Math.sqrt(t.length);
  const rank=pool.map((t,i)=>({t,i,v:weight(t)+(i===0?2:0)})).sort((a,b)=>b.v-a.v).slice(0,5).sort((a,b)=>a.i-b.i);
  return clip(rank.map(e=>clip(e.t,260)).join("\n"),1300);
}
function bundledOffice(bytes){
  let limit=16e6,count=0;
  const records=fflate.unzipSync(bytes,{filter(part){
    if(!/^(?:(?:word|xl|ppt)\/(?:media|embeddings)|Pictures)\/[^\\/\0]{1,250}$/i.test(part.name))return false;
    if(!part.originalSize||!Number.isSafeInteger(part.originalSize)||(limit-=part.originalSize)<0||++count>80)throw Error("Zu viele eingebettete Medien.");
    return true;
  }});
  return Object.entries(records).map(([name,data])=>({name:name.split("/").at(-1),data}));
}
async function bundledPDF(pdf){
  const files=await pdf.getAttachments();
  if(!files)return [];
  if(files.size>80)throw Error("Zu viele Anlagen.");
  // PDF.js 6 only provides metadata here. Read an embedded file on explicit request.
  return Array.from(files,([id,f])=>({name:clip(f.filename||"Datei",240),read:()=>pdf.getAttachmentContent(id)}));
}
const officeType=name=>/\.(docx|xlsx|pptx|odt|odp|ods)$/i.test(name);
async function textFromDoc(title,bytes,parts=[]){
  if(/\.(md|txt|csv|json|yaml|yml|rtf|srt|vtt|tsv|log|html?|tex)$/i.test(title))return new TextDecoder().decode(bytes.subarray(0,300000)).slice(0,80000);
  if(officeType(title)){
    try{parts.push(...bundledOffice(bytes).map(f=>f.name))}catch{}
    return parseOffice(bytes);
  }
  if(/\.pdf$/i.test(title)){
    const pdf=await loadPDF(bytes);let result="";
    try{
      try{parts.push(...(await bundledPDF(pdf)).map(f=>f.name))}catch{}
      for(let i=1;i<=Math.min(pdf.numPages,100)&&result.length<80000;i++){
        const page=await pdf.getPage(i),parts=await page.getTextContent();
        result+=parts.items.map(x=>(x.str||"")+(x.hasEOL?"\n":" ")).join("")+"\n";page.cleanup();
      }
    }finally{await pdf.loadingTask.destroy()}
    return result.slice(0,80000).trim();
  }
  return "";
}
const validHash=hash=>typeof hash==="string"&&/^[a-f0-9]{64}$/.test(hash);
const fileWait=new Map();
function waitFile(channel,id){
  return new Promise((ok,no)=>{
    const timer=setTimeout(()=>{fileWait.delete(id);no(Error("Übertragung abgebrochen. Versuche es erneut."))},90000);
    fileWait.set(id,{channel,ok:v=>{clearTimeout(timer);fileWait.delete(id);ok(v)},no:e=>{clearTimeout(timer);fileWait.delete(id);no(e)}});
  });
}
async function sharePart(peer,id,hash,bytes){
  for(let offset=0;offset<bytes.length;offset+=192000){
    for(let i=0;i<1000&&peer.outSize>500000;i++)await pause(24);
    if(!peer.accepted||peer.gone||!peer.send({op:"fileBlock",id,hash,offset,size:bytes.length,data:pack64(bytes.subarray(offset,offset+192000))}))throw Error("Übertragung unterbrochen.");
  }
}
async function fileMessage(peer,x){
  const host=localMeet?.host,request=fileWait.get(x.id);
  if(!validId(x.id))return;
  if(!host&&request?.channel!==peer)return;
  if(x.op==="fileError"){if(!host)request.no(Error(clean(x.message,150)));return}
  if(x.op==="fileAck"){if(!host)request.ok(true);return}
  if(!validHash(x.hash))return;
  if(host&&x.op==="fileGet"){
    const f=P.files.find(v=>v.digest===x.hash);
    if(!f)throw Error("Datei im Projekt nicht gefunden.");
    return sharePart(peer,x.id,x.hash,await fileData(f));
  }
  if(x.op!=="fileBlock"||host&&D.access[role(P,peer.key)]<1)return;
  if(!Number.isInteger(x.size)||x.size<=0||x.size>16000000||typeof x.data!=="string"||x.data.length>256000)throw Error("Ungültige Übertragung.");
  peer.partsMap??=new Map();
  if(!peer.partsMap.has(x.id)&&x.offset===0&&peer.partsMap.size<2){
    const timer=setTimeout(()=>peer.partsMap.delete(x.id),90000);
    peer.partsMap.set(x.id,{timer,hash:x.hash,bytes:new Uint8Array(x.size),at:0});
  }
  const r=peer.partsMap.get(x.id);
  if(!r||r.at!==x.offset||r.hash!==x.hash||r.bytes.length!==x.size)throw Error("Übertragung unvollständig.");
  const part=unpack64(x.data);r.bytes.set(part,r.at);r.at+=part.length;
  if(r.at===r.bytes.length){
    clearTimeout(r.timer);peer.partsMap.delete(x.id);
    if(await digestBytes(r.bytes)!==r.hash)throw Error("Dateiprüfung fehlgeschlagen.");
    if(host){
      if(!peer.staged)peer.staged=new Map();
      if(peer.staged.size>=3)throw Error("Bitte zuerst laufende Übertragungen abschließen.");
      peer.staged.set(x.hash,r.bytes);setTimeout(()=>{if(peer.staged?.get(x.hash)===r.bytes)peer.staged.delete(x.hash)},90000);
      peer.send({op:"fileAck",id:x.id});
    }else request.ok(r.bytes);
  }
}
async function fileData(f){
  let data;
  if(gate)data=await cloudReadFile(f.digest);
  else if(onlineGuest()){
    const conn=localMeet.gate,id=uid();
    if(!conn?.accepted||!conn.send({op:"fileGet",id,hash:f.digest}))throw Error("Keine Verbindung zur Leitung.");
    data=await waitFile(conn,id);
  }else data=fileCache.get(f.digest)||await readKey(payloadKey(f.digest));
  if(!data||data.length!==f.size||await digestBytes(data)!==f.digest)throw Error("Der Anhang fehlt oder stimmt nicht mit dem gesicherten Stand überein.");
  return data;
}
async function storePayload(hash,bytes){
  if(gate)return cloudSaveFile(hash,bytes);
  if(onlineGuest()){
    const conn=localMeet.gate,id=uid();
    if(!conn?.accepted)throw Error("Verbindung unterbrochen.");
    const ack=waitFile(conn,id);
    sharePart(conn,id,hash,bytes).catch(e=>fileWait.get(id)?.no(e));
    return ack;
  }
  if(storeOK)return writeKey(payloadKey(hash),bytes);
  fileCache.set(hash,bytes);
}
async function attachFiles(c,pending){
  if(!writeOK()||!pending.length)return;
  const origin=P.id,notices=new Set();
  for(const f of pending){
    if(!f.size||f.size>16e6)throw Error("Pro Datei sind 1 Byte bis 16 MB möglich.");
    say("uploadStatus","Lese "+f.name+" …");
    const bytes=new Uint8Array(await f.arrayBuffer()),digest=await digestBytes(bytes);
    const parts=[];let content="";try{content=await textFromDoc(f.name,bytes,parts)}catch{notices.add("Die Originaldatei bleibt verfügbar. Keine Textvorschau möglich.")}
    if(P.id!==origin||!getItem(c.id))throw Error("Das Ziel wurde inzwischen gewechselt.");
    if(P.files.some(x=>x.item===c.id&&x.digest===digest)){notices.add("Die Datei ist hier bereits angehängt.");continue}
    const desc={title:clip(f.name,215),item:c.id,mime:clip(f.type,200),size:f.size,digest,content,summary:P.meta.autoSummary?summarizeLocal(content):"",parts};
    say("uploadStatus","Sichere "+f.name+" …");
    await storePayload(digest,bytes);if(P.id!==origin)throw Error("Projekt gewechselt.");
    if(!await commit(add("files",desc)))break;
  }
  if(box.open&&box.dataset.view==="item"&&box.dataset.item===c.id&&box.dataset.part==="files"){
    details(getItem(c.id),"files");
    if(notices.size)toast([...notices].join(" "));
  }
}
function fileHTML(c,list,active){
  return `${active?'<div class="well dashed stack" id="fileTarget"><label>Dateien hinzufügen<input type="file" id="newFiles" multiple></label><p class="note">Hier ablegen oder auswählen. Bis 16 MB pro Datei. Anhänge und der erste Textauszug sind für alle Projektmitglieder verfügbar.</p><span id="uploadStatus" role="status"></span></div>':""}
    ${list.map(f=>`<article class="rowItem"><div class="fill">
      ${action("viewFile",f.title,f.id,"bigLink",named(distinguish(P.files,f)))}<span class="note">${sizeOf(f.size)} · ${esc(person(f.author))} · ${dateText(f.created)}</span>
      ${f.summary?"<p>"+esc(clip(f.summary,140))+"</p>":""}</div>${miniButton("saveFile","Herunterladen · "+distinguish(P.files,f),f.id,"download")}</article>`).join("")||'<p class="note">Keine Dateien.</p>'}
    <div class="row">${workLinks(c)}${active?action("editCard","Cloud-Verweis eintragen",c.id):""}</div>`;
}
function mountFiles(c){
  if(!$("newFiles"))return;
  const run=files=>actSafely(async()=>{
    if($("newFiles").disabled)return;
    const picker=$("newFiles");picker.disabled=true;
    try{await attachFiles(c,Array.from(files))}finally{picker.disabled=false;say("uploadStatus","")}
  });
  on("newFiles","change",e=>run(e.target.files));on("fileTarget","dragover",e=>e.preventDefault());
  on("fileTarget","drop",e=>{e.preventDefault();run(e.dataTransfer.files)});
}
async function previewFile(f){
  let url,pdf,page=1,busy=false,closed=false;
  const back=()=>details(getItem(f.item),"files"),owner=writeOK()&&(manager()||f.author===me);
  const pdfType=/\.pdf$/i.test(f.title),pictured=/\.(jpg|jpeg|webp|gif|png|avif)$/i.test(f.title);
  modal(f.title,`<div class="line"><button type="button" id="fileBack">Zur Karte</button>${action("saveFile","Herunterladen",f.id,"primary")}</div>
    <p class="note">${sizeOf(f.size)} · ${esc(person(f.author))} · ${dateText(f.created)}</p>
    <div id="previewFile" class="stack"></div>
    <div id="innerFiles" class="stack tight" hidden></div>
    ${f.content?'<h3>Textauszug</h3><pre class="docText" tabindex="0">'+esc(f.content)+'</pre><h3>Kurzfassung</h3><p class="docText" id="extractText" tabindex="0">'+esc(f.summary||"Noch keine Zusammenfassung.")+'</p><div class="row"><button id="extractFile">Kernsätze lokal bestimmen</button>'+action("assistFile","Mit Assistenz auswerten",f.id)+'</div>':""}
    ${owner?action("removeFile","Anhang entfernen",f.id,"danger"):""}`,{wide:true,leave:()=>{closed=true;if(url)URL.revokeObjectURL(url);pdf?.loadingTask.destroy().catch(()=>{})}});
  click("fileBack",back);
  if(f.content)click("extractFile",()=>actSafely(async()=>{
    const summary=summarizeLocal(f.content);say("extractText",summary);
    if(owner&&summary!==f.summary)await commit(patch("files",f,{summary}));
  }));
  function presentFiles(files){
    if(closed||!files.length)return;
    const div=$("innerFiles");
    div.hidden=false;
    div.innerHTML='<h3>Eingebettete Dateien</h3><p class="note">Öffne nur Dateien aus vertrauenswürdigen Quellen.</p>';
    files.forEach(({name,data,read},idx)=>{
      const btn=document.createElement("button");btn.type="button";
      btn.textContent=(idx+1)+" · "+name+(data?" · "+sizeOf(data.length):"")+" herunterladen";
      btn.onclick=()=>actSafely(async()=>{
        btn.disabled=true;
        try{
          const body=data||await read();
          if(closed)return;
          if(!body?.length||body.length>16e6)throw Error("Keine Datei verfügbar oder die Anlage überschreitet 16 MB.");
          download(body,name.replace(/[\u202a-\u202e\u2066-\u2069\\/]/g,""));
        }finally{btn.disabled=false}
      });
      div.append(btn);
    });
  }
  if(!pictured&&!pdfType&&!officeType(f.title))return;
  say("previewFile","Datei wird geladen …");
  try{
    const bytes=await fileData(f);if(closed)return;
    if(officeType(f.title)){
      say("previewFile","");presentFiles(bundledOffice(bytes));return;
    }
    if(pictured){
      const ext=f.title.split(".").at(-1).toLowerCase();url=URL.createObjectURL(new Blob([bytes],{type:"image/"+(ext==="jpg"?"jpeg":ext)}));
      html("previewFile",'<img style="max-width:100%" alt="Bildvorschau" src="'+url+'">');return;
    }
    pdf=await loadPDF(bytes);if(closed){await pdf.loadingTask.destroy();return}
    try{presentFiles(await bundledPDF(pdf))}catch{}
    if(closed)return;
    html("previewFile",'<div class="line"><button id="pdfPrev">Zurück</button><span id="pdfNo" role="status"></span><button id="pdfNext">Weiter</button></div><canvas id="pdfPage" style="width:100%" aria-label="Dokumentseite"></canvas>');
    async function draw(n){
      if(busy||closed||n<1||n>pdf.numPages)return;busy=true;
      try{
        const entry=await pdf.getPage(n);if(closed)return;
        page=n;$("pdfPrev").disabled=n===1;$("pdfNext").disabled=n===pdf.numPages;say("pdfNo",n+" von "+pdf.numPages);
        const canvas=$("pdfPage"),v=entry.getViewport({scale:1}),viewport=entry.getViewport({scale:Math.min(1400/v.width,3000/v.height)});
        canvas.width=viewport.width;canvas.height=viewport.height;await entry.render({canvas,viewport}).promise;
      }finally{busy=false}
    }
    click("pdfPrev",()=>actSafely(()=>draw(page-1)));click("pdfNext",()=>actSafely(()=>draw(page+1)));await draw(1);
  }catch{if(!closed)say("previewFile","Keine Vorschau verfügbar. Nutze den Download.")}
}

// Only transform known document and file links. Never frame arbitrary card URLs.
function cloudTarget(link){
  try{
    const src=new URL(D.safeURL(link.url));
    if(src.port)return;
    const google=(url,allow)=>{
      const parsed=new URL(url);
      for(const field of allow){
        const val=src.searchParams.get(field);
        if(val&&/^[a-zA-Z0-9._-]{1,250}$/.test(val))parsed.searchParams.set(field,val);
      }
      return {service:"Google Drive",url:parsed.href,sandbox:"allow-scripts allow-same-origin"};
    };
    if(src.hostname==="drive.google.com"){
      const id=src.pathname.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)(?:\/|$)/)?.[1]||(/^\/open\/?$/.test(src.pathname)?src.searchParams.get("id"):"");
      if(/^[\w-]{8,180}$/.test(id||""))return google("https://drive.google.com/file/d/"+id+"/preview",["resourcekey"]);
    }
    if(src.hostname==="docs.google.com"){
      const m=src.pathname.match(/^\/(document|spreadsheets|presentation)\/(?:u\/\d+\/)?d\/(e\/)?([\w-]{8,180})(?:\/|$)/);
      if(!m)return;
      const end=m[1]==="presentation"?"embed":m[2]?m[1]==="spreadsheets"?"pubhtml":"pub":"preview";
      const r=google("https://docs.google.com/"+m[1]+"/d/"+(m[2]||"")+m[3]+"/"+end,["gid","resourcekey","single"]);
      if(m[1]==="spreadsheets"&&/^#gid=\d+$/.test(src.hash))r.url+=src.hash;
      return r;
    }
    if(["www.dropbox.com","dropbox.com"].includes(src.hostname)&&/^\/(?:s|scl\/fi)\/[\w-]{5,150}\/[^/]+$/i.test(src.pathname)){
      const dest=new URL("https://www.dropbox.com"+src.pathname);
      for(const field of ["rlkey","st"])if(src.searchParams.has(field))dest.searchParams.set(field,src.searchParams.get(field));
      dest.searchParams.set("raw","1");
      return {service:"Dropbox",url:dest.href,sandbox:""};
    }
  }catch{}
}
function workLinks(card){
  return card.links.map((link,index)=>cloudTarget(link)?
    '<div class="row well cloudLink">'+infoURL(link)+action("cloudPreview","Vorschau",card.id+"."+index,"soft",'aria-label="'+esc("Vorschau · "+link.title+" · "+(index+1))+'"')+"</div>":infoURL(link)).join("");
}
async function previewCloud(ref){
  const [id,index]=ref.split("."),item=getItem(id),link=item?.links[index],target=link&&cloudTarget(link);
  if(!target)throw Error("Der Freigabelink hat sich geändert. Öffne die Karte erneut.");
  const part=box.dataset.part||"files",origin=P.id;
  const question="„"+link.title+"“ bei "+target.service+" öffnen? Der Anbieter erhält die Dateiadresse und deine Netzwerkadresse. Je nach Browser kann deine dortige Anmeldung verwendet werden.";
  if(!await askConfirm("Externe Vorschau laden?",question,"Vorschau laden",false))return;
  if(origin!==P.id||!D.same(getItem(id)?.links[index],link))throw Error("Freigabe inzwischen geändert. Öffne die Karte erneut.");
  modal(link.title,`<div class="row"><button id="closeCloud">Zur Karte</button>${infoURL({url:link.url,title:"Bei "+target.service+" öffnen"})}</div>
    <p class="note">Externe Ansicht · ${target.service}. Einige Formate, Anmeldungen oder Berechtigungen verhindern die Einbettung. Öffne die Datei dann direkt beim Anbieter.</p>
    <iframe id="cloudFrame" class="cloudFrame" title="${esc("Vorschau · "+link.title)}" referrerpolicy="no-referrer" sandbox="${target.sandbox}"></iframe>`,{wide:true,view:"external"});
  $("cloudFrame").src=target.url;
  click("closeCloud",()=>getItem(id)&&P.id===origin?details(getItem(id),part):dismiss());
}
