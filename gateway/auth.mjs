import * as oidc from "openid-client";
import {assert,err,uid,random,hash,dayms,member,makePassword,samePassword,emailOK,normalEmail,D} from "./database.mjs";
const ssoConfig=(env,k)=>{
  if(!["google","microsoft"].includes(k))return;
  const google=k==="google",group=google?"GOOGLE":"MICROSOFT",tenant=env.MICROSOFT_TENANT;
  if(!google&&(!tenant||!/^[a-f\d-]{36}$/i.test(tenant)))return;
  const id=env[group+"_CLIENT_ID"],secret=env[group+"_CLIENT_SECRET"];
  if(!id||!secret)return;
  return {id,secret,issuer:google?"https://accounts.google.com":"https://login.microsoftonline.com/"+tenant+"/v2.0"};
};
export const providers=env=>["google","microsoft"].filter(k=>!!ssoConfig(env,k));
const cName=origin=>origin.startsWith("https:")?"__Host-scrumpro":"sp_local";
export const cookieName=cName;
export function authHandlers(db,env,services){
  const {origin,mail}=services,configs=new Map();
  const cookie=(res,value,age=7*86400,name=cName(origin),same="Strict")=>{
    res.setHeader("Set-Cookie",name+"="+value+"; Max-Age="+age+"; Path=/; HttpOnly; SameSite="+same+(origin.startsWith("https:")?"; Secure":""));
  };
  const expose=a=>({id:a.id,name:a.name,email:a.email,verified:!!a.verified,services:services.flags,projects:db.projects(a)});
  function start(res,a){cookie(res,db.token(a.id).value);return expose(a)}
  async function proof(a,kind){
    assert(mail,"E-Mail-Versand ist nicht eingerichtet.",503);
    const key=random(),expiry=Date.now()+3600000;
    db.run("DELETE FROM proofs WHERE user=? AND kind=?",a.id,kind);
    db.run("INSERT INTO proofs VALUES(?,?,?,?,?)",hash(key),a.id,kind,expiry,"");
    const action={verify:"E-Mail bestätigen",reset:"Neues Passwort wählen",cancel:"Löschung zurücknehmen",remove:"Kontolöschung vormerken"}[kind];
    await mail([a.email],"scrumpro · "+action,"Einmaliger Link, gültig für eine Stunde.\n"+origin+"/#konto="+kind+"&nachweis="+key+"\nFalls du das nicht angefordert hast, ignoriere die Nachricht.");
  }
  async function provider(name){
    if(configs.has(name))return configs.get(name);
    assert(["google","microsoft"].includes(name));
    const s=ssoConfig(env,name);assert(s,"Dieser Zugang ist nicht eingerichtet.",404);
    const config=await oidc.discovery(new URL(s.issuer),s.id,s.secret);configs.set(name,config);return config;
  }
  function passwordIdentity(a){return db.get("SELECT * FROM accounts WHERE id=?",a.id)}
  async function remove(a,res){
    db.orgs.canRemove(a);
    assert(!db.projects(a).some(x=>x.role==="owner"),"Übertrage zuerst die Leitung deiner Webprojekte.");
    if(mail)await proof(a,"cancel");
    db.atomic(()=>{
      db.run("UPDATE accounts SET removal=? WHERE id=?",Date.now()+14*dayms,a.id);
      db.run("DELETE FROM sessions WHERE user=?",a.id);
      db.run("DELETE FROM proofs WHERE user=? AND kind<>'cancel'",a.id);
    });
    cookie(res,"",0);return {scheduled:true};
  }
  return async function accountRoute({a,path,b,res,cookies,url,method}){
    if(path==="session"){
      assert(a?.kind==="session","Anmeldung nötig.",401);
      return expose(a);
    }
    if(path.startsWith("auth/")){
      const [,service,action]=path.split("/"),providerConfig=await provider(service),stateKey=cName(origin)+"_sso";
      if(action==="start"){
        const pkce=oidc.randomPKCECodeVerifier(),nonce=oidc.randomNonce(),state=oidc.randomState();
        const to=oidc.buildAuthorizationUrl(providerConfig,{scope:"openid email profile",code_challenge:await oidc.calculatePKCECodeChallenge(pkce),
          code_challenge_method:"S256",redirect_uri:origin+"/api/auth/"+service+"/callback",nonce,state});
        db.run("INSERT INTO proofs VALUES(?,NULL,'sso',?,?)",hash(state),Date.now()+600000,JSON.stringify({pkce,nonce,service}));
        cookie(res,state,600,stateKey,"Lax");return {redirect:to.href};
      }
      assert(action==="callback"&&method==="GET");
      const state=url.searchParams.get("state");
      assert(state&&state===cookies[stateKey],"Anmeldelink abgelaufen.");
      const row=db.get("DELETE FROM proofs WHERE kind='sso' AND h=? AND expires>? RETURNING data",hash(state),Date.now());
      assert(row,"Anmeldung abgelaufen.");
      const verification=JSON.parse(row.data);assert(verification.service===service);
      const result=await oidc.authorizationCodeGrant(providerConfig,url,{pkceCodeVerifier:verification.pkce,expectedNonce:verification.nonce,expectedState:state,idTokenExpected:true});
      const claims=result.claims(),identity=claims.iss+"|"+claims.sub,email=normalEmail(claims.email);
      let user=db.get("SELECT * FROM accounts WHERE identity=?",identity);
      if(!user){
        assert(emailOK(email)&&env.ALLOW_SIGNUP==="1","Anmeldung oder E-Mail beim Anbieter nicht freigegeben.",403);
        assert(!db.get("SELECT id FROM accounts WHERE email=?",email),"Für diese E-Mail existiert bereits ein anderer Anmeldeweg.",409);
        const id=uid();
        db.run("INSERT INTO accounts(id,name,email,identity,verified,created) VALUES(?,?,?,?,?,?)",id,D.str(claims.name||email.split("@")[0],60),email,identity,claims.email_verified===true?Date.now():0,Date.now());
        user=db.get("SELECT * FROM accounts WHERE id=?",id);
      }
      if(user.removal)db.run("UPDATE accounts SET removal=0 WHERE id=?",user.id);
      start(res,user);res.writeHead(303,{Location:"/#konto=angemeldet"});res.end();return;
    }
    assert(method==="POST","POST erforderlich.",405);
    const email=normalEmail(b.email);
    if(["signup","login","forgot"].includes(path)){
      assert(emailOK(email),"E-Mail-Adresse prüfen.");
      const known=db.get("SELECT * FROM accounts WHERE email=?",email);
      if(path==="signup"){
        assert(env.ALLOW_SIGNUP==="1","Registrierung ist auf diesem Server geschlossen.",403);
        const pass=await makePassword(b.password);
        const user={id:uid(),email,name:D.str(b.name,64)||email.split("@")[0].slice(0,64)};
        assert(!known,"Anmeldung mit dieser Adresse nicht möglich.",409);
        assert(db.run("INSERT OR IGNORE INTO accounts(id,name,email,pass,created) VALUES(?,?,?,?,?)",user.id,user.name,email,pass,Date.now()).changes,"Bitte die Anmeldung prüfen.");
        const data=start(res,user);
        if(mail)try{await proof(user,"verify");data.sent=true}catch{data.sent=false}
        return data;
      }
      if(path==="forgot"){
        if(known&&mail&&known.pass&&!known.removal)try{await proof(known,"reset")}catch{}
        return {ok:true};
      }
      assert(await samePassword(b.password,known?.pass),"E-Mail oder Passwort stimmt nicht.",401);
      if(known.removal){
        if(!b.cancelRemoval)return {disabledUntil:known.removal};
        db.run("UPDATE accounts SET removal=0 WHERE id=?",known.id);
        db.run("DELETE FROM proofs WHERE user=? AND kind='cancel'",known.id);
      }
      return start(res,known);
    }
    if(path==="proof"){
      assert(typeof b.proof==="string"&&b.proof.length===43);
      let newPass;if(b.kind==="reset")newPass=await makePassword(b.password);
      assert(["verify","reset","cancel","remove"].includes(b.kind));
      const row=db.get("DELETE FROM proofs WHERE h=? AND kind=? AND expires>? RETURNING user",hash(b.proof),b.kind,Date.now());
      assert(row,"Der Link ist abgelaufen oder bereits verwendet.");
      if(b.kind==="verify")db.run("UPDATE accounts SET verified=? WHERE id=?",Date.now(),row.user);
      if(b.kind==="reset"){
        db.run("UPDATE accounts SET pass=?,verified=? WHERE id=?",newPass,Date.now(),row.user);
        db.run("DELETE FROM sessions WHERE user=?",row.user);
      }
      if(b.kind==="cancel")db.run("UPDATE accounts SET removal=0 WHERE id=?",row.user);
      if(b.kind==="remove")return remove(db.get("SELECT * FROM accounts WHERE id=?",row.user),res);
      return {ok:true};
    }
    assert(a?.kind==="session","Anmeldung erforderlich.",401);
    if(path==="logout"){
      db.run("DELETE FROM sessions WHERE h=?",a.h);cookie(res,"",0);return {ok:true};
    }
    if(path==="verify"){await proof(a,"verify");return {ok:true}}
    if(path==="account/name"){
      assert(D.txt(b.name,64,true));db.run("UPDATE accounts SET name=? WHERE id=?",b.name.trim(),a.id);
      return expose({...a,name:b.name.trim()});
    }
    if(path==="account/delete"){
      assert(email===a.email,"Zur Bestätigung die eigene Adresse eingeben.");
      const row=passwordIdentity(a);
      if(row.pass){assert(await samePassword(b.password,row.pass),"Passwort stimmt nicht.",401);return remove(row,res)}
      await proof(a,"remove");return {sent:true};
    }
    if(path==="tokens"){
      if(b.revoke){
        db.run("DELETE FROM sessions WHERE user=? AND kind='token' AND h=?",a.id,b.revoke);
      }else if(b.name){
        const {write}=db.access(a,b.project);
        assert(D.txt(b.name,90,true)&&["read","write"].includes(b.scope)&&Number.isSafeInteger(b.days)&&b.days>=1&&b.days<=365);
        assert(write||b.scope==="read","Keine Schreibrechte.",403);
        return db.token(a.id,"token",b);
      }
      return db.all("SELECT h,project,scope,name,last,created,expires FROM sessions WHERE user=? AND kind='token' AND expires>?",a.id,Date.now());
    }
    throw err(404,"Unbekannte Aktion.");
  };
}
