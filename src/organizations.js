let orgState,webOrg,pendingOrg="";
const orgRoles={admin:"Leitung",people:"Benutzerverwaltung",billing:"Budgetverwaltung",member:"Mitglied"};
const requestsLabel={education:"Bildungszugang",capacity:"Zusatzkontingent",plan:"Tarifwechsel",cancel:"Kündigung"};
const fmtEuros=cents=>(Number(cents||0)/100).toLocaleString("de-DE",{style:"currency",currency:"EUR"});
const orgCmd=data=>gatewayCall("organizations",{org:webOrg?.id,...data});
const onOrg=fn=>()=>actSafely(fn);
async function previewOrgInvite(key){
  const v=await orgCmd({op:"pass",key});
  pendingOrg=key;
  modal("Organisation beitreten",`<h3>${esc(v.title)}</h3><p>${esc(v.name)} hat dich eingeladen. Gültig bis ${dateText(v.expires)}.</p>
    <p>${account?"Im Team wird dein Anzeigename sichtbar. Du trittst als "+esc(account.email)+" bei.":"Für den Beitritt benötigst du ein Konto bei diesem Webdienst."} Für ein Projekt braucht es eine eigene Freigabe.</p>
    <div class="row"><button id="noThanks">Ablehnen</button>${account?'<button id="orgYes" class="primary">Beitreten</button>':action("loginMode","Anmelden","login","primary")+(serviceCaps.signup?action("loginMode","Konto anlegen","create"):"")}</div>`);
  click("noThanks",onOrg(async()=>{await orgCmd({op:"pass",key,action:"decline"});pendingOrg="";dismiss();toast("Einladung abgelehnt.")}));
  if(account)click("orgYes",onOrg(async()=>{await orgCmd({op:"pass",key,action:"accept"});pendingOrg="";await orgMenu()}));
}
async function orgMenu(id=webOrg?.id){
  if(!account)return cloudMenu();
  const data=await gatewayCall("organizations");
  orgState=data;
  const o=webOrg=data.orgs.find(x=>x.id===id)||data.orgs[0];
  account.projects=await gatewayCall("projects");
  const colleagues=o.members.filter(u=>u.role!=="admin");
  modal("Organisationen im Web",`<div class="line">${selectField("Organisation","orgWebId",data.orgs.map(x=>[x.id,x.title+" · "+orgRoles[x.role]]),o.id)}${action("newCloudOrg","+ Organisation","","primary")}</div>
    ${data.match?action("joinMatched","Mit bestätigter Adresse beitreten · "+data.match.title,data.match.id):""}
    <p>${o.personal?"Privater Bereich deines Webkontos.":"Mitgliederzahl · "+o.count+" · "+orgRoles[o.role]}${o.domain?" · "+esc(o.domain):""}</p>
    <div class="row">${action("cloud","Webkonto")}${o.billing?action("budgetWeb","Budget und Nutzung"):""}${o.access?action("webSpace","+ Arbeitsbereich")+action("policies","Projekte einstellen"):""}
      ${o.people&&!o.personal?action("orgAccess","Mitglieder · "+o.count):""}${!o.personal?(o.access&&o.count===1?action("deleteCloudOrg","Auflösen","","danger"):action("leaveCloudOrg","Austreten","","danger")): ""}</div>
    <h3>Arbeitsbereiche</h3>
    <p class="note">Eigene Uploads beginnen im persönlichen Bereich. Eine Freigabe für einen Arbeitsbereich umfasst auch zukünftige Projekte. Projektzugänge, die direkt erteilt wurden, bleiben separat erhalten.</p>
    ${o.spaces.map(s=>`<section class="well stack"><div class="line"><h3>${esc(s.title)}</h3>${o.access?'<div class="row">'+action("webSpace","Umbenennen",s.id)+(data.orgs.some(x=>x.id!==o.id&&x.access)?action("moveSpace","Bereich übertragen",s.id):"")+(colleagues.length?action("accessSpace","Freigaben",s.id):"")+'</div>':""}</div>
      ${s.projects.map(p=>`<div class="rowItem"><div class="fill">${action("webOpen",p.title,p.id,"bigLink")}<span class="note">${E.roles[p.role]} · Stand ${p.revision}</span></div>
      ${o.access&&p.role==="owner"&&data.orgs.some(x=>x.access&&x.spaces.some(y=>y.id!==s.id))?action("moveProject","Verschieben",p.id):""}
      ${o.access&&D.access[p.role]>=2&&colleagues.length?action("accessProject","Hinzufügen",p.id):""}</div>`).join("")||"<p class=note>Hier sind noch keine Projekte für dich sichtbar.</p>"}</section>`).join("")}
    <details><summary>Kennung für die Serververwaltung</summary>${lineField("Organisation","orgCode",o.id,"readonly")}</details>`,{wide:true});
  on("orgWebId","change",onOrg(()=>orgMenu(textOf("orgWebId"))));
}
function orgEdit(title,content,submit,options={}){
  edit(title,content,async()=>{
    const result=await submit();
    if(result!==false)await orgMenu(result?.id||webOrg.id);
    return false;
  },{wide:true,cancel:()=>actSafely(()=>orgMenu()),...options});
}
function webOrganizationTeam(){
  const o=webOrg,labels={pending:"Offen",accepted:"Angenommen",revoked:"Zurückgezogen",declined:"Abgelehnt"};
  edit(o.title+" · Team",`<div class="stack tight">
    <p class="note">Leitungen erhalten in allen Projekten des Bereichs Verwaltungsrechte. Benutzerverwaltung und Budgetverwaltung haben ohne Freigabe keinen Zugriff auf die Inhalte.</p>
    ${o.members.map(user=>`<div class="rowItem"><div class="fill"><b>${esc(user.name)}</b><p>${orgRoles[user.role]}${account.id===user.id?" · Du":""}</p></div>
      ${account.id!==user.id&&(o.access||user.role==="member")?action("webColleague","Verwalten",user.id):""}</div>`).join("")}
    <h3>Neues Mitglied einladen</h3>
    <p>Ein einmaliger Link läuft nach 30 Tagen ab. Wer ihn erhält, kann mit einem eigenen Konto beitreten. Teile ihn nur persönlich.</p>
    ${serviceCaps.smtp&&account.verified?'<label>Per E-Mail versenden, optional<input type="email" id="orgEmail"></label>':""}
    <details><summary>Einladungen · ${o.passes.length}</summary>${o.passes.map(p=>`<div class="rowItem"><div class="fill"><b>${esc(p.address||"Direktlink")} · ${p.status==="pending"&&p.expires<=Date.now()?"Abgelaufen":labels[p.status]}</b><p>${dateText(p.created)} · ${p.opened?"Geöffnet "+dateText(p.opened):"Ungeöffnet"}</p></div>${p.status==="pending"&&p.expires>Date.now()?action("webRevoke","Zurückziehen",p.id):""}</div>`).join("")}</details></div>`,async()=>{
    const address=$("orgEmail")?.value.trim();
    if(address&&!await askConfirm("Einladung per E-Mail senden?",address+" erhält eine Einladung in „"+o.title+"“.","Senden",false))return false;
    const pass=await orgCmd({op:"invite",email:address,send:!!address});
    modal("Persönlicher Link",`<p>${pass.sent?"Dem Mailserver übergeben. ":""}Nur jetzt im Klartext sichtbar.</p>${lineField("Einladung","orgLink",pass.link,"readonly")}
      <div class="row"><button id="copyPass" class="primary">Kopieren</button>${action("orgs","Zur Organisation")}</div>`);
    click("copyPass",()=>copyText(pass.link,"Link kopiert.",$("orgLink")));return false;
  },{cta:"Einladung erstellen",cancel:()=>actSafely(()=>orgMenu()),wide:true});
}
function webBudget(){
  const o=webOrg,b=o.budget,prices=b.seats*b.cents;
  orgEdit("Verbrauch · "+o.title,`<p>${esc(b.period)} · ${esc(b.plan)}</p>
    <div class="two">${spark("Aktive Plätze",b.seats+(b.max?" / "+b.max:""),"Je schreibendem Konto ein Platz") +spark("KI-Anfragen",b.used+" / "+b.allowed,"Davon "+b.bonus+" zusätzliche Anfragen verfügbar im Kontingent")}</div>
    ${progress(b.used,b.allowed,"Monatskontingent")}
    ${b.cents?"<p>Planung nach Plätzen · "+fmtEuros(prices)+" bei "+fmtEuros(b.cents)+" je Platz.</p>":""}
    ${b.members.length?tableGrid(["Mitglied","Modell","Anfragen","Tokens"],b.members.map(r=>[r.name,r.model,r.calls,r.tokens])):""}
    <div class="row">${action("orgCSV","Nutzung als CSV")}${action("requestPlan","Änderung anfragen")}${b.portal?infoURL({url:b.portal,title:"Zahlungsmittel beim Anbieter"}):""}${b.support?infoURL({url:b.support,title:"Support öffnen"}):""}</div>
    <p class="note">Für diesen Dienst gelten die Limits des Betreibers. Zusätzlich kann die Verwaltung ein niedrigeres Anfragelimit setzen. Null hebt die eigene Begrenzung auf. Dein persönlicher API-Schlüssel wird separat verwaltet.</p>
    <div class="two">${numberField("Monatsbudget in Euro","webBudget",(o.config.cents||0)/100,0,1e8,.01)}${numberField("Maximale Anfragen pro Monat","webLimit",o.config.limit||0)}</div>
    ${lineField("Ansprechperson für das Budget","orgContact",o.config.contact||"",'maxlength="100"')}
    <details><summary>Bildungszugang</summary>
      <p>Für freigeschaltete Bildungseinrichtungen. Die Adresse muss alle sechs Monate erneut bestätigt werden. In dieser Zeit stehen bis zu 150 Anfragen je aktivem Platz und maximal 1.500 je Monat im gemeinsamen Kontingent zur Verfügung.</p>
      ${b.until?"<p>Gültig bis "+dateText(b.until)+"</p>"+action("eduEnd","Bildungszugang beenden"):orgState.edu?action("eduStart","Bildungszugang aktivieren"):'<p>Hinterlege eine bestätigte Adresse einer zugelassenen Einrichtung oder frage die Freischaltung an.</p>'}
      ${serviceCaps.smtp?action("verifyEmail","Bestätigung erneut anfordern"):""}</details>
    <details><summary>Belege und Anfragen</summary>
      ${b.receipts.map(r=>'<p>'+fmtDay(r.date,true)+" · "+fmtEuros(r.cents)+" · "+(r.url?infoURL({url:r.url,title:r.id}):esc(r.id))+'</p>').join("")||"<p>Keine Belege hinterlegt.</p>"}
      ${o.requests.map(r=>'<p>'+dateText(r.at)+' · '+requestsLabel[r.kind]+' · '+r.amount+' '+esc(r.note)+'</p>').join("")}</details>`,
  ()=>orgCmd({op:"budget",cents:Math.round(Number(textOf("webBudget"))*100),limit:+textOf("webLimit"),contact:textOf("orgContact")}));
}

async function handleOrganization(act,id){
  const o=webOrg;
  const refresh=async b=>{await orgCmd(b);await orgMenu()};
  switch(act){
    case "orgs":return orgMenu(id||undefined);
    case "newCloudOrg":return orgEdit("Organisation anlegen",lineField("Name","orgNewName","","required maxlength=90"),()=>orgCmd({op:"new",title:textOf("orgNewName")}));
    case "joinMatched":if(await askConfirm("Organisation beitreten?","Die bestätigte Adresse gehört zur freigegebenen Domäne. Dein Anzeigename wird für die Verwaltung sichtbar.","Beitreten",false)){await orgCmd({op:"match",org:id});await orgMenu(id)}return;
    case "orgAccess":return webOrganizationTeam();
    case "budgetWeb":return webBudget();
    case "orgCSV":{
      const b=o.budget,lines=[["Monat","Organisation","Name","Modell","Anfragen","Tokens"],...b.members.map(r=>[b.period,o.title,r.name,r.model,r.calls,r.tokens])];
      return download(csv(lines),"Kontingent-"+b.period+".csv","text/csv;charset=utf-8");
    }
    case "requestPlan":return orgEdit("Anfrage an die Serververwaltung",
      selectField("Anliegen","orgTopic",Object.entries(requestsLabel))+
      selectField("Zusätzliche Anfragen","orgExtra",[[0,"Keine"],[250,"250"],[1000,"1.000"],[5000,"5.000"]])+
      textField("Bemerkung","orgNote","",3,'maxlength="400"')+
      '<p class="notice">Die Anfrage wird beim Betreiber dieser Instanz hinterlegt. Nur der Betreiber kann den Tarif ändern. Eine Zahlung oder Vertragskündigung findet hier nicht statt.</p>',
      ()=>orgCmd({op:"request",kind:textOf("orgTopic"),amount:+textOf("orgExtra"),note:textOf("orgNote")}),{cta:"Anfrage hinterlegen"});
    case "eduStart":case "eduEnd":{
      if(await askConfirm("Bildungszugang ändern?","Die neue Berechnung gilt sofort für alle gemeinsam genutzten KI-Anfragen dieser Organisation.","Anwenden",false))await refresh({op:act==="eduStart"?"education":"cancelEducation"});return;
    }
    case "webRevoke":if(await askConfirm("Einladung zurückziehen?","Der Link wird ungültig.","Zurückziehen"))await refresh({op:"revoke",id});return;
    case "webColleague":{
      const u=o.members.find(u=>u.id===id);
      return orgEdit(u.name+" · Mitgliedschaft",
        (o.access?selectField("Rolle im Bereich","orgRole",Object.entries(orgRoles),u.role):"")+
        '<p>Beim Entfernen enden die Zugänge aus der Organisation. Direkte Projektzuordnungen bleiben bestehen. Prüfe sie im jeweiligen Projekt.</p>',
        async()=>{
          const role=textOf("orgRole");
          if(role==="admin"&&!await askConfirm("Gesamten Bereich freigeben?",u.name+" darf alle Projekte dieser Organisation öffnen und verwalten.","Freigeben",false))return false;
          return orgCmd({op:"member",user:u.id,role});
        },{readonly:!o.access,left:action("removeColleague","Entfernen",id,"danger")});
    }
    case "removeColleague":if(await askConfirm("Mitglied entfernen?","Bereichsrechte werden entzogen. Direkt erteilte Zugänge bleiben erhalten.","Entfernen"))await refresh({op:"remove",user:id});return;
    case "leaveCloudOrg":case "deleteCloudOrg":{
      const end=act==="deleteCloudOrg";
      if(await askConfirm(end?"Leere Organisation auflösen?":"Organisation verlassen?",o.title+" · "+(end?"Auch alle Anfragen, Einladungen und Einstellungen werden entfernt.":"Bereichsrechte entfallen. Direkt erteilte Zugänge bleiben."),end?"Auflösen":"Verlassen"))await refresh({op:end?"delete":"leave"});return;
    }
    case "webSpace":return orgEdit(id?"Bereich umbenennen":"Neuer Arbeitsbereich",lineField("Name","spaceWebTitle",o.spaces.find(s=>s.id===id)?.title||"","required maxlength=90"),
      ()=>orgCmd({op:"space",space:id,title:textOf("spaceWebTitle")}));
    case "policies":return orgEdit("Projekte gemeinsam einstellen",'<p class="notice">Diese Auswahl ersetzt die jeweilige Einstellung aller aktiven Webprojekte in „'+esc(o.title)+'“. Die Verarbeitung bleibt lokal im jeweiligen Browser. Für diese beiden Funktionen werden keine API-Daten verschickt.</p>'+
      checkField("Bezüge in neuen Texten erkennen","detectAuto",false)+checkField("Kernsätze neuer Anhänge ermitteln","summarizeAuto",false),
      async()=>await askConfirm("Projekte gemeinsam ändern?","Einzelne Einstellungen lassen sich später im Projekt wieder anpassen.","Übernehmen",false)&&orgCmd({op:"settings",autoDeps:$("detectAuto").checked,autoSummary:$("summarizeAuto").checked}));
    case "accessProject":case "accessSpace":{
      const s=act==="accessSpace"&&o.spaces.find(s=>s.id===id),people=o.members.filter(u=>u.role!=="admin");
      const title=s?s.title:o.spaces.flatMap(s=>s.projects).find(p=>p.id===id).title;
      return orgEdit("Freigabe · "+title,(s?'<p>Für alle aktuellen und künftigen Projekte des Bereichs. Direkte Vergaben bestehen weiter.</p>'+tableGrid(["Bereichszugang","Rolle"],s.users.map(x=>[x.name,E.roles[x.role]])):"<p>Direkte Projektfreigabe. Dieses Mitglied benötigt keine Einladung.</p>")+
        selectField("Mitglied","orgMember",choices(people))+selectField("Projektzugang","accessMode",[["viewer","Lesen"],["editor","Bearbeiten"],...(s?[["","Bereichsfreigabe entfernen"]]:[])]),async()=>{
          const user=textOf("orgMember"),role=textOf("accessMode"),name=people.find(u=>u.id===user).name;
          if(!await askConfirm("Rechte bestätigen?",name+" · "+(E.roles[role]||"Freigabe entfernen")+" · "+title,"Anwenden",false))return false;
          return orgCmd({op:"assign",user,role,...(s?{space:id}:{project:id})});
        });
    }
    case "moveSpace":case "moveProject":{
      const whole=act==="moveSpace",source=o.spaces.find(s=>whole?s.id===id:s.projects.some(p=>p.id===id));
      const targets=orgState.orgs.filter(q=>q.access&&(!whole||q.id!==o.id)).flatMap(q=>whole?[[q.spaces[0].id,q.title]]:q.spaces.filter(t=>t.id!==source.id).map(t=>[t.id,q.title+" · "+t.title]));
      return orgEdit(whole?"Arbeitsbereich übertragen":"Webprojekt verschieben",selectField(whole?"Organisation":"Zielbereich","transferWeb",targets)+
        '<p>Direkte Mitgliedschaften bleiben. Offene Projekteinladungen verfallen.'+(whole?" Bestehende Bereichsfreigaben enden.":"")+"</p>",async()=>{
          const opts={op:act,to:textOf("transferWeb"),...(whole?{space:id}:{project:id})};
          const res=await orgCmd(opts);
          const preview=res.projects.map(p=>"<h3>"+esc(p.title)+"</h3>"+(p.changes.length?tableGrid(["Mitglied","Bisher","Neu"],p.changes.map(x=>[x.name,E.roles[x.from]||"–",E.roles[x.to]||"–"])):"<p>Keine Änderung der Rollen.</p>")).join("");
          if(await decide("Zugriff nach der Übertragung",preview||"<p>Der Bereich ist leer.</p>",[["no","Abbrechen"],["yes","Übertragen","primary"]])!=="yes")return false;
          return orgCmd({...opts,approve:res.check});
        },{cta:"Rechte prüfen"});
    }
    default:return false;
  }
}
