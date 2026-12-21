"use strict"
const {assert,test,browser,fresh,go,layout,db,save,opt,shut,act,form,submit,wait,see,newCard,tab,idle,snapshot,card,no,yes,sel,c,revision,choices,download,create}=require("./probe.cjs")
const {zipSync,unzipSync}=require("fflate"),{PNG}=require("pngjs")
const hash=b=>require("node:crypto").createHash("sha256").update(b).digest("hex")
const fixture=(name,value,mimeType="application/octet-stream")=>({name,mimeType,buffer:Buffer.from(value)})
function pdf(){
 const page=i=>"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 180] /Resources << /Font << /F1 7 0 R >> >> /Contents "+i+" 0 R >>"
 const stream=(txt,arg="")=>"<< /Length "+txt.length+" "+arg+" >>\nstream\n"+txt+"\nendstream"
 const a=["<< /Type /Catalog /Pages 2 0 R /Names << /EmbeddedFiles << /Names [(Notiz.txt) 8 0 R] >> >> >>",
 "<< /Type /Pages /Count 2 /Kids [3 0 R 4 0 R] >>",page(5),page(6),
 stream("0 0 1 rg 10 5 80 25 re f BT /F1 13 Tf 10 90 Td (Gartenbuch fuer unser Team.) Tj ET"),
 stream("1 0 0 rg 10 5 80 25 re f BT /F1 13 Tf 10 90 Td (Weiterlesen im zweiten Kapitel.) Tj ET"),
 "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
 "<< /Type /Filespec /F (Notiz.txt) /EF << /F 9 0 R >> >>",stream("Die eingebettete Notiz.","/Type /EmbeddedFile")]
 let data="%PDF-1.6\n",pos=[]
 for(const x of a){pos.push(data.length);data+=pos.length+" 0 obj\n"+x+"\nendobj\n"}
 data+="xref\n0 10\n0000000000 65535 f \n"+pos.map(v=>String(v).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size 10 /Root 1 0 R >>\nstartxref\n"+data.length+"\n%%EOF\n"
 return Buffer.from(data)
}
const packageFile=(name,entries)=>fixture(name,zipSync(Object.fromEntries(Object.entries(entries).map(([k,v])=>[k,Buffer.from(v)]))))
function fixtures(){
 const pic=new PNG({width:90,height:60});for(let i=0;i<pic.data.length;i+=4)pic.data.set([24,120,190,255],i)
 const image=PNG.sync.write(pic)
 return [fixture("Probe.pdf",pdf(),"application/pdf"),fixture("Foto.png",image,"image/png"),
   fixture("Wortlaut.md","## Wortlaut\nWir wählen gemeinsam. Gemeinsam gestalten wir das neue Beet.\n<img src='https://invalid.example/probe' />","text/markdown"),
   packageFile("Dokument.docx",{"word/document.xml":'<w:document xmlns:w="urn:test-word"><w:p><w:r><w:t>Ein Lerngarten am Fluss.</w:t></w:r></w:p></w:document>',"word/media/image1.png":image}),
   packageFile("Daten.xlsx",{"xl/sharedStrings.xml":"<sst><si><t>Baum</t></si><si><t>Schule</t></si></sst>","xl/worksheets/sheet1.xml":'<table><row><c t="s"><v>1</v></c><c><v>27</v></c></row></table>'}),
   packageFile("Vortrag.pptx",{"ppt/slides/slide2.xml":"<xml><p>Teil zwei</p></xml>","ppt/slides/slide1.xml":"<xml><p>Teil eins</p></xml>"}),
   packageFile("Material.odt",{"content.xml":"<doc><p>Überschrift</p><p>Eine Frage</p></doc>"})]
}
if(require.main===module)test(async()=>{
 const p=await fresh(await browser())
 await create(p,"Anhänge","ANH")
 await newCard(p,"Materialien");await tab(p,"files")
 const items=fixtures()
 await p.setInputFiles("#newFiles",items);await wait(p,"#modalBody","Material.odt",28000)
 await see(p,"#newFiles:enabled");await layout(p,"anlagen",true)
 let docs=(await db(p)).files
 assert.equal(docs.length,items.length)
 for(const [i,t] of ["zweiten Kapitel",null,"gemeinsam","Lerngarten","Schule\t27","Teil eins\n\nTeil zwei","Überschrift\nEine Frage"].entries()){
   assert.equal(docs[i].title,items[i].name)
   assert.equal(docs[i].digest,hash(items[i].buffer))
   if(t)assert.ok(docs[i].content.includes(t),items[i].name+" Text fehlt. Gelesen: "+docs[i].content.slice(0,100))
 }
 await p.setInputFiles("#newFiles",items[0]);await wait(p,".modal-toast","bereits");await see(p,"#newFiles:enabled")
 assert.equal((await db(p)).files.length,items.length)
 await p.setInputFiles("#newFiles",fixture("leer.txt",""))
 await wait(p,".modal-toast","1 Byte")
 await act(p,"viewFile",docs[0].id);await wait(p,"#pdfNo","1 von 2")
 const rgb=expected=>p.waitForFunction(ch=>{
   const cv=document.querySelector("#pdfPage"),pix=cv.getContext("2d").getImageData(80,cv.height-70,1,1).data
   return pix[ch]>200&&pix[2-ch]<30
 },expected)
 await rgb(2);assert.ok(await p.isDisabled("#pdfPrev"))
 await c(p,"#pdfNext");await wait(p,"#pdfNo","2 von 2");await rgb(0)
 assert.ok(await p.isDisabled("#pdfNext"))
 await c(p,"#pdfPrev");await rgb(2)
 assert.equal((await download(p,"#innerFiles button")).text(),"Die eingebettete Notiz.")
 await layout(p,"pdf",true)
 await c(p,"#extractFile");await wait(p,"#extractText","Team")
 await c(p,"#fileBack");await act(p,"viewFile",docs[1].id)
 await p.waitForFunction(()=>document.querySelector("#previewFile img")?.naturalWidth===90)
 assert.deepEqual((await download(p,sel("saveFile",docs[1].id))).bytes,items[1].buffer)
 await c(p,"#fileBack");await act(p,"viewFile",docs[3].id)
 assert.deepEqual((await download(p,"#innerFiles button")).bytes,items[1].buffer)
 await layout(p,"office",true)
 await c(p,"#fileBack");await act(p,"viewFile",docs[2].id)
 assert.equal(await p.locator("pre.docText img").count(),0)
 await act(p,"removeFile",docs[2].id);await yes(p,"no")
 await c(p,"#fileBack")
 await shut(p);await p.click("#globalSearch");await p.fill("#masterQuery","Notiz.txt")
 await c(p,"#searchResults button");await wait(p,"#modalHeading","Materialien");await shut(p)
 await p.click("#backup")
 const z=await download(p,sel("exportBackup")),j=await download(p,sel("exportDoc"))
 assert.ok(z.name.endsWith(".zip")&&j.name.endsWith(".json"))
 const unzipped=unzipSync(z.bytes),meta=JSON.parse(Buffer.from(unzipped["project.json"]).toString())
 assert.deepEqual(meta.project,j.json().project);assert.deepEqual(meta.project,await db(p))
 for(const f of docs){
   assert.equal(hash(Buffer.from(j.json().files[f.digest],"base64")),f.digest)
   assert.equal(hash(unzipped["files/"+f.digest]),f.digest)
 }
 unzipped["files/"+docs[1].digest][0]^=1
 await p.setInputFiles("#openBundle",fixture("defekt.zip",zipSync(unzipped)))
 await wait(p,".modal-toast","verändert");assert.deepEqual(await db(p),meta.project)
 await shut(p)
 for(const data of [j,z]){
   const label="Kopie aus "+data.name.slice(-3)
   await p.click("#backup");await p.setInputFiles("#openBundle",fixture(data.name,data.bytes))
   await form(p,{copyTitle:label});await layout(p,"import"+data.name.slice(-3));await submit(p);await idle(p)
   await wait(p,"#activeProject",label);await p.reload();await wait(p,"#activeProject",label)
   const copied=await snapshot(p)
   assert.notEqual(copied.id,meta.project.id);assert.deepEqual(copied.files,meta.project.files)
   assert.deepEqual(copied.items,meta.project.items)
   await card(p,"Materialien");await tab(p,"files")
   assert.deepEqual((await download(p,sel("saveFile",docs[0].id))).bytes,items[0].buffer)
   await shut(p)
 }
 const before=await db(p);await card(p,"Materialien");await tab(p,"files")
 await act(p,"viewFile",docs[0].id);await act(p,"removeFile");await yes(p)
 await see(p,"#newFiles");await no(p,sel("viewFile",docs[0].id))
 await shut(p)
 assert.equal((await db(p)).files.length,items.length-1)
 await p.click("#backup");await act(p,"restoreProject");await see(p,"[data-restore]")
 await act(p,"data");await act(p,"restoreProject");await c(p,"[data-restore]")
 await wait(p,"#modalBody",items.length+" Anhänge");await form(p,{copyTitle:"Zurückgeholt"});await submit(p);await idle(p);await wait(p,"#activeProject","Zurückgeholt")
 assert.deepEqual((await snapshot(p)).files,before.files)
 assert.equal((await db(p,"project:"+before.id)).files.length,items.length-1)
 assert.deepEqual(await db(p,"project:"+meta.project.id),meta.project)
 save("resultat.json",{stand:before.rev,anhaenge:docs.map(f=>[f.title,f.content.length,f.size,f.digest])})
})
module.exports={fixtures,fixture}
