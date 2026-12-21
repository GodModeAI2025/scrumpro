import {DatabaseSync} from "node:sqlite";
import {createHash,randomBytes,scrypt,timingSafeEqual} from "node:crypto";
import {promisify} from "node:util";
import {mkdirSync} from "node:fs";
import {dirname} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url);
export const D=require("../src/core.js");
export const cmds=require("../src/commands.js")(D);
export const uid=D.uuid;
export const err=(status,message,extra={})=>Object.assign(Error(message),{status,...extra});
export function assert(test,message="Nicht verfügbar.",status=400){if(!test)throw err(status,message)}
export const dayms=86400000;
export const random=()=>randomBytes(32).toString("base64url");
export const hash=s=>createHash("sha256").update(s).digest("hex");
export const normalEmail=email=>String(email||"").trim().toLowerCase();
export const emailOK=e=>typeof e==="string"&&e.length<236&&/^[^\s<>@,;:]+@[a-z\d.-]+\.[a-z\d-]+$/i.test(e);
export const coalesce=v=>typeof v==="string"?v:"";
export const actorOf=(p,actor)=>D.get(p,"members",actor);
export const admin=(p,actor)=>D.access[actorOf(p,actor)?.role]>=2;
export const member=(p,actor)=>{const a=actorOf(p,actor);return a&&!a.archived&&a};
const kdf=promisify(scrypt);
export async function makePassword(value,salt=random()){
  assert(typeof value==="string"&&value.length>=12&&value.length<=512,"12 bis 512 Zeichen für das Passwort verwenden.");
  const k=await kdf(value,salt,64,{N:131072,r:8,p:1,maxmem:160*1024*1024});
  return salt+"."+k.toString("hex");
}
export async function samePassword(value,pass){
  const [salt,key]=String(pass||"").split(".");
  const result=await makePassword(value,salt||random());
  return key?.length===128&&timingSafeEqual(Buffer.from(key,"hex"),Buffer.from(result.split(".")[1],"hex"));
}
export function openDB(path,maxBytes=250000000){
  assert(Number.isSafeInteger(maxBytes)&&maxBytes>0,"PROJECT_BYTES gibt die Maximalgröße aller Anhänge eines Projekts in Bytes an.");
  if(path!==":memory:")mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
    pass TEXT, identity TEXT UNIQUE, verified INTEGER DEFAULT 0, created INTEGER, removal INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY, user TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    expires INTEGER, created INTEGER, kind TEXT, project TEXT, scope TEXT, name TEXT, last INTEGER);
  CREATE TABLE IF NOT EXISTS proofs(h TEXT PRIMARY KEY,user TEXT REFERENCES accounts(id) ON DELETE CASCADE,
    kind TEXT, expires INTEGER, data TEXT);
  CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,rev INTEGER, doc TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS archive(project TEXT,rev INTEGER,doc TEXT NOT NULL,PRIMARY KEY(project,rev));
  CREATE TABLE IF NOT EXISTS roster(user TEXT REFERENCES accounts(id) ON DELETE CASCADE,project TEXT,actor TEXT,PRIMARY KEY(user,project),UNIQUE(project,actor));
  CREATE TABLE IF NOT EXISTS invitations(h TEXT PRIMARY KEY,id TEXT UNIQUE,project TEXT,by TEXT,role TEXT,address TEXT,created INTEGER,opened INTEGER,expires INTEGER,status TEXT);
  CREATE TABLE IF NOT EXISTS files(project TEXT,h TEXT,data BLOB,at INTEGER,owner TEXT,PRIMARY KEY(project,h));
  CREATE TABLE IF NOT EXISTS fileclaims(project TEXT,h TEXT,user TEXT REFERENCES accounts(id) ON DELETE CASCADE, at INTEGER,PRIMARY KEY(project,h,user));
  CREATE TABLE IF NOT EXISTS reminders(user TEXT REFERENCES accounts(id) ON DELETE CASCADE, project TEXT,item TEXT,at INTEGER,note TEXT DEFAULT '',PRIMARY KEY(user,project,item));
  CREATE TABLE IF NOT EXISTS usages(project TEXT,actor TEXT,at INTEGER,model TEXT,tokens INTEGER,state TEXT,id TEXT PRIMARY KEY);
  CREATE TABLE IF NOT EXISTS notices(project TEXT,user TEXT,slack TEXT,kind TEXT,target TEXT,last INTEGER,PRIMARY KEY(project,user,kind));
  CREATE TABLE IF NOT EXISTS receipts(id TEXT PRIMARY KEY,at INTEGER);
  CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
  CREATE INDEX IF NOT EXISTS usage_month ON usages(project,at);
  CREATE INDEX IF NOT EXISTS invitation_members ON invitations(project,status);`);
  if(!db.prepare("PRAGMA table_info(reminders)").all().some(v=>v.name==="note"))db.exec("ALTER TABLE reminders ADD COLUMN note TEXT DEFAULT '';");
  const all=(sql,...args)=>db.prepare(sql).all(...args);
  const get=(sql,...args)=>db.prepare(sql).get(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  let outbound=null;
  function atomic(fn){
    db.exec("BEGIN IMMEDIATE");
    outbound=[];
    try{
      const res=fn();db.exec("COMMIT");
      for(const dispatch of outbound)queueMicrotask(dispatch);
      return res;
    }catch(e){db.exec("ROLLBACK");throw e}finally{outbound=null}
  }
  const doc=id=>{
    const row=get("SELECT doc FROM projects WHERE id=?",id);
    assert(row,"Projekt nicht gefunden.",404);return JSON.parse(row.doc);
  };
  function access(account,id,publicOK=false){
    if(account?.kind==="token")assert(D.idOk(id)&&account.project.split(",").includes(id),"Projekt nicht freigegeben.",403);
    const p=doc(id),actor=account&&get("SELECT actor FROM roster WHERE user=? AND project=?",account.id,id)?.actor;
    const person=actor&&member(p,actor);
    if(!person&&publicOK&&p.meta.visibility==="public")return {p,actor:"",rank:0,write:false};
    assert(person,"Kein Projektzugang.",403);
    const rank=D.access[person.role];
    return {p,actor,rank,write:rank>=1&&(account.kind!=="token"||account.scope==="write")};
  }
  function projects(account){
    return all("SELECT p.doc AS doc,r.actor FROM roster r JOIN projects p ON p.id=r.project WHERE r.user=?",account.id)
      .map(row=>({p:JSON.parse(row.doc),actor:row.actor})).filter(({p,actor})=>member(p,actor)&&(account.kind!=="token"||account.project.split(",").includes(p.id)))
      .map(({p,actor})=>({id:p.id,title:p.meta.title,revision:p.rev,code:p.meta.code,role:member(p,actor).role,actor,changed:p.changed,closed:p.meta.closed}));
  }
  const events=new Set();
  function store(old,p){
    if(old===p)return;
    const text=JSON.stringify(p);
    assert(Buffer.byteLength(text)<18e6,"Projekt ist größer als 18 MB. Dokumente oder Verlaufsdaten prüfen.",413);
    if(old){
      assert(get("SELECT rev FROM projects WHERE id=?",old.id)?.rev===old.rev,"Stand geändert. Bitte neu laden.",409);
      run("INSERT OR REPLACE INTO archive VALUES(?,?,?)",p.id,old.rev,JSON.stringify(old));
      run("DELETE FROM archive WHERE project=? AND rev<=?",p.id,p.rev-33);
    }
    run("INSERT OR REPLACE INTO projects VALUES(?,?,?)",p.id,p.rev,text);
    const dispatch=()=>{for(const event of events)event(p,old)};
    if(outbound)outbound.push(dispatch);else queueMicrotask(dispatch);
  }
  function stageFile(id,h,bytes,user){
    const used=get("SELECT coalesce(sum(length(data)),0) AS n FROM files WHERE project=? AND h<>?",id,h);
    assert(used.n+bytes.length<=maxBytes,"Dateikontingent überschritten.",413);
    const now=Date.now();
    run("INSERT INTO files VALUES(?,?,?,?,?) ON CONFLICT(project,h) DO UPDATE SET at=excluded.at",id,h,bytes,now,user);
    run("INSERT OR REPLACE INTO fileclaims VALUES(?,?,?,?)",id,h,user,now);
  }
  function assertFiles(p,user,steps){
    for(const op of steps){
      if(op.area==="files"&&op.op==="add"){
        const h=op.data?.digest;
        assert(typeof h==="string"&&get("SELECT 1 FROM files f JOIN fileclaims c USING(project,h) WHERE f.project=? AND f.h=? AND c.user=? AND length(f.data)=?",p.id,h,user,op.data?.size||0),"Datei fehlt.");
      }
      if(op.area==="files"&&op.op==="set")assert(Object.keys(op.data||{}).every(k=>k==="summary"),"Dateiänderung nicht erlaubt.");
    }
  }
  function apply(account,id,batch,expected,file){
    return atomic(()=>{
      const {p,actor,write,rank}=access(account,id);
      assert(write,"Keine Schreibrechte.",403);
      assert(!expected||p.rev===expected,"Revision nicht mehr aktuell.",409);
      assert(Array.isArray(batch.ops)&&batch.ops.length<=3000);
      if(file)stageFile(id,file.digest,file.bytes,account.id);
      assertFiles(p,account.id,batch.ops);
      for(const op of batch.ops){
        if(op.area==="meta"&&op.data?.visibility!==undefined)assert(rank===3,"Nur die Leitung darf veröffentlichen.",403);
        if(op.area==="members"&&(op.data?.archived!==undefined||op.data?.role!==undefined))assert(!get("SELECT 1 FROM grants WHERE actor=? AND project=?",op.id,p.id),"Die Rolle stammt aus einer Organisation oder einem Arbeitsbereich.",403);
        if(op.area==="members"&&op.data?.archived)assert(!member(p,op.id)||member(p,op.id).role!=="owner","Leitung ist geschützt.");
        if(account.kind==="token")assert(!["meta","members","rules","repos"].includes(op.area),"API-Token ist für die Planung begrenzt.",403);
      }
      let next;
      try{next=D.apply(p,batch,actor)}
      catch(e){throw err(e.conflict?409:400,e.message,{conflict:e.conflict})}
      store(p,next);
      if(batch.ops.some(o=>o.area==="members"||o.area==="meta")){
        const org=api.orgs?.folder(id)?.org;if(org)api.orgs.checkSeats(org);
      }
      return next;
    });
  }
  function token(user,kind="session",options={}){
    const value=(kind==="token"?"sp_":"")+random(),now=Date.now();
    const record={h:hash(value),expires:now+(options.days||7)*dayms};
    run("INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?,?)",record.h,user,record.expires,now,kind,options.project||"",options.scope||"",options.name||"",0);
    return {value,...record};
  }
  function authenticate(raw,kind){
    if(!raw||typeof raw!=="string"||raw.length>100)return;
    const h=hash(raw);
    const a=get("SELECT a.id,a.email,a.name,a.verified,a.removal,s.kind,s.project,s.scope,s.h,s.created FROM accounts a JOIN sessions s ON a.id=s.user WHERE s.h=? AND s.kind=? AND s.expires>?",h,kind,Date.now());
    if(!a||a.removal)return;
    run("UPDATE sessions SET last=? WHERE h=?",Date.now(),h);return a;
  }
  function removeDue(){
    const now=Date.now();
    atomic(()=>{
      if(get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='oauth_codes'"))run("DELETE FROM oauth_codes WHERE expires<?",now);
      for(const row of all("SELECT * FROM accounts WHERE removal>0 AND removal<=?",now)){
        for(const entry of all("SELECT project,actor FROM roster WHERE user=?",row.id)){
          const p=doc(entry.project),next=structuredClone(p),m=actorOf(next,entry.actor);
          if(!m||m.role==="owner")continue;
          m.name="Früheres Mitglied";m.archived=true;
          for(const h of next.history)if(h.by===m.id)h.name=m.name;
          next.rev++;next.changed=now;store(p,next);
          run("DELETE FROM archive WHERE project=?",p.id);
        }
        run("DELETE FROM invitations WHERE by=? OR address=?",row.id,row.email);
        run("DELETE FROM notices WHERE user=?",row.id);
        run("DELETE FROM accounts WHERE id=?",row.id);
      }
      for(const name of ["proofs","sessions"])run("DELETE FROM "+name+" WHERE expires<?",now);
      run("DELETE FROM receipts WHERE at<?",now-dayms);
      run("DELETE FROM fileclaims WHERE at<?",now-dayms);
      // Keep every binary referenced by the live document or a restorable revision.
      run(`DELETE FROM files AS f WHERE f.at<? AND NOT EXISTS
        (SELECT 1 FROM projects p,json_each(p.doc,'$.files') part WHERE p.id=f.project AND json_extract(part.value,'$.digest')=f.h)
        AND NOT EXISTS (SELECT 1 FROM archive a,json_each(a.doc,'$.files') part WHERE a.project=f.project AND json_extract(part.value,'$.digest')=f.h)`,now-dayms);
    });
  }
  function tools(account,id,revision){
    const ctx=id?access(account,id):{};
    const {p,actor}=ctx,write=account.scope==="write"&&(!id||!!ctx.write);
    const save=(ops,file)=>{
      const next=apply(account,id,{id:uid(),ops},revision,file);
      return {id:next.id,revision:next.rev,targets:ops.map(o=>o.id)};
    };
    return {...ctx,projects:projects(account),write,commit:save,
      readFile:f=>{
        const row=get("SELECT data FROM files WHERE project=? AND h=?",id,f.digest);
        assert(row,"Anhang fehlt.",404);return Buffer.from(row.data).toString("base64");
      },
      attach:(c,name,text)=>{
        const bytes=Buffer.from(text),digest=hash(bytes);
        assert(bytes.length>0&&bytes.length<=80000&&D.txt(name,220,true),"Textdatei bis 80 kB erwartet.");
        return save([D.insert("files",{title:name,item:c.id,digest,mime:"text/plain",size:bytes.length,parts:[],summary:"",content:text})],{digest,bytes});
      },
      reminders:()=>all("SELECT item,at,note FROM reminders WHERE project=? AND user=?",id,account.id),
      remind:(item,at,note="")=>{
        assert(!at||at>Date.now()&&at<8.64e15&&D.txt(note,400),"Zeit oder Notiz prüfen.");
        if(at)run("INSERT OR REPLACE INTO reminders VALUES(?,?,?,?,?)",account.id,id,item,at,note);
        else run("DELETE FROM reminders WHERE project=? AND item=? AND user=?",id,item,account.id);
        return {item,at};
      }};
  }
  const api={all,get,run,doc,atomic,access,projects,store,events,apply,token,stageFile,authenticate,removeDue,tools,setup:sql=>db.exec(sql),close:()=>db.close()};
  return api;
}
