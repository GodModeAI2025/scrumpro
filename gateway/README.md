# Optionaler Webdienst für scrumpro

Die HTML-Datei läuft auch eigenständig. Dieser Dienst stellt dieselbe Datei und die API unter **derselben Webadresse** bereit. Er ist für Teams gedacht, die auch bei geschlossenem Host-Tab weiterarbeiten oder zentrale Konten, Integrationen und Organisationsrechte brauchen. GitHub Pages führt diesen Server nicht aus.

## Start

1. Verwende Node.js 24 mit `node:sqlite`. Behalte `../src/core.js`, `../src/commands.js`, `../index.html`, `../vorschau.png` und den Ordner `gateway` zusammen. Führe hier `npm ci --omit=dev` aus.
2. Für einen isolierten Probelauf startet `ALLOW_SIGNUP=1 npm start` unter `http://127.0.0.1:7464/`. Rufe genau diese Adresse auf. Öffne „Webdienst“, registriere ein Konto, übertrage ein Projekt und erteile dem zweiten Konto über eine Einladung Zugriff. Ohne SMTP nutze einen privaten, manuell übergebenen Einladungslink, sofern keine Adressbestätigung erforderlich ist.
3. Beende die Testinstanz. Lege für den Betrieb einen eigenen Betriebssystembenutzer und ein privates Datenverzeichnis an. Setze `SCRUMPRO_DB` auf einen lokalen absoluten SQLite-Pfad außerhalb des Webroots. Der Standard ist `gateway/data/scrumpro.sqlite`. Der Prozess benötigt Schreibzugriff auf diesen Ordner. Sicherungen einschließlich Anhängen mit einer konsistenten SQLite-Sicherung erstellen, verschlüsselt aufbewahren und die Wiederherstellung erproben.
4. Verwende öffentlich einen eigenen HTTPS-Ursprung ohne Unterpfad, etwa `SCRUMPRO_ORIGIN=https://team.example`. Ein Reverse Proxy reicht die unveränderte Host-Angabe an `BIND` und `PORT` weiter. Standard ist die lokale Schnittstelle. Setze `TRUST_PROXY=1` ausschließlich hinter einem abgeschotteten Proxy, der `X-Real-IP` selbst ersetzt. Setze Größen- und Zeitlimits, nutze TLS und protokolliere keine Header, Links mit Einladungen oder Anfrageinhalte. Beschränke die Registrierung nach Bedarf. Webprojekte und Anhänge liegen beim Betreiber im Klartext.
5. `npm test` führt isolierte Dienstproben aus. Für neue Builds im übergeordneten Projekt auch `npm test` ausführen. Dies ersetzt weder Freigabe und Datenschutzprüfung des jeweiligen Betreibers noch die Abnahme seiner angebundenen Konten.

## Konten und Integrationen

Alle Werte gehören in die private Serverumgebung. Die folgenden Bezeichner sind Variablennamen. Die Beispiele enthalten Platzhalter. Für jede Anbindung nur notwendige Rechte erteilen.

- `ALLOW_SIGNUP=1` öffnet die Registrierung. `SMTP_URL` und `MAIL_FROM` aktivieren den Versand, auch für Bestätigungen und Rücksetzen des Passworts. Für OpenID Connect dienen `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` oder `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` und `MICROSOFT_TENANT` (Mandanten-GUID). Die Rücksprungadresse ist der genaue Ursprung mit `/api/auth/google/callback` bzw. `/api/auth/microsoft/callback`.
- `PROJECT_BYTES` begrenzt die Dateigröße je Projekt insgesamt. Der Standard liegt bei 250.000.000 Bytes. Die Einzelgrenze des Uploads beträgt 16.000.000 Bytes. Projektgröße und Obergrenzen des Reverse Proxy mit den Sicherungspaketen abstimmen.
- `GIT_ALLOWED` enthält eine JSON-Zuordnung wie `{"PROJEKT-ID":["https://github.com/konto/projekt"]}`. Hinterlege je Anbieter einen nur lesenden Schlüssel in `GITHUB_READ_TOKEN`, `GITLAB_READ_TOKEN` oder `BITBUCKET_READ_TOKEN`. Berechtigte Projektmitglieder können Inhalte der freigegebenen Repositories sehen. Der Abruf verändert keine Quellprojekte.
- `SLACK_BOT_TOKEN`, `SLACK_SIGNING_SECRET` und `SLACK_MAPPING` verbinden einen eingerichteten Slack-Bot. Beispiel für die letzte Variable ist `{"team":{"team":"T1","channel":"C1","project":"PROJEKT-ID","users":{"U1":"KONTO-ID"}}}`. Richte eine eigene Zuordnung pro Kanal ein. Binde den Befehl, die Interaktionen und aktivierte Ereignisse an `/api/slack`. Beispielsweise listet `my` offene eigene Karten, `new Testkarte` erstellt eine, `comment #3 Freigegeben` kommentiert. Aktivierte Benachrichtigungen verlassen deinen Server. Prüfe deshalb, wer den Kanal lesen darf.
- `OPENAI_API_KEY` und `AI_PROJECTS` (Projekt-IDs durch Kommas getrennt) schalten Modellanfragen für ausgewählte Projekte frei. Wähle in `AI_MODEL` ein unterstütztes Textmodell deines Anbieterkontos. `AI_CALLS_PER_USER` und `AI_EXTRA_CALLS` (beispielsweise `{"PROJEKT-ID":20}`) steuern lokale Kontingente. Der Dienst nutzt die Responses API. Inhalt und Kosten vor jeder Freigabe prüfen. Aufrufzähler sind keine Anbieterabrechnung.

## Slack einrichten

Verwende eine eigene Slack-App und hinterlege die Geheimnisse ausschließlich am Server. Richte eine einzige eindeutige Zuordnung für jede Kombination aus Workspace und Kanal ein. In `SLACK_MAPPING` kannst du unter mehreren Schlüsseln dasselbe Projekt mit verschiedenen Kanälen verbinden. Das optionale Feld `name` benennt den Kanal im Auswahlfenster. Unter `users` ordnest du jeder Slack-Benutzer-ID ihre eigene interne Konto-ID zu. Verwechsle diese Kennung nicht mit der Rolle oder der Personennummer im Projekt.

1. Aktiviere einen Befehl deiner Wahl, etwa `/scrumpro`, sowie Interaktivität und die Nachrichtenaktionen `create_card` und `append_card`. Ziel ist jeweils `/api/slack` auf der eigenen HTTPS-Domain. Für den Startbereich und die Vorschau abonniere `app_home_opened` und `link_shared`. Hinterlege die eigene Domain für Linkvorschauen. Gib dem Bot nur die für diese Funktionen nötigen Rechte und lade ihn nur in die ausgewählten Kanäle ein.
2. Unter „Teilen“ und „Meldungen und Verbrauch“ entscheidet die Projektleitung, welche Ereignisse in welchen Kanal gehen. Eine gemeinsame Änderung liefert pro Kanal eine Zusammenfassung. Diese Meldungen können auch bei privaten Projekten Titel und Textauszüge preisgeben. Linkvorschauen erscheinen nur bei öffentlichen Projekten. Tägliche und persönliche Meldungen sind getrennt wählbar.
3. Probiere den Befehl mit `my`, `search Buchung`, `new Text prüfen` oder `show #3`. Weitere Aktionen sind `assign #3`, `follow #3`, `edit #3 Neuer Titel`, `comment #3 Noch offen`, `move #3 In Arbeit` und `done #3`. `sprint` zeigt die Planung, `sprint start Woche 3` startet den ausgewählten Sprint und `sprint finish Woche 3` schließt ihn ab. Dabei wandern offene Karten ins Backlog. Nur zugelassene Personen dürfen Änderungen auslösen.
4. Über das Menü einer Kartenmeldung kannst du die Karte übernehmen, abschließen, verschieben, kommentieren oder umbenennen. Eine vorhandene Slack-Nachricht lässt sich über die beiden Nachrichtenaktionen samt Link an eine Karte anhängen oder als neue Karte anlegen. Der Dialog ist zehn Minuten gültig. Prüfe, ob die Nachricht ins Projekt übernommen werden darf.
5. Mit `remind #3 15 Rückfrage` erhältst du nach frühestens 15 Minuten eine Direktnachricht, solange die Karte offen und dein Zugang gültig ist. Du kannst sie um 15 Minuten, eine Stunde oder einen Tag verschieben. Der laufende Dienst prüft jede Minute. Das nächste Datum ersetzt eine frühere Slack-Erinnerung zu derselben Karte.

Für den Betrieb sind ein erreichbarer Endpunkt und eine funktionsfähige Slack-Installation erforderlich. Bei der Abnahme wurden signierte Testanfragen, eine simulierte Slack-API und ein lokaler Mail-Empfänger eingesetzt. Prüfe die Rechte und Laufzeiten in deinem Workspace vor dem Einsatz mit echten Projektdaten. Fehlgeschlagene Kanalmeldungen werden nicht nachträglich versendet.

## Organisation und Abrechnung

Organisationsrollen verwalten Mitglieder, Bereiche und Abrechnung. Die Projektrolle steuert die Arbeit im Projekt. Direkte Rechte und Berechtigungen über ein Team getrennt kontrollieren. Vor einem Transfer die angezeigte Änderung der Zugriffe prüfen.

`ORG_DOMAINS` ordnet bestätigte Maildomänen einer Organisation zu, etwa `{"team.example":"ORGANISATIONS-ID"}`. `EDUCATION_DOMAINS` ist eine kommagetrennte Freigabeliste für einen befristeten Bildungszugang. Trage nur zuvor geprüfte Domänen ein. Beispiel für `ORG_LIMITS`

```json
{"ORGANISATIONS-ID":{"plan":"Team","seats":12,"perUser":40,"cap":400,"extra":{"2026-12":20},"seatCents":0,"support":"https://hilfe.example/","portal":"https://konto.example/","receipts":[]}}
```

Die Angaben werden durch den Betreiber festgelegt. Eine Quittung enthält `id`, `date` (JJJJ-MM-TT), `cents` und eine geschützte `url`. Anträge werden zur Bearbeitung gespeichert. Es gibt keinen eingebauten Zahlungsverkehr. Weder ein Kauf noch ein Supportvertrag entsteht durch ein lokales Kontingent.

## REST und MCP

Lege unter „API-Token“ ein befristetes Token für das benötigte Projekt und die kleinste erforderliche Berechtigung an. Sende es nur als `Authorization: Bearer …` an den eigenen Dienst. `GET /api/projects` liefert die erlaubten Projekte, `GET /api/tools` die Werkzeuge und ihre Eingabeschemata. Ein Aufruf wie `POST /api/tools/work_backlog` mit `Content-Type: application/json` und `{"project":"PROJEKT-ID","limit":25}` gibt Backlog-Karten zurück. Bei Änderungen ist eine aktuelle `revision` erforderlich. Bei einem Konflikt neu lesen und den gewünschten Stand prüfen. Die Rolle des Kontos wird weiterhin berücksichtigt.

`POST /mcp` bietet dieselben Werkzeuge per zustandslosem Streamable HTTP an. Clients senden JSON-RPC und akzeptieren JSON und Event Streams. Ein statisch eingerichteter OAuth-Client kann alternativ mit Zustimmung des Kontos auf ausgewählte Projekte zugreifen. Setze etwa `MCP_CLIENTS={"teamapp":{"name":"Teamwerkzeug","redirects":["https://client.example/oauth/return"]}}`. Metadaten unter `/.well-known/oauth-authorization-server`, Ressource `<Ursprung>/mcp`, Authorization Code mit PKCE S256, `state` und exakter Rücksprungadresse, Umfang `read` oder `write`. Die Endpunkte sind `/oauth/authorize`, `/oauth/token` und `/oauth/revoke`. Fremde Clients werden nicht automatisch registriert. OAuth-Token sind zeitlich begrenzt und nur für den MCP-Endpunkt gültig.

Das viel kleinere WebMCP-Werkzeug im Browser läuft unabhängig von dieser Schnittstelle. Es gibt nur Projektzähler zurück.

## Quellen

[Node SQLite](https://nodejs.org/api/sqlite.html) · [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) · [OpenID Client](https://github.com/panva/openid-client) · [Nodemailer](https://github.com/nodemailer/nodemailer) · [Slack](https://docs.slack.dev/authentication/verifying-requests-from-slack/) · [OpenAI](https://developers.openai.com/api/reference/resources/responses/methods/create/). Die Versionen stehen in `package-lock.json`. Lizenzen siehe [Abhängigkeiten](../docs/ABHAENGIGKEITEN.md).
