// Deterministic one-file build, no network or external commands.
import {readFileSync as file,writeFileSync as save} from "node:fs";
import {gzipSync} from "node:zlib";
const url=n=>new URL("../"+n,import.meta.url),read=n=>file(url(n),"utf8").trimEnd();
const config=JSON.parse(read("src/project.json"));
const js=config.modules.map(m=>read("src/"+m+".js")).join("\n\n");
if(/<\/script\s*/i.test(js))throw Error("Ungültiges Skriptende in Modul");
const values={...config,year:"2026",app:js,config:JSON.stringify(config),vendor:read("vendor/transport.js")+"\n"+read("vendor/documents.js"),
  mark:read("assets/mark.svg"),icon:file(url("assets/mark.svg")).toString("base64"),github:read("assets/github.svg"),
  css:read("src/base.css")+"\n"+read("src/style.css"),content:read("src/content.html"),
  text:[read("LICENSE"),read("docs/TRANSPORT.txt"),read("docs/COMPONENTS.txt"),read("docs/QUELLEN.md")].join("\n\n").replaceAll("&","&amp;").replaceAll("<","&lt;"),
  notices:gzipSync(file(url("docs/RELAY-NOTICES.txt")),{level:9}).toString("base64")};
const html=read("src/shell.html").replace(/@@\{([a-z]+)\}/g,(_,name)=>{
  if(typeof values[name]!=="string")throw new Error(name);
  return values[name];
})+"\n";
if(process.argv.includes("--check")){
  if(file(url("index.html"),"utf8")!==html)throw Error("Ausgabe mit npm run build aktualisieren.");
}else save(url("index.html"),html);
