"use strict"
// No real identity or provider. The local fixture issues tokens only for this process.
const {assert,test,browser,fresh,go,layout,opt,shut,act,create,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c}=require("./probe.cjs")
const {social,menu,key}=require("./webdienst.cjs")
const {createHash,generateKeyPairSync,sign,randomUUID}=require("node:crypto")
const b64=data=>Buffer.from(JSON.stringify(data)).toString("base64url")
test(async()=>{
 const {local}=await import("../gateway/test/lab.mjs")
 const tenant=randomUUID(),settings={GOOGLE_CLIENT_ID:"studio-g",GOOGLE_CLIENT_SECRET:key(),MICROSOFT_CLIENT_ID:"studio-m",MICROSOFT_CLIENT_SECRET:key(),MICROSOFT_TENANT:tenant}
 const session=new Map(),orig=globalThis.fetch
 const issuers={google:"https://accounts.google.com",microsoft:"https://login.microsoftonline.com/"+tenant+"/v2.0"}
 const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048})
 const jwk={...publicKey.export({format:"jwk"}),kid:"fixture",alg:"RS256",use:"sig"}
 const service=url=>Object.entries(issuers).find(([k,v])=>url.startsWith(v+"/"))?.[0]
 globalThis.fetch=async (target,init={})=>{
   const url=new URL(target),svc=service(url.href)
   if(url.hostname==="127.0.0.1")return orig(target,init)
   if(!svc)throw Error("Fremde Verbindung blockiert")
   const issuer=issuers[svc]
   if(url.pathname.endsWith("/.well-known/openid-configuration")){
     return Response.json({issuer,authorization_endpoint:issuer+"/authorize",token_endpoint:issuer+"/token",jwks_uri:issuer+"/jwks",response_types_supported:["code"],id_token_signing_alg_values_supported:["RS256"],subject_types_supported:["public"],code_challenge_methods_supported:["S256"]})
   }
   if(url.pathname.endsWith("/jwks"))return Response.json({keys:[jwk]})
   if(url.pathname.endsWith("/token")){
     const form=new URLSearchParams(init.body),entry=session.get(form.get("code"))
     assert.ok(entry)
     assert.equal(entry.code_challenge,createHash("sha256").update(form.get("code_verifier")).digest("base64url"))
     assert.equal(entry.redirect_uri,form.get("redirect_uri"))
     const iat=Math.floor(Date.now()/1000),claims={iss:issuer,sub:"user-"+svc,aud:entry.client_id,email:svc+"@studio.example",email_verified:true,name:"Teamperson "+svc,nonce:entry.nonce,iat,exp:iat+300}
     const message=b64({alg:"RS256",kid:"fixture",typ:"JWT"})+"."+b64(claims)
     const token=message+"."+sign("RSA-SHA256",Buffer.from(message),privateKey).toString("base64url")
     session.delete(form.get("code"))
     return Response.json({id_token:token,token_type:"Bearer",access_token:key(),expires_in:300})
   }
   throw Error("Abweichende Anmeldung")
 }
 const app=await local(null,settings)
 try{
   const b=await browser(),host=await app.client().signup("Gastgeber"),{project}=await host.project("Leseabend","BUCH")
   for(const provider of Object.keys(issuers)){
     const invite=await host.req("projects/"+project.id+"/invitations",{role:"viewer"})
     const p=await fresh(b,undefined,{url:app.origin+"/"},new URL(invite.link).hash)
     // Only browser redirects to the two synthetic authorization screens are intercepted here.
     await p.context().route(issuers[provider]+"/authorize**",async route=>{
       const u=new URL(route.request().url()),args=Object.fromEntries(u.searchParams)
       assert.equal(args.redirect_uri,app.origin+"/api/auth/"+provider+"/callback")
       assert.equal(args.code_challenge_method,"S256");assert.ok(args.nonce&&args.state)
       assert.equal(args.client_id,settings[provider.toUpperCase()+"_CLIENT_ID"])
       const code=key();session.set(code,args)
       await route.fulfill({contentType:"text/html",body:'<button type="button" id="confirm">Anmeldung im Testprofil</button><script>document.getElementById("confirm").onclick=()=>location.assign('+JSON.stringify(args.redirect_uri+"?"+new URLSearchParams({code,state:args.state}))+')</script>'})
     })
     await act(p,"loginMode","login")
     for(const i of [1,2]){
       if(i===2)await social(p)
       await see(p,sel("loginSSO",provider))
       if(i===1)await layout(p,"anmeldung-"+provider)
       await act(p,"loginSSO",provider)
       await c(p,"#confirm")
       if(i===1){
         await wait(p,"#modalHeading","Einladung von")
         await act(p,"acceptInvite");await wait(p,"#activeProject","Leseabend")
         await menu(p)
       }
       await wait(p,"#modalBody","Teamperson "+provider);await see(p,sel("webOpen",project.id))
       await act(p,"logout");await idle(p)
     }
     assert.equal(session.size,0)
     await p.context().close()
   }
   assert.equal(app.db.get("SELECT count(*) AS n FROM accounts").n,3)
   assert.equal(app.db.doc(project.id).members.length,3)
   console.log("Beide konfigurierten Anmeldewege mit lokaler Authentifizierungsprobe, Einladungsrückkehr und Wiederanmeldung")
 }finally{globalThis.fetch=orig;await app.close()}
})
