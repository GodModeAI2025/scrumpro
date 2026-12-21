// Optional, statically registered OAuth public clients. No remote client lookups.
// This resource issues opaque, time-limited, project-scoped MCP credentials.
import {createHash,timingSafeEqual} from "node:crypto";
import {assert,hash,random,D} from "./database.mjs";
const invalidGrant=()=>Object.assign(Error("invalid_grant"),{status:400});
function pkce(v,challenge){
  if(typeof v!=="string"||!/^[-A-Za-z0-9._~]{43,128}$/.test(v))return false;
  const digest=createHash("sha256").update(v,"ascii").digest("base64url");
  return timingSafeEqual(Buffer.from(digest),Buffer.from(challenge));
}
function trustedRedirect(uri){
  const u=new URL(uri);
  return u.href===uri&&!u.hash&&!u.username&&!u.password&&
    (u.protocol==="https:"||u.protocol==="http:"&&["127.0.0.1","[::1]"].includes(u.hostname));
}
function single(query){
  const values=Object.fromEntries(query.entries());
  assert(Object.keys(values).length===[...query].length,"invalid_request");
  return values;
}
export function clientLinks(db,env,origin){
  const clients=JSON.parse(env.MCP_CLIENTS||"{}"),resource=origin+"/mcp";
  const get=id=>Object.hasOwn(clients,id)?clients[id]:null;
  const active=Object.keys(clients).length>0;
  for(const [id,value] of Object.entries(clients)){
    assert(/^[\w.-]{3,100}$/.test(id)&&D.txt(value.name,80,true)&&Array.isArray(value.redirects)&&value.redirects.length>0&&value.redirects.every(trustedRedirect),"MCP_CLIENTS prüfen.");
  }
  db.setup(`CREATE TABLE IF NOT EXISTS oauth_codes(h TEXT PRIMARY KEY, expires INTEGER, data TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS client_tokens(h TEXT PRIMARY KEY REFERENCES sessions(h) ON DELETE CASCADE, client TEXT);`);
  const scopes_supported=["read","write"];
  const protectedInfo={resource,authorization_servers:[origin],scopes_supported,bearer_methods_supported:["header"]};
  const issuerInfo={issuer:origin,authorization_endpoint:origin+"/oauth/authorize",token_endpoint:origin+"/oauth/token",
    revocation_endpoint:origin+"/oauth/revoke",token_endpoint_auth_methods_supported:["none"],code_challenge_methods_supported:["S256"],
    scopes_supported,response_types_supported:["code"],grant_types_supported:["authorization_code"]};
  function begin(url,res){
    const q=single(url.searchParams),c=get(q.client_id);
    assert(c&&c.redirects.includes(q.redirect_uri),"invalid_redirect_uri");
    assert(q.resource===resource&&q.response_type==="code"&&q.code_challenge_method==="S256"&&/^[\w-]{43}$/.test(q.code_challenge||"")&&D.txt(q.state,1200,true),"invalid_request");
    const scope=(q.scope||"read").split(" ");
    assert(scope.every(k=>scopes_supported.includes(k)),"invalid_scope");
    const id=random();
    db.run("DELETE FROM oauth_codes WHERE expires<?",Date.now());
    db.run("INSERT INTO oauth_codes VALUES(?,?,?)",hash(id),Date.now()+600000,JSON.stringify({client:q.client_id,redirect:q.redirect_uri,state:q.state,scope:scope.includes("write")?"write":"read",challenge:q.code_challenge}));
    res.writeHead(303,{Location:origin+"/#zugriff="+id});res.end();
  }
  function pending(value,approved){
    if(!D.txt(value,48,true))throw invalidGrant();
    const req=db.get("SELECT data FROM oauth_codes WHERE h=? AND expires>?",hash(value),Date.now());
    if(!req)throw invalidGrant();
    const q=JSON.parse(req.data);
    if(!!q.user!==approved||!get(q.client)?.redirects.includes(q.redirect))throw invalidGrant();
    return q;
  }
  function consent(a,b){
    assert(a?.kind==="session","Anmeldung nötig.",401);
    const q=pending(b.request,false),c=get(q.client);
    if(!b.decision)return {name:c.name,client:q.client,origin:new URL(q.redirect).origin,scope:q.scope,projects:db.projects(a)};
    const redirect=new URL(q.redirect);redirect.searchParams.set("state",q.state);redirect.searchParams.set("iss",origin);
    if(b.decision==="allow"){
      assert(Array.isArray(b.projects)&&b.projects.length>=1&&b.projects.length<=100&&b.projects.every(D.idOk),"Mindestens ein zugängliches Projekt auswählen.");
      for(const id of b.projects){
        const {write}=db.access(a,id);
        assert(q.scope==="read"||write,"Eine Auswahl erlaubt keine Bearbeitung.",403);
      }
      const code=random();
      db.run("INSERT INTO oauth_codes VALUES(?,?,?)",hash(code),Date.now()+90000,JSON.stringify({...q,user:a.id,projects:[...new Set(b.projects)]}));
      redirect.searchParams.set("code",code);
    }else redirect.searchParams.set("error","access_denied");
    db.run("DELETE FROM oauth_codes WHERE h=?",hash(b.request));
    return {redirect:redirect.href};
  }
  function redeem(b){
    const q=pending(b.code,true);
    if(b.grant_type!=="authorization_code"||q.client!==b.client_id||q.redirect!==b.redirect_uri||b.resource!==resource||!pkce(b.code_verifier,q.challenge))throw invalidGrant();
    const user=db.get("SELECT id FROM accounts WHERE id=? AND removal=0",q.user);
    if(!user)throw invalidGrant();
    return db.atomic(()=>{
      db.run("DELETE FROM oauth_codes WHERE h=?",hash(b.code));
      for(const id of q.projects)db.access(user,id);
      const token=db.token(user.id,"token",{project:q.projects.join(","),scope:q.scope,name:"MCP · "+get(q.client).name,days:1/24});
      db.run("INSERT INTO client_tokens VALUES(?,?)",token.h,q.client);
      return {access_token:token.value,token_type:"Bearer",expires_in:3600,scope:q.scope};
    });
  }
  async function handle({url,req,res,send,read}){
    if(!active)return false;
    const path=url.pathname;
    if(path==="/mcp"){
      res.setHeader("WWW-Authenticate",'Bearer resource_metadata="'+origin+'/.well-known/oauth-protected-resource/mcp", scope="read"');
      return false;
    }
    if(req.method==="GET"&&["/.well-known/oauth-protected-resource","/.well-known/oauth-protected-resource/mcp","/.well-known/oauth-authorization-server"].includes(path)){
      send(200,path.endsWith("authorization-server")?issuerInfo:protectedInfo);return true;
    }
    if(!path.startsWith("/oauth/"))return false;
    if(path==="/oauth/authorize"&&req.method==="GET"){begin(url,res);return true}
    assert(req.method==="POST"&&req.headers["content-type"]?.startsWith("application/x-www-form-urlencoded"),"invalid_request");
    const b=single(new URLSearchParams((await read(req,20000)).toString()));
    if(path==="/oauth/revoke"){
      assert(get(b.client_id)&&typeof b.token==="string","invalid_request");
      db.run("DELETE FROM sessions WHERE h=? AND h IN (SELECT h FROM client_tokens WHERE client=?)",hash(b.token),b.client_id);
      send(200,{});return true;
    }
    assert(path==="/oauth/token","invalid_request");
    send(200,redeem(b));return true;
  }
  return {handle,consent,active,valid:id=>!!get(id)};
}
