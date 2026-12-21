# scrumpro

[Projekt öffnen](https://godmodeai2025.github.io/scrumpro/) · [Dienste selbst betreiben](gateway/README.md) · [Komponenten und Lizenzen](docs/QUELLEN.md) · [Prüfungen](docs/TESTS.md)

Plane ein Produkt als Liste, als Kanban-Board oder in Sprints. Du kannst direkt mit dem fiktiven Projekt „Lesegarten“ experimentieren. Für echte Arbeit legst du über die Projektauswahl ein leeres Projekt oder eine Kopie aus einer Vorlage an.

## Vom Backlog bis zur Retrospektive

1. Lege Karten mit Akzeptanzkriterien, Arbeitsschritten, Verantwortlichen, Terminen und Schätzung an. Bezüge zeigen, welche Arbeit auf andere Karten wartet. Kommentare, Checklisten, Anhänge, Dokumente, Zeiten und Änderungen bleiben an der Karte.
2. Sortiere die Arbeit im Backlog, verschiebe sie in einen Sprint oder begrenze die parallele Arbeit auf dem Board. Du kannst Spalten, Abläufe, Filter und Ansichten an dein Team anpassen. Das Kartenmenü bietet dieselben Wege zum Verschieben ohne Maus.
3. Plane Arbeits- und Abwesenheitstage, vergleiche Kapazität und Umfang, starte den Sprint und behalte offene Arbeit im Blick. Prüfe vor dem Abschluss, was ins Backlog oder den nächsten Sprint zurückgeht.
4. Nutze Auswertung, Review und Retrospektive für den Rückblick. Die aktuelle Lage ergibt sich aus den erfassten Daten. Neue Projekte haben noch keine historische Entwicklung. Berichte kannst du als Datei sichern.
5. Mit Regeln lassen sich wiederkehrende Schritte vereinfachen. Prüfe jeweils die Auswirkungen. Die Assistenz bietet auch lokale Auswertungen an. Für Modellanfragen musst du die Übermittlung eigens freigeben. Ein Vorschlag verändert erst nach deiner Bestätigung die Arbeit.

## Wo das Projekt liegt

- **Lokal** – speichere die vollständige `index.html`, wenn du auch ohne Netz starten willst. Der Browser speichert Projekte, Anhänge und frühere Fassungen in seinem Profil. Profile, Browser, eine heruntergeladene Datei und die Webadresse können unterschiedliche Bestände haben. Exportiere vor einem Wechsel ein ZIP und bewahre es außerhalb des Browsers auf. Löschen der Websitedaten, privates Surfen und Speicherknappheit können die lokale Kopie betreffen.
- **Teamraum** – wähle „Teilen“. Gib den vertraulichen Code, QR-Code oder Link nur an gewünschte Personen weiter. Prüfe die Anfragen und die Rolle vor dem Einlass. Der Host hält den Tab offen und bestätigt Änderungen nach der Speicherung. Eine Trennung kann noch unbestätigte Arbeit unterbrechen. Schon ausgehändigte Daten lassen sich nicht zurückrufen. Verteile daher nur Projekte, die die Empfänger einschließlich Verlauf und Dateien sehen dürfen.
- **Eigener Webdienst** – für dauerhaft gemeinsame Projekte, Konten, Organisationen und maschinenlesbare Schnittstellen gibt es den optionalen [Server](gateway/README.md). Die statische Seite betreibt keinen zentralen Konten-, Mail- oder KI-Dienst. Ein lokales Projekt wird erst durch ausdrückliche Übernahme zu einem Webprojekt. Änderungen zwischen beiden Kopien werden nicht automatisch abgeglichen.

Die direkte Raumverbindung verwendet PeerServer und STUN, auf Wunsch eigenes TURN. Das alternative Relay verwendet iroh über HTTPS. Betroffene Dienste erhalten Verbindungsdaten. Verwende für produktive Sitzungen eine eigene Infrastruktur mit passender Kapazität. Für den lokalen Start sind diese Dienste entbehrlich. Kamera und Mikrofon werden nicht benötigt.

## Werkzeuge und Integrationen

- Über den **Browsertest** prüfst du lokale Voraussetzungen für Speicherung, Dateien und Verbindungen. Eine erfolgreiche Prüfung garantiert keine Verbindung durch ein bestimmtes Netz.
- **WebMCP** stellt in einem kompatiblen Browser das Werkzeug `scrumpro_status` bereit. Öffne das gewünschte Projekt und frage deinen verbundenen Assistenten beispielsweise, wie viele Karten offen oder blockiert sind. Er erhält nur Zähler zu Karten und aktiven Sprints. Der Menüpunkt „WebMCP“ erklärt die Freigabe und zeigt die Verfügbarkeit. Die Bedienung per Tastatur und Maus bleibt unabhängig davon.
- Öffentliche Quellprojekte lassen sich auf Anforderung einlesen. Überprüfe importierte Verweise vor der Übernahme. Private Git-Zugänge, Slack, SMTP, SSO, organisationsweite Kontingente und die getrennte REST-/MCP-Schnittstelle werden nur auf dem eigenen Dienst eingerichtet. Keine Dienstschlüssel in die HTML-Datei eintragen.
- KI-Anfragen und Datenabrufe können Vertrauliches offenlegen und Kosten auslösen. Gib nur Inhalte frei, die der jeweilige Anbieter erhalten darf. Für kritische Entscheidungen immer die Originalkarte und Zahlen heranziehen.

## Entwickeln

Verwende Node.js 24 und die mitgelieferten Sperrdateien. `node tools/build.mjs` baut die einzelne HTML-Datei aus `src`, `assets`, `docs` und `vendor` ohne Netz. `node tools/build.mjs --check` prüft die Bytegleichheit. Der selten benötigte Neubau der Dokument- und Feiertagsressourcen erfolgt nach `npm ci` mit `TZ=UTC node tools/bundle.mjs`. Für die Browserproben nach `npm ci` die beiden Playwright-Browser mit `npx playwright install chromium webkit` bereitstellen und `npm test` ausführen. Die optionalen Diensttests laufen separat im Ordner `gateway`.

Eigener Code unter [MIT](LICENSE). Die eingebetteten Drittkomponenten behalten ihre jeweiligen Lizenzen. Die Feiertagsdaten sind eine Planungshilfe, regionale Ausnahmen und abweichende Arbeitstage bitte selbst prüfen.
