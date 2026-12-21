import http from "node:http";
import {fileURLToPath,pathToFileURL} from "node:url";
import {readFileSync} from "node:fs";
import {Server} from "@modelcontextprotocol/sdk/server/index.js";
import {ListToolsRequestSchema,CallToolRequestSchema} from "@modelcontextprotocol/sdk/types.js";
import {StreamableHTTPServerTransport} from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import {assert,err,openDB,cmds} from "./database.mjs";
import {authHandlers,cookieName} from "./auth.mjs";
import {integrations} from "./services.mjs";
import {projectHandlers} from "./projects.mjs";
function parseCookies(req){
  return Object.fromEntries(String(req.headers.cookie||"").split(/;\s*/).filter(Boolean).map(s=>[s.slice(0,s.indexOf("=")),s.slice(s.indexOf("=")+1)]));
}
async function rawBytes(req,cap){
  const bufs=[];let n=0;
  for await(const part of req){n+=part.length;assert(n<=cap,"Anfrage zu groß.",413);bufs.push(part)}
  return Buffer.concat(bufs);
}
const jsonBody=data=>{try{return data.length?JSON.parse(data.toString("utf8")):{}}catch{throw err(400,"Ungültiges JSON.")}};
async function mcp(req,res,body,db,session){
  const tool=new Server({name:"scrumpro",version:"1.0.0"},{capabilities:{tools:{}}});
  const transport=new StreamableHTTPServerTransport({sessionIdGenerator:undefined,enableJsonResponse:true});
  tool.setRequestHandler(ListToolsRequestSchema,async()=>({tools:cmds.specs(session.scope==="write").map(({write,...spec})=>({...spec,annotations:{readOnlyHint:!write,destructiveHint:write,openWorldHint:false}}))}));
  tool.setRequestHandler(CallToolRequestSchema,async request=>{
    const {name,arguments:args={}}=request.params;
    try{
      const data=await cmds.invoke(name,db.tools(session,args.project,args.revision),args);
      return {content:[{type:"text",text:JSON.stringify(data)}]};
    }catch(e){return {content:[{type:"text",text:e.status||e.name==="Error"&&!e.code?String(e.message).slice(0,320):"Werkzeugaufruf abgelehnt."}],isError:true}}
  });
  res.on("close",()=>{transport.close().catch(()=>{});tool.close().catch(()=>{})});
  await tool.connect(transport);await transport.handleRequest(req,res,body);
}
import {clientLinks} from "./clients.mjs";
import {createOrganizations} from "./organizations.mjs";
export function createGateway(env=process.env){
  const port=Number(env.PORT||7464),origin=env.SCRUMPRO_ORIGIN||"http://127.0.0.1:"+port,endpoint=new URL(origin);
  assert(origin===endpoint.origin&&(["localhost","127.0.0.1","[::1]"].includes(endpoint.hostname)||endpoint.protocol==="https:"),"Öffentliche Server erfordern einen HTTPS-Ursprung.");
  const db=openDB(env.SCRUMPRO_DB||fileURLToPath(new URL("./data/scrumpro.sqlite",import.meta.url)),Number(env.PROJECT_BYTES||250000000));
  const index=readFileSync(new URL("../index.html",import.meta.url));
  const services=integrations(db,env,origin),auth=authHandlers(db,env,services),projects=projectHandlers(db,env,services);
  db.orgs=createOrganizations(db,env,services);
  const clients=clientLinks(db,env,origin);
  const hits=new Map();
  function limit(req,key,threshold=400){
    const id=String(env.TRUST_PROXY==="1"?req.headers["x-real-ip"]:req.socket.remoteAddress)+"-"+key;
    let limit=hits.get(id);if(!limit||limit.until<Date.now()){limit={until:Date.now()+60000,value:0};hits.set(id,limit)}
    assert(++limit.value<=threshold,"Bitte später erneut versuchen.",429);
  }
  let processing=false;
  async function cleanup(){
    if(processing)return;processing=true;
    try{
      db.removeDue();for(const [k,v] of hits)if(Date.now()>v.until)hits.delete(k);
      await services.deliver();
    }finally{processing=false}
  }
  const scheduler=setInterval(()=>cleanup().catch(()=>{}),60000);scheduler.unref();
  let passwords=0;
  const server=http.createServer(async(req,res)=>{
    const send=(status,object)=>{
      if(res.writableEnded||res.headersSent)return;
      res.setHeader("Content-Type",Buffer.isBuffer(object)?"application/octet-stream":"application/json; charset=utf-8");
      res.statusCode=status;res.end(Buffer.isBuffer(object)?object:JSON.stringify(object));
    };
    res.setHeader("Cache-Control","no-store");res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");res.setHeader("X-Frame-Options","DENY");res.setHeader("Content-Security-Policy","frame-ancestors 'none'");
    res.setHeader("Cross-Origin-Resource-Policy","same-origin");res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");
    try{
      assert(req.headers.host===endpoint.host,"Unbekannter Host.",400);
      const url=new URL(req.url,origin),method=req.method,path=url.pathname.slice(5);
      assert(url.origin===origin&&["GET","POST","HEAD"].includes(method),"Methode nicht erlaubt.",405);
      if(["/","/index.html"].includes(url.pathname)&&method!=="POST"){
        res.setHeader("Content-Type","text/html; charset=utf-8");res.end(index);return;
      }
      if(url.pathname==="/vorschau.png"&&method==="GET"){
        res.setHeader("Content-Type","image/png");res.end(readFileSync(new URL("../vorschau.png",import.meta.url)));return;
      }
      if(clients.active&&(url.pathname.startsWith("/oauth/")||url.pathname.startsWith("/.well-known/")||url.pathname==="/mcp")){
        limit(req,"oauth",150);
        if(await clients.handle({url,req,res,send,read:rawBytes}))return;
      }
      assert(url.pathname.startsWith("/api/")||url.pathname==="/mcp","Unbekannter Pfad.",404);
      if(req.headers.origin)assert(req.headers.origin===origin,"Unbekannte Herkunft.",403);
      limit(req,"all",1200);
      if(path==="status"&&method==="GET")return send(200,{app:"scrumpro",version:1,services:services.flags});
      if(path==="slack"&&method==="POST")return send(200,await services.slackInbound(req,await rawBytes(req,250000)));
      const cookies=parseCookies(req),bearer=req.headers.authorization;
      const a=bearer?db.authenticate(bearer.replace(/^Bearer /,""),"token"):db.authenticate(cookies[cookieName(origin)],"session");
      const isMCP=url.pathname==="/mcp";
      if(a?.kind==="token"){
        const client=db.get("SELECT client FROM client_tokens WHERE h=?",a.h);
        if(client)assert(isMCP&&clients.valid(client.client),"Nur für das freigegebene MCP-Werkzeug.",403);
      }
      if(bearer||isMCP||path.startsWith("tools")){
        assert(a?.kind==="token","Projekt-Token erforderlich.",401);
        if(isMCP){
          assert(method==="POST","Stateless MCP erwartet POST.",405);
          res.removeHeader("WWW-Authenticate");
          return await mcp(req,res,jsonBody(await rawBytes(req,2000000)),db,a);
        }
        if(path==="tools"&&method==="GET")return send(200,cmds.specs(a.scope==="write"));
        if(path.startsWith("tools/")&&method==="POST"){
          const args=jsonBody(await rawBytes(req,2000000));
          try{return send(200,await cmds.invoke(path.slice(6),db.tools(a,args.project,args.revision),args))}catch(e){throw e.status?e:err(400,e.code?"Befehl abgelehnt.":e.message)}
        }
        assert(method==="GET"&&/^projects(?:$|\/[a-f0-9]{32}(?:\/files\/[a-f0-9]{64})?$)/.test(path)||method==="POST"&&/^projects\/[a-f0-9]{32}\/template$/.test(path)&&a.scope==="write","Token nicht freigegeben.",403);
      }else if(method==="POST"){
        assert(req.headers.origin===origin&&req.headers["x-scrumpro"]==="1","Anfrage nicht bestätigt.",403);
      }
      if(["login","signup","forgot","verify","proof","account/delete"].includes(path))limit(req,"identity",25);
      const upload=/^projects\/[a-f0-9]{32}\/files\/[a-f0-9]{64}$/.test(path),max=a?(path==="projects"?44000000:upload?16000000:18000000):64000;
      let b={};if(method==="POST"){
        if(!upload)assert(req.headers["content-type"]?.startsWith("application/json"),"JSON erwartet.",415);
        const bytes=await rawBytes(req,max);b=upload?bytes:jsonBody(bytes);
      }
      const c={a,path,b,res,cookies,url,method};
      if(method==="POST"&&path==="consent"&&clients.active)return send(200,clients.consent(a,b));
      if(path==="organizations")return send(200,await db.orgs.route(c));
      if(path==="invitation"||path==="projects"||path.startsWith("projects/"))return send(200,await projects(c));
      if(["signup","login","proof","account/delete"].includes(path)){
        assert(passwords<3,"Bitte gleich erneut versuchen.",429);passwords++;
        try{return send(200,await auth(c))}finally{passwords--}
      }
      return send(200,await auth(c));
    }catch(e){send(e.status||400,{error:e.status?e.message:"Anfrage konnte nicht verarbeitet werden.",conflict:e.conflict})}
  });
  server.requestTimeout=90000;
  server.on("close",()=>{clearInterval(scheduler);db.close()});
  return {server,db,services,port,origin,cleanup};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  const {server,port,origin}=createGateway();
  server.listen(port,process.env.BIND||"127.0.0.1",()=>console.log("scrumpro · "+origin));
}
