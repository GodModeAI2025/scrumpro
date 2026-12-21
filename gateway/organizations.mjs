// Organisationsrechte und Projektrollen werden getrennt verwaltet.
// Ein Bereich kann Rechte hinzufügen, aber niemals eine direkte Rolle entfernen.
import {D,assert,err,uid,random,hash,dayms,normalEmail,emailOK,member} from "./database.mjs";
const roles=["admin","people","billing","member"];
const monthKey=()=>new Date().toISOString().slice(0,7);
const number=(x,max=1000000)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
const parse=(s,backup)=>{try{return JSON.parse(s)||backup}catch{return backup}};
const untilSix=t=>{const d=new Date(t);d.setUTCMonth(d.getUTCMonth()+6);return d.getTime()};
const active=t=>t&&t>Date.now();
export function createOrganizations(db,env,services){
  const cfg=parse(env.ORG_LIMITS,{}),domains=parse(env.ORG_DOMAINS,{}),academic=(env.EDUCATION_DOMAINS||"").toLowerCase().split(",").filter(Boolean);
  const {get,all,run,atomic}=db;
  db.setup(`CREATE TABLE IF NOT EXISTS orgs(id TEXT PRIMARY KEY, title TEXT NOT NULL, personal TEXT UNIQUE REFERENCES accounts(id) ON DELETE CASCADE,
    config TEXT NOT NULL,created INTEGER);
    CREATE TABLE IF NOT EXISTS colleagues(org TEXT REFERENCES orgs(id) ON DELETE CASCADE, user TEXT REFERENCES accounts(id) ON DELETE CASCADE, role TEXT,PRIMARY KEY(org,user));
    CREATE TABLE IF NOT EXISTS spaces(id TEXT PRIMARY KEY,org TEXT REFERENCES orgs(id) ON DELETE CASCADE, title TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS placement(project TEXT PRIMARY KEY,space TEXT REFERENCES spaces(id) ON DELETE CASCADE);
    CREATE TABLE IF NOT EXISTS accessRules(space TEXT REFERENCES spaces(id) ON DELETE CASCADE,user TEXT REFERENCES accounts(id) ON DELETE CASCADE,role TEXT, PRIMARY KEY(space,user));
    CREATE TABLE IF NOT EXISTS grants(project TEXT,user TEXT REFERENCES accounts(id) ON DELETE CASCADE,actor TEXT,previous TEXT, PRIMARY KEY(project,user));
    CREATE TABLE IF NOT EXISTS passes(h TEXT PRIMARY KEY,id TEXT UNIQUE,org TEXT REFERENCES orgs(id) ON DELETE CASCADE,byUser TEXT REFERENCES accounts(id) ON DELETE CASCADE,address TEXT,created INTEGER,opened INTEGER,expires INTEGER,status TEXT);
    CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,org TEXT REFERENCES orgs(id) ON DELETE CASCADE, byUser TEXT REFERENCES accounts(id) ON DELETE CASCADE,at INTEGER,kind TEXT,amount INTEGER,note TEXT);
    CREATE TABLE IF NOT EXISTS education(org TEXT PRIMARY KEY REFERENCES orgs(id) ON DELETE CASCADE,user TEXT REFERENCES accounts(id) ON DELETE CASCADE,expires INTEGER);
    CREATE INDEX IF NOT EXISTS grants_actor ON grants(project,actor);
    CREATE INDEX IF NOT EXISTS orgs_user ON colleagues(user);`);
  function fresh(a,title,personal=false){
    const id=uid(),space=uid();
    assert(D.txt(title,90,true),"Name der Organisation fehlt.");
    run("INSERT INTO orgs VALUES(?,?,?,?,?)",id,title.trim(),personal?a.id:null,"{}",Date.now());
    run("INSERT INTO colleagues VALUES(?,?,'admin')",id,a.id);
    run("INSERT INTO spaces VALUES(?,?,?)",space,id,"Projekte");
    return id;
  }
  function personal(a){
    return get("SELECT id FROM orgs WHERE personal=?",a.id)?.id||fresh(a,"Persönlich",true);
  }
  function home(a){
    const id=personal(a);
    return get("SELECT id FROM spaces WHERE org=? ORDER BY rowid LIMIT 1",id).id;
  }
  function folder(project){
    return get("SELECT s.* FROM spaces s JOIN placement p ON p.space=s.id WHERE p.project=?",project);
  }
  function participants(id){
    return all("SELECT u.id,u.name,c.role FROM accounts u JOIN colleagues c ON u.id=c.user WHERE c.org=? AND u.removal=0 ORDER BY u.name",id);
  }
  function roster(space){
    return all("SELECT c.id,c.name,r.role FROM accessRules r JOIN accounts c ON r.user=c.id WHERE r.space=? AND c.removal=0",space.id);
  }
  function led(a,id,okRoles=["admin"]){
    const org=get("SELECT o.*,c.role FROM orgs o JOIN colleagues c ON o.id=c.org WHERE o.id=? AND c.user=?",id,a.id);
    assert(org&&okRoles.includes(org.role),"Keine Berechtigung für diese Organisation.",403);
    return org;
  }
  function eachProject(org){
    return all("SELECT p.project AS id FROM placement p JOIN spaces s ON s.id=p.space WHERE s.org=?",org);
  }
  function quota(org){
    const billing=cfg[org]||{};
    const cap=(Number(env.AI_CALLS_PER_USER)||40);
    const college=get("SELECT expires FROM education WHERE org=? AND expires>?",org,Date.now());
    const month=monthKey(),from=Date.parse(month+"-01T00:00:00Z");
    const users=new Set(),details=[],logs=new Map();
    for(const {id} of eachProject(org)){
      const p=db.doc(id);
      for(const row of all("SELECT user,actor FROM roster WHERE project=?",id)){
        const m=member(p,row.actor);
        if(m&&m.role!=="viewer"&&!p.meta.closed)users.add(row.user);
      }
      const totals=get("SELECT count(*) AS calls, coalesce(sum(tokens),0) AS tokens FROM usages WHERE project=? AND at>=? AND state!='failed'",id,from);
      for(const row of all("SELECT actor,model,count(*) as calls,sum(tokens) as tokens FROM usages WHERE project=? AND at>=? AND state!='failed' GROUP BY actor, model",id,from)){
        const who=get("SELECT user FROM roster WHERE project=? AND actor=?",id,row.actor)?.user;
        const key=(who||"ehemalig")+"|"+row.model;
        const cur=logs.get(key)||{model:row.model,calls:0,tokens:0,name:who?get("SELECT name FROM accounts WHERE id=?",who)?.name:"Früheres Mitglied"};
        cur.calls+=row.calls;cur.tokens+=row.tokens;logs.set(key,cur);
      }
      details.push({id,...totals});
    }
    const seats=users.size,per=college?150:number(billing.perUser)?billing.perUser:cap;
    const standard=college?Math.min(1500,seats*per):Math.min(number(billing.cap)?billing.cap:Number.MAX_SAFE_INTEGER,seats*per);
    const bonus=number(billing.extra?.[month])?billing.extra[month]:0;
    const used=details.reduce((n,r)=>n+r.calls,0),cents=college?0:number(billing.seatCents)?billing.seatCents:0;
    const receipts=Array.isArray(billing.receipts)?billing.receipts.flatMap(r=>D.txt(r.id,80,true)&&number(r.cents,1e10)&&D.iso(r.date)?[{id:r.id,cents:r.cents,date:r.date,url:D.safeURL(r.url)}]:[]):[];
    return {period:month,plan:college?"Bildung":D.str(billing.plan,40)||"Eigenbetrieb",until:college?.expires||0,
      members:Array.from(logs.values()),seats,per,used,allowed:standard+bonus,bonus,cents,receipts,portal:D.safeURL(billing.portal),
      max:number(billing.seats)?billing.seats:0,support:D.safeURL(billing.support)};
  }
  function checkSeats(id){
    if(!cfg[id]?.seats)return;
    const q=quota(id);assert(!q.max||q.seats<=q.max,"Das konfigurierte Mitgliederlimit ist erreicht.",409);
  }
  function summary(a,o){
    const billing=["admin","billing"].includes(o.role),people=["admin","people"].includes(o.role),config=parse(o.config,{});
    const members=participants(o.id),access=o.role==="admin";
    const projects=db.projects(a);
    const spaces=all("SELECT * FROM spaces WHERE org=? ORDER BY title",o.id).map(s=>{
      const list=all("SELECT project FROM placement WHERE space=?",s.id).map(r=>projects.find(p=>p.id===r.project)).filter(Boolean);
      return {...s,projects:list,users:people?roster(s):[]};
    });
    const passList=people?all("SELECT id,address,created,opened,expires,status FROM passes WHERE org=? ORDER BY created DESC",o.id).map(r=>r.status==="pending"&&!active(r.expires)?{...r,status:"expired"}:r):[];
    return {id:o.id,title:o.title,personal:!!o.personal,role:o.role,billing,people,access,spaces,count:members.length,config:billing||access?config:{},
      members:people?members:[],passes:passList,domain:Object.keys(domains).find(k=>domains[k]===o.id)||"",
      budget:billing?quota(o.id):null,requests:billing?all("SELECT id,kind,amount,note,at FROM requests WHERE org=? ORDER BY at DESC LIMIT 50",o.id):[]};
  }
  function acl(space){
    const m=new Map();
    for(const v of roster(space))m.set(v.id,v);
    for(const u of participants(space.org))if(u.role==="admin")m.set(u.id,{...u,role:"admin"});
    return m;
  }
  // Existing named roles remain effective after a move. Implicit seats are removed.
  function diff(p,space,preview=true){
    const grants=acl(space),friends=all("SELECT * FROM roster WHERE project=?",p.id);
    const inherited=all("SELECT * FROM grants WHERE project=?",p.id),delta=[];
    const keys=new Set([...grants.keys(),...inherited.map(v=>v.user)]);
    for(const user of keys){
      const inheritedRow=inherited.find(r=>r.user===user);
      const prior=friends.find(v=>v.user===user),person=prior&&D.get(p,"members",prior.actor);
      const direct=inheritedRow?inheritedRow.previous:person&&!person.archived?person.role:"";
      const auto=grants.get(user)?.role;
      const rank=auto&&D.access[auto]>(D.access[direct]??-1)?auto:direct;
      const now=person&&!person.archived?person.role:"";
      if(rank===now&&!!inheritedRow===(rank!==direct))continue;
      const name=get("SELECT name FROM accounts WHERE id=?",user)?.name||"Ehemalig";
      delta.push({user,actor:prior?.actor||"",name,direct,from:now,to:rank});
    }
    return delta;
  }
  function grant(p,space,a){
    const changes=diff(p,space);
    if(!changes.length)return;
    const owner=p.members.find(m=>m.role==="owner"&&!m.archived);
    const ops=[];
    for(const v of changes){
      const previous=v.actor&&D.get(p,"members",v.actor),id=v.actor||uid();
      if(previous)ops.push(D.change("members",previous,{role:v.to||"viewer",archived:!v.to}));
      else{
        const name=v.name+(p.members.some(m=>m.name===v.name)?" · "+id.slice(0,4):"");
        ops.push(D.insert("members",{id,name,role:v.to,archived:false,tone:"indigo"}));
        run("INSERT INTO roster VALUES(?,?,?)",v.user,p.id,id);
      }
      if(v.direct!==v.to)run("INSERT OR REPLACE INTO grants VALUES(?,?,?,?)",p.id,v.user,id,v.direct);
      else run("DELETE FROM grants WHERE project=? AND user=?",p.id,v.user);
    }
    const work=structuredClone(p);work.meta.closed=false;
    const next=D.apply(work,{id:uid(),ops},owner.id);next.meta.closed=p.meta.closed;
    for(const h of next.history.filter(t=>t.rev===next.rev)){
      h.name=a.name;h.by=a.id;h.summary="Arbeitsbereich · "+h.summary;
    }
    db.store(p,next);
  }
  function reconcile(org,a){
    for(const {id} of eachProject(org))grant(db.doc(id),folder(id),a);
    checkSeats(org);
  }
  function join(a,org){
    assert(!get("SELECT personal FROM orgs WHERE id=?",org)?.personal,"Persönlicher Bereich.");
    run("INSERT OR IGNORE INTO colleagues VALUES(?,?,'member')",org,a.id);
  }
  function list(a){
    const privateId=atomic(()=>personal(a));
    const own=all("SELECT o.*,c.role FROM orgs o JOIN colleagues c ON o.id=c.org WHERE c.user=? ORDER BY o.personal IS NULL, o.title",a.id);
    const domain=a.email.split("@")[1],id=a.verified&&domains[domain],option=id&&!own.some(o=>o.id===id)&&get("SELECT id,title FROM orgs WHERE id=? AND personal IS NULL",id);
    return {privateId,match:option||null,orgs:own.map(o=>summary(a,o)),edu:!!a.verified&&academic.includes(domain)&&active(untilSix(a.verified))};
  }
  function requireSuccessor(org,user){
    for(const {id} of eachProject(org)){
      const actor=get("SELECT actor FROM roster WHERE project=? AND user=?",id,user)?.actor;
      assert(!actor||member(db.doc(id),actor)?.role!=="owner","Bitte übertrage vorab die Leitung der betroffenen Projekte.",409);
    }
  }
  function changeOwner(p,user){
    const from=folder(p.id),o=get("SELECT personal FROM orgs WHERE id=?",from.org);
    if(o.personal){
      const space=home({id:user});
      run("UPDATE placement SET space=? WHERE project=?",space,p.id);
      checkSeats(folder(p.id).org);
    }else{
      assert(get("SELECT 1 FROM colleagues WHERE user=? AND org=? AND role='admin'",user,from.org),"Die neue Projektleitung muss die Organisation mitverwalten.",409);
      checkSeats(from.org);
    }
  }
  function canRemove(a){
    assert(!get("SELECT c.org FROM colleagues c JOIN orgs o ON o.id=c.org WHERE c.user=? AND c.role='admin' AND o.personal IS NULL AND (SELECT count(*) FROM colleagues WHERE role='admin' AND org=o.id)=1",a.id),"Benenne zuerst eine weitere Organisationsleitung oder löse die leere Organisation auf.");
    assert(!get("SELECT p.project FROM placement p JOIN spaces s ON p.space=s.id JOIN orgs o ON s.org=o.id WHERE o.personal=?",a.id),"Verschiebe zuerst alle persönlichen Webprojekte in eine andere Organisation.");
  }
  function attach(a,p){
    run("INSERT INTO placement VALUES(?,?)",p.id,home(a));
    checkSeats(folder(p.id).org);
  }

  function move(a,o,b){
    const target=get("SELECT * FROM spaces WHERE id=?",b.to);
    assert(target,"Zielbereich fehlt.");
    led(a,target.org);
    const whole=b.op==="moveSpace";
    const source=whole?get("SELECT * FROM spaces WHERE id=?",b.space):folder(b.project);
    assert(source&&source.org===o.id);
    assert(!whole?source.id!==target.id:source.org!==target.org,"Anderen Zielbereich wählen.");
    const newSpace=whole?{id:source.id,org:target.org,title:source.title}:target;
    const ids=whole?all("SELECT project FROM placement WHERE space=?",source.id).map(r=>r.project):[b.project];
    if(whole)run("DELETE FROM accessRules WHERE space=?",source.id);
    const delta=ids.map(id=>{
      const {p,rank}=db.access(a,id);
      assert(rank===3,"Nur für Projekte unter deiner Leitung. Übertrage andere Projekte separat.",403);
      return {id,title:p.meta.title,revision:p.rev,changes:diff(p,newSpace)};
    });
    const check=hash(JSON.stringify([source.id,source.org,newSpace.org,newSpace.id,delta]));
    if(!b.approve){
      // A preview never changes access, including workspace grants.
      throw Object.assign(err(409,"Vorschau"),{preview:{check,projects:delta}});
    }
    assert(check===b.approve,"Rechte haben sich geändert. Bitte nochmals prüfen.",409);
    if(whole){
      run("UPDATE spaces SET org=? WHERE id=?",target.org,source.id);
      if(!get("SELECT id FROM spaces WHERE org=?",o.id))run("INSERT INTO spaces VALUES(?,?,?)",uid(),o.id,"Projekte");
    }
    for(const id of ids){
      if(!whole)run("UPDATE placement SET space=? WHERE project=?",target.id,id);
      grant(db.doc(id),newSpace,a);
      run("UPDATE invitations SET status='revoked' WHERE project=? AND status='pending'",id);
    }
    checkSeats(newSpace.org);
    return {ok:true};
  }
  async function invite(a,o,b){
    assert(!o.personal&&["admin","people"].includes(o.role),"Keine Berechtigung.",403);
    const address=normalEmail(b.email);
    assert(!address||emailOK(address));
    if(b.send)assert(address&&a.verified&&services.mail,"Mailserver und bestätigte Adresse erforderlich.",403);
    assert(get("SELECT count(*) AS n FROM passes WHERE byUser=? AND created>?",a.id,Date.now()-dayms).n<100,"Tageslimit für Einladungen erreicht.",429);
    const id=uid(),code=random(),now=Date.now();
    run("INSERT INTO passes VALUES(?,?,?,?,?,?,?,?,?)",hash(code),id,o.id,a.id,address,now,0,now+30*dayms,"pending");
    const link=services.origin+"/#orglink="+code;
    if(b.send){
      try{await services.mail([address],"scrumpro · Organisation beitreten",a.name+" lädt dich in die Organisation „"+o.title+"“ ein.\n\n"+link+"\n\nPersönlicher Link für 30 Tage. Bitte nicht weitergeben.")}
      catch(e){run("UPDATE passes SET status='revoked' WHERE id=?",id);throw e}
    }
    return {id,link,sent:!!b.send};
  }
  function respond(a,b){
    assert(typeof b.key==="string"&&b.key.length===43);
    const t=get("SELECT p.*,a.name,o.title FROM passes p JOIN accounts a ON p.byUser=a.id JOIN orgs o ON p.org=o.id WHERE p.h=?",hash(b.key));
    assert(t&&t.status==="pending"&&active(t.expires),"Einladung ungültig oder abgelaufen.",410);
    assert(get("SELECT role FROM colleagues WHERE user=? AND org=? AND role IN ('admin','people')",t.byUser,t.org),"Einladung nicht mehr aktiv.",410);
    if(!b.action){
      if(!t.opened)run("UPDATE passes SET opened=? WHERE id=?",Date.now(),t.id);
      return {title:t.title,name:t.name,expires:t.expires};
    }
    if(b.action==="accept"){
      assert(a?.kind==="session","Bitte anmelden.",401);join(a,t.org);
    }else assert(b.action==="decline");
    run("UPDATE passes SET status=? WHERE id=?",b.action==="accept"?"accepted":"declined",t.id);
    return {ok:true};
  }
  function command(a,o,b){
    if(["member","remove","revoke"].includes(b.op)){
      assert(!o.personal&&["admin","people"].includes(o.role),"Keine Benutzerverwaltung.",403);
      if(b.op==="revoke"){run("UPDATE passes SET status='revoked' WHERE org=? AND id=? AND status='pending'",o.id,b.id);return {ok:true}}
      const old=get("SELECT role FROM colleagues WHERE org=? AND user=?",o.id,b.user);
      assert(old&&roles.includes(b.role||"member")&&b.user!==a.id,"Kein gültiges Mitglied.");
      assert(o.role==="admin"||old.role==="member"&&b.op==="remove","Rollen vergibt die Organisationsleitung.",403);
      if(old.role==="admin"&&(b.op==="remove"||b.role!=="admin"))requireSuccessor(o.id,b.user);
      if(b.op==="remove"){
        run("DELETE FROM education WHERE user=? AND org=?",b.user,o.id);
        run("DELETE FROM colleagues WHERE org=? AND user=?",o.id,b.user);
        run("DELETE FROM accessRules WHERE user=? AND space IN (SELECT id FROM spaces WHERE org=?)",b.user,o.id);
      }else run("UPDATE colleagues SET role=? WHERE org=? AND user=?",b.role,o.id,b.user);
      if(!["admin","people"].includes(b.role)||b.op==="remove")
        run("UPDATE passes SET status='revoked' WHERE org=? AND byUser=? AND status='pending'",o.id,b.user);
      reconcile(o.id,a);return {ok:true};
    }
    if(["budget","request","education","cancelEducation"].includes(b.op)){
      assert(["admin","billing"].includes(o.role),"Keine Budgetrechte.",403);
      if(b.op==="budget"){
        assert(number(b.cents,1e10)&&number(b.limit)&&D.txt(b.contact,100));
        run("UPDATE orgs SET config=? WHERE id=?",JSON.stringify({cents:b.cents,limit:b.limit,contact:b.contact}),o.id);
      }else if(b.op==="education"){
        assert(a.verified&&active(untilSix(a.verified))&&academic.includes(a.email.split("@")[1]),"Aktuelle Hochschulbestätigung dieser Instanz erforderlich.",403);
        run("INSERT OR REPLACE INTO education VALUES(?,?,?)",o.id,a.id,untilSix(a.verified));
      }else if(b.op==="cancelEducation"){
        run("DELETE FROM education WHERE org=?",o.id);
      }else{
        assert(["capacity","education","plan","cancel"].includes(b.kind)&&number(b.amount)&&D.txt(b.note,400));
        run("INSERT INTO requests VALUES(?,?,?,?,?,?,?)",uid(),o.id,a.id,Date.now(),b.kind,b.amount,b.note);
      }
      return {ok:true};
    }
    if(b.op==="leave"){
      assert(!o.personal,"Persönlichen Bereich behalten.");
      assert(o.role!=="admin"||get("SELECT count(*) AS n FROM colleagues WHERE org=? AND role='admin'",o.id).n>1,"Zuerst eine weitere Leitung benennen.");
      requireSuccessor(o.id,a.id);
      run("UPDATE passes SET status='revoked' WHERE org=? AND byUser=? AND status='pending'",o.id,a.id);
      run("DELETE FROM colleagues WHERE org=? AND user=?",o.id,a.id);
      run("DELETE FROM accessRules WHERE user=? AND space IN (SELECT id FROM spaces WHERE org=?)",a.id,o.id);
      run("DELETE FROM education WHERE user=? AND org=?",a.id,o.id);
      reconcile(o.id,a);return {ok:true};
    }
    assert(o.role==="admin","Organisationsleitung erforderlich.",403);
    if(b.op==="delete"){
      assert(!o.personal&&!eachProject(o.id).length&&participants(o.id).length===1,"Nur eine leere Organisation ohne weitere Mitglieder kann aufgelöst werden.");
      run("DELETE FROM orgs WHERE id=?",o.id);return {ok:true};
    }
    if(b.op==="moveSpace"||b.op==="moveProject")return move(a,o,b);
    if(b.op==="space"){
      assert(D.txt(b.title,90,true));
      if(b.space)assert(run("UPDATE spaces SET title=? WHERE org=? AND id=?",b.title.trim(),o.id,b.space).changes);
      else run("INSERT INTO spaces VALUES(?,?,?)",uid(),o.id,b.title.trim());
      return {ok:true};
    }
    if(b.op==="settings"){
      assert(typeof b.autoDeps==="boolean"&&typeof b.autoSummary==="boolean");
      for(const row of eachProject(o.id)){
        const p=db.doc(row.id);if(p.meta.closed)continue;
        const op=D.change("meta",p.meta,{autoDeps:b.autoDeps,autoSummary:b.autoSummary});
        const next=D.apply(p,{id:uid(),ops:[op]},p.members.find(m=>m.role==="owner").id);
        if(next!==p){next.history[0].name=a.name;next.history[0].by=a.id;db.store(p,next)}
      }
      return {ok:true};
    }
    if(b.op==="assign"){
      assert(["","viewer","editor"].includes(b.role)&&participants(o.id).some(m=>m.id===b.user&&m.role!=="admin"));
      if(b.space){
        assert(get("SELECT 1 FROM spaces WHERE org=? AND id=?",o.id,b.space));
        if(b.role)run("INSERT OR REPLACE INTO accessRules VALUES(?,?,?)",b.space,b.user,b.role);
        else run("DELETE FROM accessRules WHERE space=? AND user=?",b.space,b.user);
        reconcile(o.id,a);
      }else{
        const {p,rank}=db.access(a,b.project);
        assert(rank>=2&&folder(p.id)?.org===o.id&&b.role,"Nicht im Bereich.",403);
        const existing=get("SELECT * FROM roster WHERE user=? AND project=?",b.user,p.id);
        const current=existing&&D.get(p,"members",existing.actor);
        assert(!current||current.archived,"Schon im Projekt. Die Rolle kann über das Team geändert werden.");
        const id=current?.id||uid(),who=get("SELECT name FROM accounts WHERE id=?",b.user);
        const name=who.name+(p.members.some(m=>m.name===who.name)?" · "+id.slice(0,4):"");
        const ops=[current?D.change("members",current,{role:b.role,name,archived:false}):D.insert("members",{id,name,role:b.role,archived:false,tone:"blue"})];
        db.store(p,D.apply(p,{id:uid(),ops},p.members.find(m=>m.role==="owner").id));
        if(!existing)run("INSERT INTO roster VALUES(?,?,?)",b.user,p.id,id);
        checkSeats(o.id);
      }
      return {ok:true};
    }
    throw err(400,"Unbekannte Organisationsaktion.");
  }
  async function route({a,method,b}){
    if(method==="POST"&&b.op==="pass")return atomic(()=>respond(a,b));
    assert(a?.kind==="session","Anmeldung nötig.",401);
    if(method==="GET")return list(a);
    if(b.op==="new")return atomic(()=>({id:fresh(a,b.title)}));
    if(b.op==="match"){
      assert(a.verified&&domains[a.email.split("@")[1]]===b.org&&D.idOk(b.org),"Die bestätigte Adresse passt nicht zur Organisation.",403);
      return atomic(()=>{join(a,b.org);return {ok:true}});
    }
    const o=led(a,b.org,roles);
    if(b.op==="invite")return invite(a,o,b);
    try{return atomic(()=>command(a,o,b))}
    catch(e){if(e.preview)return e.preview;throw e}
  }
  function allowance(project){
    const s=folder(project);if(!s)return null;
    const limit=parse(get("SELECT config FROM orgs WHERE id=?",s.org).config,{}).limit;
    const q=quota(s.org);return {calls:q.used,limit:limit?Math.min(limit,q.allowed):q.allowed};
  }
  return {route,canRemove,changeOwner,attach,folder,checkSeats,allowance};
}
