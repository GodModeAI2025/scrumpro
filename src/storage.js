// Atomic project snapshots. References to document bytes are content-addressed, never file paths.
let bus=null,tabId=uid(),uiQueue=Promise.resolve(),changing=false,uncommitted=null,storeOK=true,autoPoll,editingKey="",undoTimeout=0;
const docKey=id=>"project:"+id;
const docLocal=id=>readKey(docKey(id));
const flag=(name,d)=>getLocal((me||"anon")+":"+(P?.id||"")+":"+name,d);
const pref=(name,val)=>setLocal((me||"anon")+":"+(P?.id||"")+":"+name,val);
const payloadKey=hash=>"blob:"+hash;
const revKey=(id,n)=>"old:"+id+":"+String(n).padStart(10,"0");
const txRequest=ops=>({id:uid(),ops:ops.filter(a=>a&&!(a.op==="set"&&!Object.keys(a.data).length))});
const describe=p=>({id:p.id,title:p.meta.title,code:p.meta.code,mode:p.meta.mode,template:p.meta.template,closed:p.meta.closed,changed:p.changed,count:D.primary(p).length,rev:p.rev});
function refreshBadges(){
  if(!P)return;
  say("saved",(gate?"Webdienst":onlineGuest()?"Teamraum":storeOK?"Lokal gesichert":"Nur im Speicher")+" · Stand "+P.rev+" · "+dateText(P.changed));
  show("offlineBanner",!storeOK);
  if(!storeOK)say("lostMessage","Seitenspeicher blockiert. Vor dem Schließen bitte eine Sicherung herunterladen.");
}
function resetChoice(keep=false){
  if(!keep||!obj("boards",pickBoard))pickBoard=P.boards[0].id;
  pickSprint=activeSprint()?.id||(P.meta.mode==="kanban"?"flow":"*");
  boardLook="cards";chosenCards.clear();resetFilter(false);
}
async function recoverCatalog(){
  const data=await updateKey("catalog",old=>{
    if(old)return old;
    const person={id:uid(),name:"Ich",tz:Intl.DateTimeFormat().resolvedOptions().timeZone||"Europe/Berlin"};
    const org={id:uid(),name:"Mein Bereich",people:[],quota:0},space={id:uid(),org:org.id,name:"Projekte"};
    return {profile:person,orgs:[org],spaces:[space],projects:[]};
  });
  setCatalog(data);
}
function setCatalog(data){profile=data.profile;orgs=data.orgs;spaces=data.spaces;library=data.projects}
async function alterCatalog(cb){
  if(!storeOK)throw Error("Zum Anlegen benötigst du lokalen Speicher.");
  const data=await updateKey("catalog",catalog=>{cb(catalog);return catalog});
  setCatalog(data);signal("catalog");return data;
}
function signal(id){
  const payload={id,at:Date.now(),tab:tabId};
  bus?.postMessage(payload);setLocal("lastChange",payload);
}
function initialPrefs(p=picked()){
  if(!p)return;
  setLocal("lastProject",p.id);setLocal("tabProject",p.id,true);
}
function picked(){return P}
async function refreshCatalog(){
  const cat=await readKey("catalog");if(cat)setCatalog(cat);
}
function persistProject(p,space,flags={},files=new Map(),mode="create"){
  D.checked(p);
  return storage((db,finish,fail)=>{
    const read=db.get("catalog");
    read.onsuccess=()=>{
      const cat=read.result;
      if(!cat.spaces.some(s=>s.id===space))return fail(Error("Der Arbeitsbereich wurde entfernt."));
      const row=cat.projects.find(x=>x.id===p.id);
      if(row&&mode==="create")return fail(Error("Diese Projektkennung existiert bereits."));
      const entry={...describe(p),space,star:false,...flags};
      if(row)Object.assign(row,entry);else cat.projects.push(entry);
      for(const [hash,blob] of files)db.put(blob,payloadKey(hash));
      db.put(cat,"catalog");db.put(p,docKey(p.id));finish(cat);
    };
  },true).then(cat=>{setCatalog(cat);signal("catalog")});
}
async function boot(){
  try{
    await recoverCatalog();
    if(!library.length){
      const p=makeExample(profile);
      await storage((db,out,fail)=>{
        const req=db.get("catalog");req.onsuccess=()=>{
          const d=req.result;
          if(!d.projects.length){d.projects.push({...describe(p),space:d.spaces[0].id,sample:true,star:false});db.put(p,docKey(p.id));db.put(d,"catalog")}
          out(d);
        };
      },true).then(setCatalog);
    }
    const selected=getLocal("tabProject",getLocal("lastProject"),true),entry=projectRow(selected)||library.find(p=>!p.closed)||library[0];
    P=D.checked(await docLocal(entry.id));me=profile.id;initialPrefs();
    if(typeof BroadcastChannel==="function")try{bus=new BroadcastChannel("scrumpro:local-1");bus.onmessage=e=>external(e.data)}catch{}
    window.addEventListener("storage",e=>{if(e.key===APP.slug+":lastChange"&&e.newValue)external(JSON.parse(e.newValue))});
    window.addEventListener("focus",()=>syncTab(true));document.addEventListener("visibilitychange",()=>{if(!document.hidden)syncTab(true)});
    autoPoll=setInterval(()=>{if(!document.hidden&&location.protocol==="file:")syncTab(true);else if(!document.hidden&&!bus)syncTab()},1300);
  }catch(e){
    profile={id:uid(),name:"Ich",tz:"Europe/Berlin"};me=profile.id;storeOK=false;P=makeExample(profile);library=[{...describe(P),sample:true}];warnStorage(e);
  }
  show("initial",false);resetChoice();render();refreshBadges();initApp();startReminders();openIncoming();
}
async function external(data){
  if(!data||data.tab===tabId||!myArea()||!storeOK)return;
  if(data.id==="catalog"||P.id===data.id)await syncTab(true);
  if(data.id==="alerts")indicator();
}
async function syncTab(full=false){
  if(!P||!myArea()||!storeOK||changing)return;
  const target=P.id;
  try{
    if(full)await refreshCatalog();
    const row=projectRow(target);
    if(!row||target!==P.id||!myArea())return;
    if(row.rev>P.rev){
      const next=await docLocal(target);
      if(next&&next.id===P.id&&next.rev>P.rev&&myArea())adopt(next,true);
    }else if(full)drawSide();
  }catch(e){warnStorage(e)}
}
function adopt(next,incoming=false){
  P=next;chosenCards=new Set([...chosenCards].filter(id=>getItem(id)&&!getItem(id).archived));
  if(!obj("boards",pickBoard))resetChoice();
  if(pickSprint!=="*"&&pickSprint!=="flow"&&!obj("sprints",pickSprint))pickSprint="*";
  if(incoming&&localMeet?.host)sendSnapshot();
  if(incoming&&box.open&&editingKey){
    const elem=$("changeWarn");if(elem){elem.hidden=false;elem.textContent="Ein weiterer Stand ist eingegangen. Dein Entwurf bleibt offen. Beim Speichern werden die Felder verglichen."}
  }
  render();refreshBadges();
  if(incoming&&box.open&&box.dataset.view==="item")syncDetails();
  if(box.open&&box.dataset.view==="cardMenu")syncCardMenu();
}
async function saveLocalBatch(id,batch,actor){
  if(!storeOK){const past=P;return {past,next:D.apply(past,batch,actor)}}
  const out=await storage((db,finish,fail)=>{
    const req=db.get(docKey(id));
    req.onsuccess=()=>{
      try{
        const past=req.result;const next=D.apply(past,batch,actor);
        if(next===past)return finish({past,next});
        db.put(past,revKey(id,past.rev));
        if(past.rev>32)db.delete(revKey(id,past.rev-32));
        db.put(next,docKey(id));
        const getC=db.get("catalog");
        getC.onsuccess=()=>{
          const cat=getC.result,h=cat.projects.find(p=>p.id===id);
          if(!h)return fail(Error("Projekt ist nicht mehr verfügbar."));
          Object.assign(h,describe(next));db.put(cat,"catalog");finish({past,next,cat});
        };
      }catch(e){fail(e)}
    };
  },true);
  if(out.cat)setCatalog(out.cat);
  return out;
}
function queueWork(fn){
  const job=uiQueue.then(fn);uiQueue=job.catch(()=>{});return job;
}
function rememberUndo(past,next,batch){
  const undoOps=[];
  if(past.rev===next.rev)return;
  for(const a of D.listKeys.concat(["meta"])){
    const after=D.lists(next,a),before=D.lists(past,a),oldMap=new Map(before.map(c=>[c.id,c]));
    for(const c of after){
      const prev=oldMap.get(c.id);
      if(prev){
        const op=patch(a,c,prev);
        if(Object.keys(op.data).length){if(a==="sprints"&&c.status==="closed")return;undoOps.push(op)}
      }else if(a==="items")undoOps.push(patch(a,c,{archived:true}));
      else if(a==="members")return;
      else undoOps.unshift(drop(a,c));
    }
    for(const c of before)if(!after.some(x=>x.id===c.id))undoOps.unshift(add(a,c));
  }
  if(!undoOps.length||undoOps.length>500)return;
  remembered={project:next.id,version:next.rev,ops:undoOps};show("dismissBanner");show("undo");
  say("infoMsg","Änderung gesichert.");clearTimeout(undoTimeout);undoTimeout=setTimeout(()=>{show("dismissBanner",false);remembered=null},10500);
}
async function commit(steps,options={}){
  const id=P.id,actorId=options.actor||me,batch=options.batch||txRequest(Array.isArray(steps)?steps:[steps]);
  if(!batch.ops.length){if(options.done)options.done();return true}
  if(!writeOK()&&!options.unarchive&&!options.actor)throw Error("Diese Ansicht ist schreibgeschützt oder offline.");
  let out;
  try{
    if(onlineGuest()&&!options.actor)out=await sendBatch(batch);
    else if(gate)out=await cloudBatch(batch);
    else out=await queueWork(async()=>{
      changing=true;try{
        const result=await saveLocalBatch(id,batch,actorId);
        if(myArea()&&P.id===id){
          adopt(result.next,!!options.actor);
          signal(id);
          if(localMeet?.host&&!options.actor)sendSnapshot();
        }
        return result;
      }finally{changing=false}
    });
  }catch(e){
    if(e.conflict&&!options.actor&&!options.strict){
      const {key,current,newValue}=e.conflict;
      const brief=v=>esc(clip(typeof v==="object"?JSON.stringify(v):String(v??"–"),500));
      const answer=await decide("Zwei Fassungen desselben Felds",`<p>Feld „${esc(fieldNames[key]||key)}“ wurde parallel geändert. Die anderen Änderungen bleiben erhalten.</p><div class="well"><b>Aktuell</b><p>${brief(current)}</p></div><div class="well"><b>Dein Entwurf</b><p>${brief(newValue)}</p></div>`,
        [["keep","Entwurf offen lassen"],["saved","Aktuellen Wert verwenden"],["mine","Meinen Wert verwenden","primary"]]);
      if(!answer||answer==="keep")return false;
      const target=batch.ops.find(op=>op.area===e.conflict.area&&op.id===e.conflict.id&&op.op==="set");
      if(!target)throw e;
      if(answer==="mine")target.base[key]=current;else{delete target.data[key];delete target.base[key]}
      return commit(batch.ops,{...options,batch:undefined});
    }
    throw e;
  }
  if(!out||P.id!==id)return false;
  if(!options.actor&&!options.skipUndo&&myArea())rememberUndo(out.past,out.next,batch);
  if(options.done)options.done();return true;
}
async function actSafely(fn){
  try{return await fn()}catch(err){
    const el=$("formIssue");if(el&&box.open){el.textContent=safeError(err);el.scrollIntoView({block:"nearest"})}
    else toast(safeError(err),6200);return false;
  }
}
function decide(title,markup,choices=[["no","Abbrechen"],["yes","Fortfahren","primary"]]){
  return new Promise(resolve=>{
    const dlg=$("decisionBox");if(dlg.open)return resolve("");
    say("decisionTitle",title);html("decisionBody",markup+'<div class="row end">'+choices.map(([v,t,cls])=>'<button type="button" class="'+(cls||"")+'" data-answer="'+esc(v)+'">'+esc(t)+'</button>').join("")+'</div>');
    const done=v=>{dlg.close();html("decisionBody","");dlg.oncancel=null;resolve(v)};
    dlg.oncancel=e=>{e.preventDefault();done("")};
    $("dismissDecision").onclick=()=>done("");
    $$("button[data-answer]",dlg).forEach(b=>b.onclick=()=>done(b.dataset.answer));dlg.showModal();
  });
}
async function askConfirm(title,detail,label="Entfernen",danger=true){
  return await decide(title,"<p>"+esc(detail)+"</p>",[["no","Abbrechen"],["yes",label,danger?"danger":"primary"]])==="yes";
}
function edit(title,content,submit,options={}){
  const viewId=uid();
  modal(title,`<form id="editForm" class="stack">
    <p id="changeWarn" class="notice" hidden></p>${content}
    <p id="formIssue" class="error" role="alert"></p>
    <div class="line footerActions"><div class="row">${options.left||""}</div><div class="row"><button id="leaveEdit" type="button">${options.readonly?"Schließen":"Abbrechen"}</button>
    ${options.readonly?"":'<button class="primary" type="submit" id="commitEdit">'+esc(options.cta||"Sichern")+'</button>'}</div></div></form>`,{
    wide:options.wide,view:options.view||"edit",leave:()=>{editingKey="";options.leave?.()}
  });
  editingKey=viewId;click("leaveEdit",()=>{dismiss();options.cancel?.()});
  on("editForm","submit",async e=>{
    e.preventDefault();const btn=$("commitEdit");if(!btn||btn.disabled||options.readonly)return;
    btn.disabled=true;say("formIssue","");
    try{
      const answer=await actSafely(()=>submit());
      if(answer!==false&&editingKey===viewId){dismiss();options.after?.()}
    }finally{btn.disabled=false}
  });
}
async function changeProject(id,view="board"){
  if(onlineGuest()||gate)return toast("Verlasse zuerst das geteilte Projekt.");
  if(localMeet&&!await askConfirm("Raum verlassen?","Die Online-Sitzung wird vor dem Projektwechsel beendet.","Projekt wechseln",false))return;
  if(localMeet)await endMeeting();
  const next=await docLocal(id);if(!next)throw Error("Projekt fehlt.");
  dismiss();P=D.checked(next);me=profile.id;initialPrefs();resetChoice();route=view;
  remembered=null;show("dismissBanner",false);fileCache.clear();render();refreshBadges();
  $("pageTitle").focus();window.scrollTo(0,0);$("appScroll").scrollTop=0;
}
const fieldNames={title:"Titel",desc:"Beschreibung",criteria:"Kriterien",owners:"Zuständigkeit",col:"Spalte",sprint:"Sprint",due:"Fälligkeit",priority:"Priorität",links:"Links",labels:"Labels",order:"Reihenfolge",edges:"Abhängigkeiten",points:"Punkte",estimate:"Stunden",text:"Text",name:"Name",status:"Status",archived:"Archiv",role:"Rolle",goal:"Ziel",start:"Start",end:"Ende"};
function initStorage(){
  click("dismissInfo",()=>{remembered=null;show("dismissBanner",false)});
  click("undo",()=>actSafely(async()=>{
    const rec=remembered;if(!rec||rec.project!==P.id||rec.version!==P.rev){show("dismissBanner",false);return toast("Es gibt bereits weitere Änderungen. Du findest frühere Stände unter „Sichern und importieren“.")}
    if(await commit(rec.ops,{skipUndo:true,strict:true,unarchive:true})){remembered=null;show("dismissBanner",false);toast(rec.ops.some(x=>x.area==="items"&&x.data?.archived)?"Zurückgenommen. Die Karten findest du im Backlog unter „Archiv“.":"Zurückgenommen.")}
  }));
  click("backup",openBackup);click("downloadRecovery",()=>actSafely(exportBackup));
}
