// Bind only to a private, ephemeral loopback port. No existing database or keys.
import assert from "node:assert/strict";
import {createServer} from "node:net";
import {once} from "node:events";
import {randomBytes} from "node:crypto";
import {createGateway} from "../server.mjs";
import {D,uid} from "../database.mjs";
export {assert,D,uid};
export const secret=()=>randomBytes(24).toString("base64url");
export async function port(){
  const s=createServer();s.listen(0,"127.0.0.1");await once(s,"listening");
  const p=s.address().port;s.close();await once(s,"close");return p;
}
export async function local(t=null,options={}){
  const n=await port(),env={ALLOW_SIGNUP:"1",PORT:n,SCRUMPRO_DB:":memory:",...options}
  const app=createGateway(env),{origin,server}=app;
  server.listen(app.port,"127.0.0.1");await once(server,"listening");
  const close=async()=>{if(server.listening){server.close();server.closeAllConnections();await once(server,"close")}}
  if(t)t.after(close);
  function client(token=""){
    let session=""
    async function req(path,data,status=200,extra={}){
      const method=data===undefined?"GET":"POST",binary=Buffer.isBuffer(data),form=data instanceof URLSearchParams
      const headers={Accept:"application/json, text/event-stream",...(session?{Cookie:session}:{}),...(token?{Authorization:"Bearer "+token}:{}),
        ...(data!==undefined?{Origin:origin,"X-Scrumpro":"1","Content-Type":form?"application/x-www-form-urlencoded":binary?"application/octet-stream":"application/json"}:{}),...extra}
      const res=await fetch(origin+(path.startsWith("/")?path:"/api/"+path),{method,headers,body:binary||form?data:JSON.stringify(data),redirect:"manual"})
      if(res.headers.has("set-cookie"))session=res.headers.get("set-cookie").split(";")[0]
      const raw=Buffer.from(await res.arrayBuffer()),json=res.headers.get("content-type")?.includes("application/json")?JSON.parse(raw):null
      assert.equal(res.status,status,method+" "+path.split("?")[0]+" erwartet "+status+" erhalten "+res.status+" "+(json?.error?.message||json?.error||""))
      if(res.status===303)return new URL(res.headers.get("location"))
      return json||raw
    }
    let seq=0
    const api={req,get:(path,status)=>req(path,undefined,status),
     rpc:async(method,params,status)=>{const a=await req("/mcp",{jsonrpc:"2.0",id:++seq,method,params},status);if(!status)assert.equal(a.error,undefined);return a.result||a},
     set:v=>session=v,session:()=>session,
     async signup(label){
       const data={name:label,email:label.toLowerCase()+"@studio.example",password:secret()}
       const acc=await req("signup",data)
       Object.assign(api,{id:acc.id,account:acc,data});return api
     },
     async project(title="Studio",code="PRO"){
       const p=D.createProject(title,code,{id:uid(),name:api.data.name})
       return req("projects",{project:p})
     },
     batch:(id,...ops)=>req("projects/"+id+"/batch",{id:uid(),ops}),
     async token(project,scope="read"){return req("tokens",{name:"Studio",project,scope,days:2})}
    }
    return api
  }
  return {...app,client,env,close}
}
export const enroll=async(h,g,id,role)=>{
 const path="projects/"+id+"/invitations",inv=await h.req(path,{role})
 const key=inv.link.split("=").at(-1)
 const info=await g.req("invitation",{key})
 assert.equal(info.status,"pending");assert.equal(info.role,role)
 assert.ok((await h.get(path)).some(i=>i.id===inv.id&&i.opened))
 const result=await g.req("invitation",{key,action:"accept"})
 assert.equal(result.status,"accepted")
 await g.req("invitation",{key,action:"accept"},410)
 const x=await g.get("projects/"+id)
 assert.equal(x.project.members.find(m=>m.id===x.actor).role,role)
 return x.actor
}
