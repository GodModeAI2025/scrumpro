// Optional maintenance command. Never executed on a user's visit.
import {readFileSync as file,writeFileSync as save} from "node:fs";
import {gzipSync} from "node:zlib";
import Holidays from "date-holidays";
const url=n=>new URL("../"+n,import.meta.url),read=n=>file(url(n),"utf8").trimEnd();
const compressed=v=>gzipSync(v,{level:9}).toString("base64");
const lib=n=>read("node_modules/"+n);
const countryNames=new Holidays().getCountries("de");
const calendar={};
for(const code of Object.keys(countryNames).sort()){
  const hd=new Holidays(code,{languages:["de","en"],types:["public"]});
  let rows=[];
  for(let year=2023;year<=2040;year++){
    for(const entry of hd.getHolidays(year))if(entry.type==="public")rows.push([entry.date.slice(0,10),entry.name]);
  }
  if(rows.length)calendar[code]=[countryNames[code],rows];
}
save(url("vendor/documents.js"),"// fflate 0.8.4 · MIT / PDF.js 6.5.438 · Apache-2.0 / Feiertagsauswahl CC BY-SA 4.0\n"+
  lib("fflate/umd/index.js")+"\nconst officeResources="+JSON.stringify({
  pdf:compressed(lib("pdfjs-dist/legacy/build/pdf.min.mjs")),
  worker:compressed(lib("pdfjs-dist/legacy/build/pdf.worker.min.mjs")),
  days:compressed(JSON.stringify(calendar))
})+";\n");
save(url("docs/COMPONENTS.txt"),[
  "fflate 0.8.4 · https://github.com/101arrowz/fflate",lib("fflate/LICENSE"),
  "PDF.js 6.5.438 · Copyright Mozilla Foundation · https://github.com/mozilla/pdf.js",lib("pdfjs-dist/LICENSE"),
  "date-holidays 3.40.1 · https://github.com/commenthol/date-holidays",
  "Änderung für scrumpro · Nur landesweite öffentliche Feiertage 2023 bis 2040. Datum und Kurzname, komprimiert.",
  "Die bearbeitete Datensammlung bleibt unter CC BY-SA 4.0 · https://creativecommons.org/licenses/by-sa/4.0/",lib("date-holidays/LICENSE")
].join("\n\n")+"\n");
