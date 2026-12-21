import {D,assert,err,uid,random,hash,dayms,member,normalEmail,emailOK} from "./database.mjs";
const views=(ctx,services)=>({project:D.visibleCopy(ctx.p),actor:ctx.actor,services:ctx.actor?services.projectFlags(ctx.p,ctx):{}});
const statusOf=s=>s.status==="pending"&&s.expires<=Date.now()?"expired":s.status;
function requireActive(p,s){
  assert(statusOf(s)==="pending"&&!p.meta.closed,"Einladung abgelaufen oder nicht mehr aktiv.",410);
}
export function projectHandlers(db,env,services){
  const origin=services.origin;
  const output=(a,id)=>views(db.access(a,id,true),services);
  function invitation(a,key,act){
    assert(typeof key==="string"&&key.length===43);
    return db.atomic(()=>{
      const i=db.get("SELECT i.*,a.name FROM invitations i JOIN accounts a ON i.by=a.id WHERE h=?",hash(key));
      assert(i,"Einladung unbekannt.",404);const p=db.doc(i.project);
      const info={by:i.name,title:p.meta.title,role:i.role,expires:i.expires,status:statusOf(i),id:p.id};
      if(!act){
        if(!i.opened&&info.status==="pending")db.run("UPDATE invitations SET opened=? WHERE h=?",Date.now(),i.h);
        return info;
      }
      requireActive(p,i);
      const inviter=db.get("SELECT r.actor FROM roster r JOIN accounts a ON r.user=a.id WHERE r.user=? AND r.project=? AND a.removal=0",i.by,p.id);
      assert(inviter&&D.access[member(p,inviter.actor)?.role]>=(i.role==="admin"?3:2),"Diese Einladung ist nicht mehr autorisiert.",410);
      if(act==="decline"){db.run("UPDATE invitations SET status='declined' WHERE h=?",i.h);return {status:"declined"}}
      assert(act==="accept"&&a?.kind==="session","Bitte zuerst anmelden.",401);
      const rel=db.get("SELECT * FROM roster WHERE user=? AND project=?",a.id,p.id);
      if(!rel||!member(p,rel.actor)){
        const owner=p.members.find(m=>m.role==="owner"),other=rel&&D.get(p,"members",rel.actor);
        const actor=other?.id||uid(),name=a.name+(p.members.some(m=>m.name===a.name&&!m.archived)?" · "+actor.slice(0,5):"");
        const op=other?D.change("members",other,{name,archived:false,role:i.role}):D.insert("members",{id:actor,name,role:i.role,tone:"blue",archived:false});
        const next=D.apply(p,{id:uid(),ops:[op]},owner.id);db.store(p,next);
        db.run("INSERT OR REPLACE INTO roster VALUES(?,?,?)",a.id,p.id,actor);
      }
      db.orgs.checkSeats(db.orgs.folder(p.id).org);
      db.run("UPDATE invitations SET status='accepted' WHERE h=?",i.h);
      return {id:p.id,status:"accepted"};
    });
  }
  async function createInvitation(a,p,rank,b){
    assert(rank>=2&&!p.meta.closed,"Projektverwaltung erforderlich.",403);
    if(b.revoke){
      db.run("UPDATE invitations SET status='revoked' WHERE id=? AND project=? AND status='pending'",b.revoke,p.id);return {ok:true};
    }
    const address=normalEmail(b.email);
    assert(!address||emailOK(address),"Adresse prüfen.");
    assert(["editor","viewer"].includes(b.role)||rank===3&&b.role==="admin","Rolle nicht freigegeben.",403);
    const count=db.get("SELECT count(*) AS n FROM invitations WHERE by=? AND created>?",a.id,Date.now()-dayms);
    assert(count.n<100,"Tageslimit der Einladungen erreicht.",429);
    if(b.send)assert(address&&services.mail&&a.verified,"Absender bestätigen und Maildienst einrichten.",403);
    const value=random(),now=Date.now(),id=uid();
    db.run("INSERT INTO invitations VALUES(?,?,?,?,?,?,?,?,?,?)",hash(value),id,p.id,a.id,b.role,address,now,0,now+30*dayms,"pending");
    const link=origin+"/#einladung="+value;
    if(b.send){
      try{await services.mail([address],"scrumpro · Einladung",a.name+" lädt dich zu „"+p.meta.title+"“ ein.\n\n"+link+"\n\nDer persönliche Link ist 30 Tage gültig. Du kannst direkt ablehnen. Bitte nicht weitergeben.")}
      catch(e){db.run("UPDATE invitations SET status='revoked' WHERE id=?",id);throw e}
    }
    return {link,id,sent:!!b.send};
  }
  function cloneDoc(a,p,files){
    const owner=p.members.find(t=>t.role==="owner"&&!t.archived);
    assert(owner);owner.name=a.name;
    p.id=p.meta.id=uid();p.meta.closed=false;
    const valid=D.checked(p);
    assert(valid.files.every(f=>files.has(f.digest)&&files.get(f.digest).length===f.size),"Anhänge unvollständig.");
    db.atomic(()=>{
      db.store(null,p);db.run("INSERT INTO roster VALUES(?,?,?)",a.id,p.id,owner.id);
      db.orgs.attach(a,p);
      for(const [h,bytes] of files)db.stageFile(p.id,h,bytes,a.id);
    });
    return output(a,p.id);
  }
  function assignOwner(a,ctx,target){
    assert(ctx.rank===3&&!ctx.p.meta.closed&&target!==ctx.actor,"Aktive Leitung erforderlich.",403);
    const p=ctx.p,who=member(p,target);
    const account=db.get("SELECT r.user FROM roster r JOIN accounts a ON r.user=a.id WHERE r.project=? AND r.actor=? AND a.removal=0",p.id,target);
    assert(who&&account,"Aktives Benutzerkonto als Ziel wählen.");
    const next=structuredClone(p);
    member(next,target).role="owner";member(next,ctx.actor).role="admin";next.rev++;next.changed=Date.now();
    next.history.unshift({id:uid(),target:p.id,area:"meta",summary:"Leitung übertragen · "+who.name,by:ctx.actor,name:a.name,at:next.changed,rev:next.rev});
    db.atomic(()=>{
      db.run("DELETE FROM grants WHERE project=? AND actor=?",p.id,target);
      db.store(p,D.checked(next));db.orgs.changeOwner(next,account.user);
      db.run("DELETE FROM notices WHERE project=? AND kind='activity'",p.id);
      db.run("UPDATE invitations SET status='revoked' WHERE project=? AND status='pending'",p.id);
    });
    return output(a,p.id);
  }
  return async function projectRoute({path,b,a,method,url}){
    if(path==="invitation")return invitation(a,b.key,b.action);
    if(path==="projects"&&method==="GET"){assert(a,"Anmeldung erforderlich.",401);return db.projects(a)}
    if(path==="projects"&&method==="POST"){
      assert(a?.kind==="session","Anmeldung nötig.",401);
      const p=D.checked(b.project);
      const files=new Map();
      for(const f of p.files)if(!files.has(f.digest)){
        const data=b.files?.[f.digest];assert(typeof data==="string","Ein Anhang fehlt.");
        const bytes=Buffer.from(data,"base64");assert(hash(bytes)===f.digest,"Dateiprüfung fehlgeschlagen.");
        files.set(f.digest,bytes);
      }
      return cloneDoc(a,p,files);
    }
    const [,id,kind,name]=path.split("/");
    assert(D.idOk(id),"Projekt nicht gefunden.",404);
    const canRead=method==="GET"&&(!kind||kind==="files");
    const ctx=db.access(a,id,canRead),{rank,actor,p,write}=ctx;
    if(!kind&&method==="GET"){
      if(Number(url.searchParams.get("since"))===p.rev&&url.searchParams.get("who")===actor)return {unchanged:true,rev:p.rev};
      return output(a,id);
    }
    if(kind==="files"){
      assert(/^[a-f0-9]{64}$/.test(name||""));
      if(method==="GET"){
        assert(p.files.some(f=>f.digest===name),"Nicht im Projekt enthalten.",404);
        const raw=db.get("SELECT data FROM files WHERE h=? AND project=?",name,id);
        assert(raw,"Datei fehlt.",404);return Buffer.from(raw.data);
      }
      assert(write&&a.kind==="session"&&method==="POST"&&!p.meta.closed,"Keine Uploadrechte.",403);
      assert(Buffer.isBuffer(b)&&b.length<=16e6&&b.length&&hash(b)===name,"Daten stimmen nicht überein.");
      db.atomic(()=>db.stageFile(id,name,b,a.id));
      return {id:name,bytes:b.length};
    }
    assert(a,"Anmeldung erforderlich.",401);
    if(kind==="batch"&&method==="POST"&&a.kind==="session"){
      const next=db.apply(a,id,b);
      return {project:D.visibleCopy(next),actor};
    }
    if(kind==="template"&&method==="POST"){
      assert(p.meta.template&&(a.kind==="session"||a.scope==="write"),"Vorlage nicht freigegeben.",403);
      const generated=D.fromTemplate(p,{id:uid(),name:a.name},D.str(b.title,100),D.str(b.code,10),D.iso(b.start)?b.start:D.localDay());
      const files=new Map(generated.files.map(f=>[f.digest,db.get("SELECT data FROM files WHERE h=? AND project=?",f.digest,id)?.data]));
      if(a.kind==="token"){
        assert(rank===3&&a.scope==="write","Vorlagenkopien per API erfordern die Projektleitung.",403);
        const copy=cloneDoc({...a,kind:"session"},generated,files).project;
        return {id:copy.id,title:copy.meta.title,revision:copy.rev};
      }
      return cloneDoc(a,generated,files);
    }
    assert(a.kind==="session","Kontositzung erforderlich.",403);
    if(kind==="invitations"){
      assert(rank>=2,"Projektverwaltung erforderlich.",403);
      if(method==="POST")return createInvitation(a,p,rank,b);
      return db.all("SELECT id,role,address,created,opened,expires,status FROM invitations WHERE project=? ORDER BY created DESC",id).map(s=>({...s,status:statusOf(s)}));
    }
    if(["users","archive"].includes(kind))assert(rank>=2,"Projektverwaltung erforderlich.",403);
    if(kind==="users")return db.all("SELECT actor FROM roster WHERE project=?",id);
    if(kind==="owner"&&method==="POST")return assignOwner(a,ctx,b.actor);
    if(kind==="archive"){
      if(method==="GET")return db.all("SELECT rev FROM archive WHERE project=? ORDER BY rev DESC",id);
      const row=db.get("SELECT doc FROM archive WHERE project=? AND rev=?",id,b.rev);assert(row,"Version nicht gefunden.",404);
      const past=JSON.parse(row.doc);past.meta.visibility="private";past.meta.title=D.str(past.meta.title+" · "+past.rev,100);
      return cloneDoc(a,past,new Map(past.files.map(f=>[f.digest,db.get("SELECT data FROM files WHERE h=? AND project=?",f.digest,id)?.data])));
    }
    if(kind==="reminders"){
      if(method==="GET")return db.all("SELECT item,at,note FROM reminders WHERE project=? AND user=?",id,a.id);
      assert(D.get(p,"items",b.item)&&Number.isSafeInteger(b.at));
      assert(!b.at||b.at>Date.now()&&b.at<8.64e15&&D.txt(b.note||"",400));
      if(b.at)db.run("INSERT OR REPLACE INTO reminders VALUES(?,?,?,?,?)",a.id,id,b.item,b.at,b.note||"");
      else db.run("DELETE FROM reminders WHERE user=? AND project=? AND item=?",a.id,id,b.item);
      return {ok:true};
    }
    if(method==="POST")return services.service(a,id,kind,b);
    throw err(404,"Projektaktion nicht bekannt.");
  };
}
