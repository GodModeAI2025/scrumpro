import {createServer} from "node:net"
import {once} from "node:events"
// Receive mail in memory on a loopback socket. Do not connect any real mailbox.
export async function collector(t){
 const received=[],s=createServer(c=>{
   c.setTimeout(5000,()=>c.destroy())
   const reply=a=>c.write(a+"\r\n")
   let value="",data=false,raw="",to=[]
   reply("220 private.example ESMTP")
   c.on("data",chunk=>{
     value+=chunk.toString()
     let pos
     while((pos=value.indexOf("\r\n"))>=0){
       const line=value.slice(0,pos);value=value.slice(pos+2)
       if(data){
         if(line!=="."){raw+=line+"\r\n";continue}
         const sep=raw.indexOf("\r\n\r\n")
         const header=raw.slice(0,sep),payload=raw.slice(sep+4)
         const text=/encoding: base64/i.test(header)?Buffer.from(payload,"base64").toString():Buffer.from(payload.replace(/=\r\n/g,"").replace(/=([0-9a-f]{2})/ig,(_,n)=>String.fromCharCode(parseInt(n,16))),"binary").toString()
         received.push({header,text,to});reply("250 OK");data=false;raw="";to=[];continue
       }
       if(line.startsWith("RCPT TO:"))to.push(line.slice(8).trim())
       if(line.startsWith("EHLO")){reply("250-localhost");reply("250 8BITMIME")}
       else if(line==="DATA"){reply("354 Start mail input");data=true}
       else if(line==="QUIT"){c.end("221 Bye\r\n");return}
       else reply("250 OK")
     }
   })
 })
 s.listen(0,"127.0.0.1");await once(s,"listening")
 t.after(()=>s.close())
 return {received,options:{SMTP_URL:"smtp://127.0.0.1:"+s.address().port,MAIL_FROM:"studio@studio.example"}}
}
