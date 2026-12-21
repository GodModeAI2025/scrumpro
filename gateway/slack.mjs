// UI contracts for the operator's Slack app. No provider or token is enabled by default.
import {D,assert,uid,member} from "./database.mjs";
const plain=(text,n=1400)=>({type:"plain_text",text:String(text).slice(0,n)});
const option=(text,value)=>({text:plain(text,74),value});
const allowed=["cards","comments","planning","files","team"];
const unique=v=>Array.from(new Set(v));
const field=(name,element)=>({type:"input",label:plain(name),block_id:"entry",element:{action_id:"input",...element}});
const digestText=rows=>rows.slice(0,5).map(h=>h.name+" · "+h.summary).join("\n")+
  (rows.length>5?"\n… und "+(rows.length-5)+" weitere Änderungen":"");
const category=({area})=>area==="items"?"cards":area==="comments"?"comments":area==="files"?"files":area==="members"?"team":"planning";
export function slackTools({db,configs,api,chat,flags}){
  const mapping=Object.values(configs);
  const known=id=>mapping.filter(v=>v.project===id&&typeof v.team==="string"&&typeof v.channel==="string");
  const targets=id=>known(id).map(v=>({id:v.channel,name:D.str(v.name,80)||v.channel}));
  db.setup(`CREATE TABLE IF NOT EXISTS slack_forms (
    id TEXT PRIMARY KEY, expires INTEGER NOT NULL, context TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS slack_reminders (
    user TEXT REFERENCES accounts(id) ON DELETE CASCADE, project TEXT, item TEXT,
    at INTEGER, note TEXT, PRIMARY KEY(user,project,item));`);
  function config(id,choices={},previous=false){
    const valid=targets(id).map(x=>x.id);
    const channels=choices.channels??(previous?[]:valid.slice(0,1));
    const events=choices.events??allowed;
    assert(Array.isArray(channels)&&channels.length<=40&&Array.isArray(events),"Auswahl prüfen.");
    if(!previous)assert(channels.length&&channels.every(v=>valid.includes(v))&&events.length&&events.every(e=>allowed.includes(e)),"Mindestens einen freigegebenen Kanal und ein Ereignis auswählen.");
    return {channels:unique(channels.filter(v=>valid.includes(v))),events:unique(events.filter(v=>allowed.includes(v)))};
  }
  function parse(id,str){
    if(!str)return config(id,{},true);
    try{return config(id,JSON.parse(str),true)}catch{return {channels:[],events:[]}}
  }
  function find(team,channel,user,type,body){
    const matches=mapping.filter(v=>v.team===team&&v.users?.[user]);
    if(type==="view_submission"){
      const id=body.view?.private_metadata;
      assert(D.idOk(id),"Eingabefenster nicht mehr verfügbar.");
      const record=db.get("SELECT context FROM slack_forms WHERE id=? AND expires>?",id,Date.now());
      assert(record,"Zeit abgelaufen. Aktion noch einmal aufrufen.");
      const data=JSON.parse(record.context);
      const cfg=matches.find(v=>v.project===data.project&&v.channel===data.channel&&v.users[user]===data.who&&data.user===user);
      return {cfg,data:{...data,id}};
    }
    const rem=body.actions?.[0];
    if(type==="block_actions"&&/^reminder_(15|60|1440)$/.test(rem?.action_id)){
      const [project,item,minutes]=String(rem.value).split(".");
      return {cfg:matches.find(v=>v.project===project),snooze:{item,minutes:Number(minutes)}};
    }
    return {cfg:matches.find(v=>v.channel===channel||body.event?.type==="app_home_opened")};
  }
  function panel(p,item,message){
    const ref=D.issueKey(p,item);
    const menu=[["assign","Übernehmen"],["done","Erledigt"],["move","Verschieben"],["comment","Kommentieren"],["edit","Titel ändern"]];
    return {blocks:[{type:"section",text:plain(message,2700)},{type:"actions",elements:[{type:"overflow",action_id:"card_action",
      options:menu.map(([k,label])=>option(label,k+" "+ref))}]}]};
  }
  async function dialog(cfg,body,p,user,op,c){
    const who=cfg.users[user],trigger_id=body.trigger_id;
    assert(D.txt(trigger_id,500,true),"Erneut über das Menü starten.");
    const id=uid(),meta={project:p.id,channel:cfg.channel,user,who,op};
    const titles={move:"Karte verschieben",comment:"Kommentar hinzufügen",edit:"Titel ändern",append:"Nachricht anfügen",create:"Neue Karte"};
    let input;
    if(["append","create"].includes(op)){
      const message=D.str(body.message?.text,2900);
      assert(message,"Nur Textnachrichten sind verfügbar.");
      meta.text=message;meta.ts=D.str(body.message.ts,46);
      input=op==="append"?field("Kartennummer",{type:"plain_text_input",max_length:70,placeholder:plain("Zum Beispiel #3 oder "+p.meta.code+"-3")}):field("Titel",{type:"plain_text_input",max_length:220,initial_value:message.split("\n")[0].slice(0,220)});
    }else{
      assert(c&&!c.archived,"Karte nicht verfügbar.");
      meta.item=c.id;meta.before=op==="edit"?c.title:c.col;
      if(op==="move"){
        const cols=D.columns(p,c.board).filter(x=>x.id!==c.col);
        assert(cols.length&&cols.length<=100,"Spalte in der App wählen.");
        input=field("Zielspalte",{type:"static_select",options:cols.map(x=>option(x.title,x.id))});
      }else if(op==="comment")input=field("Kommentar",{type:"plain_text_input",multiline:true,max_length:2900});
      else input=field("Titel",{type:"plain_text_input",initial_value:c.title,max_length:220});
    }
    const context=c?D.issueKey(p,c)+" · "+c.title:meta.text;
    const view={type:"modal",callback_id:"scrumpro",private_metadata:id,title:plain(titles[op],24),submit:plain("Speichern"),close:plain("Abbrechen"),
      blocks:[{type:"section",text:plain(p.meta.title+"\n"+context,2980)},input]};
    db.run("DELETE FROM slack_forms WHERE expires<=?",Date.now());
    db.run("INSERT INTO slack_forms VALUES(?,?,?)",id,Date.now()+10*60000,JSON.stringify(meta));
    try{await api("views.open",{trigger_id,view})}
    catch(e){db.run("DELETE FROM slack_forms WHERE id=?",id);throw e}
    return {};
  }
  const problem=text=>({response_action:"errors",errors:{entry:text.slice(0,138)}});
  async function submit(data,body,p,invoke){
    if(body.view?.callback_id!=="scrumpro")return problem("Fenster wurde geschlossen.");
    const el=body.view.state?.values?.entry?.input;
    const value=String(el?.value||el?.selected_option?.value||"").trim(),op=data.op;
    if(!value)return problem("Feld ausfüllen.");
    let link=null;
    if(["append","create"].includes(op)&&data.ts){
      try{
        const result=await api("chat.getPermalink",{channel:data.channel,message_ts:data.ts});
        const u=new URL(result.permalink);
        if(u.protocol==="https:"&&u.hostname.endsWith(".slack.com")&&D.safeURL(u.href))link={title:"Nachricht in Slack",url:u.href};
      }catch{return problem("Nachrichtenlink nicht verfügbar. Freigabe und Nachricht prüfen.")}
    }
    try{
      const ops=[];
      if(op==="create"){
        ops.push(D.insert("items",D.baseItem(p,value,{desc:data.text,links:link?[link]:[]})));
      }else{
        const c=op==="append"?p.items.find(r=>[r.id,"#"+r.no,D.issueKey(p,r)].includes(value)):D.get(p,"items",data.item);
        if(!c||c.archived)return problem("Aktive Karte in diesem Projekt auswählen.");
        if(op==="edit"||op==="move"){
          const key=op==="edit"?"title":"col";
          if(c[key]!==data.before)return problem("Karte inzwischen geändert. Bitte Menü neu öffnen.");
          ops.push(D.change("items",c,{[key]:value}));
        }else{
          ops.push(D.insert("comments",{text:op==="comment"?value:data.text,item:c.id}));
          if(link&&!c.links.some(v=>v.url===link.url))ops.push(D.change("items",c,{links:[...c.links,link]}));
        }
      }
      invoke(ops);
      db.run("DELETE FROM slack_forms WHERE id=?",data.id);
      return {response_action:"clear"};
    }catch(e){return problem(e.status?e.message:"Aktuellen Stand und Rechte prüfen.")}
  }
  function remind(who,p,id,minutes,note=""){
    const c=D.get(p,"items",id);
    assert(c&&!c.archived&&Number.isInteger(minutes)&&minutes>0&&minutes<=525600&&D.txt(note,400),"Aktive Karte und Minuten zwischen 1 und 525600 angeben.");
    const at=Date.now()+minutes*60000;
    db.run("INSERT OR REPLACE INTO slack_reminders VALUES(?,?,?,?,?)",who,p.id,c.id,at,note);
    return at;
  }
  async function deliver(){
    db.run("DELETE FROM slack_forms WHERE expires<=?",Date.now());
    for(const n of db.all("SELECT r.* FROM slack_reminders r JOIN accounts a ON r.user=a.id WHERE a.removal=0 AND at<=?",Date.now())){
      const cfg=known(n.project).find(v=>Object.values(v.users||{}).includes(n.user));
      const to=Object.entries(cfg?.users||{}).find(([s,user])=>user===n.user)?.[0];
      try{
        if(to){
          const {p}=db.access({id:n.user},n.project),c=D.get(p,"items",n.item);
          if(c&&!c.archived&&!D.done(p,c)){
            const label=D.issueKey(p,c)+" · "+c.title+(n.note?"\n"+n.note:"");
            await chat(to,label,{blocks:[{type:"section",text:plain(label)},{type:"actions",elements:[15,60,1440].map((m,i)=>({
              type:"button",text:plain(["In 15 Minuten","In einer Stunde","Morgen"][i]),action_id:"reminder_"+m,value:p.id+"."+n.item+"."+m
            }))}]});
          }
        }
        db.run("DELETE FROM slack_reminders WHERE user=? AND project=? AND item=? AND at=?",n.user,n.project,n.item,n.at);
      }catch{}
    }
  }
  function announce(p,old){
    const rooms=known(p.id);if(!old||!rooms.length||!flags.slack)return;
    const changes=p.history.filter(h=>h.rev===p.rev);if(!changes.length)return;
    const owner=p.members.find(m=>m.role==="owner"&&!m.archived);
    const n=db.get("SELECT n.slack FROM notices n JOIN roster r ON r.user=n.user AND r.project=n.project WHERE n.project=? AND n.kind='activity' AND r.actor=?",p.id,owner?.id||"");
    const enabled=parse(p.id,n?.slack);
    const rows=changes.filter(h=>enabled.events.includes(category(h)));
    if(n&&rows.length){
      const message=digestText(rows),item=D.get(p,"items",rows[0].target);
      for(const to of enabled.channels)chat(to,message,item?panel(p,item,message):{}).catch(()=>{});
    }
    const notified=new Set();
    for(const cfg of rooms)for(const [id,user] of Object.entries(cfg.users||{})){
      if(notified.has(user)||!db.get("SELECT 1 FROM notices WHERE project=? AND user=? AND kind='personal'",p.id,user))continue;
      const actor=db.get("SELECT actor FROM roster WHERE project=? AND user=?",p.id,user)?.actor;
      if(!actor||!member(p,actor))continue;
      const relevant=changes.filter(h=>{
        const item=D.get(p,"items",h.target);return item&&h.by!==actor&&(item.owners.includes(actor)||item.followers.includes(actor));
      });
      if(relevant.length){notified.add(user);chat(id,relevant.slice(0,5).map(h=>h.summary).join("\n")).catch(()=>{})}
    }
  }
  return {config,parse,targets,find,dialog,submit,deliver,announce,remind};
}
