# scrumpro prüfen

Die beschriebenen Prüfungen betreffen die Browserfassung vom 21. Dezember 2026. SHA-256 der HTML-Datei ist `63054b93774b337e4517fa43ec5656ae40d4d615a87c057cd016a8e408eec194`. Die Dienstprüfungen benötigen zusätzlich den Quellstand aus demselben Commit.

## Start

Für die Browserprüfungen im Projektordner Node.js 24 und die festgeschriebenen Abhängigkeiten installieren. Der optionale Dienst erhält eine eigene Installation. Für den eigentlichen Start der lokalen HTML-App sind weder Node noch ein Dienst notwendig.

```sh
npm ci
npm ci --prefix gateway
npx playwright install chromium webkit
npm test
node --test tests/kern.test.cjs
npm --prefix gateway test
node tests/browser.cjs --axe
node tests/board.cjs --mobile --webkit --file
node tests/entwuerfe.cjs --crash
node tests/inventar.cjs --tablet --file
node tests/ausdruck.cjs
node tests/ausdruck.cjs --mobile --webkit --file
node tests/webdienst.cjs --webkit
```

Die Programme schreiben ihre Ergebnisse standardmäßig in temporäre Ordner. Mit `QA_OUTPUT` kann man pro Durchlauf einen eigenen Ordner vorgeben. Die Protokolle enthalten synthetische Eingaben. Sie können auch temporäre Links zu Prüfräumen enthalten und gehören nicht in öffentliche Repositories.

## Prüfumfang im Browser

Playwright öffnet isolierte Profile. Standard ist Chromium mit einer lokalen Antwort auf eine Testadresse, `--webkit` wechselt die Engine und `--file` startet die gespeicherte HTML-Datei. `--mobile` prüft schmale Touchansichten, `--axe` ergänzt die ausgewählten Ansichten um automatisierte Barrierefreiheitsprüfungen. Mit `--pages` prüft das Programm die tatsächlich ausgelieferte Seite einschließlich Bytevergleich. Die Dienste prüfen immer einen vom Test selbst gestarteten Server auf dem lokalen Rechner.

| Programm unter `tests/` | Geprüfte Wirkung |
| --- | --- |
| `labor.cjs` und `views.cjs` | GitHub-Ziel, Lizenzdateien, Voraussetzungen, Datenschutz, Hilfe und Navigation durch alle 17 Ansichten |
| `inventar.cjs` | Dynamische Ziele im Beispielprojekt mit Verweis auf den erwarteten Datensatz, zugänglicher Bezeichnung, Größe und ausgelöster Ansicht. In jedem der sechs Profile sind es 268 Ziele in den Hauptansichten, 43 in der Listenansicht und 19 in der Aufgabenansicht. Alle 42 Kalendertage sind enthalten. |
| `browser.cjs` und `bedienung.cjs` | Leeres Projekt, Karten, Markdown, Unteraufgaben, Kanten, Zeiten, Kopien, Archiv, Suche und Befehle. Gespeicherte Werte, Fehler, Rücknahme und echte Downloads. |
| `board.cjs` und `planung.cjs` | Eigene Spalten, Begrenzung der laufenden Arbeit, Sortierungen, Verschieben per Drag-and-drop und ohne Maus, Kapazität, freie Tage, Sprintbeginn, Abschluss mit Übertrag und Kalenderdatei |
| `berichte.cjs` | Abstimmung und Rücknahme, Maßnahmen, Regeln, Statusberichte, Diagramme, CSV, Markdown und A4-Ausgabe in Chromium |
| `ausdruck.cjs` | Gesamtbericht, Sprint und Release, Ein-Tages-Sprint und Wechsel zum Gesamtbestand nach einem Import mit 60 Titeln. Auswertung der tatsächlich gedruckten PDF-Seiten mit PDF.js in Chromium, einschließlich aller erwarteten Kartenkennungen und Titel. WebKit prüft das Drucklayout im Browser. |
| `verwaltung.cjs` | Vorlagen, Arbeitsbereiche, Mitglieder, Markierungen, Favoriten, Import, Archiv, persönliche Erinnerungen und Rücknahme |
| `parallel.cjs` und `kommentare.cjs` | Gleichzeitige Eingaben in zwei Tabs, Änderungen in beide Richtungen, Konfliktentscheidungen, offene Formulare und unabhängige Entwürfe. Abgleich mit den Exporten und mit dem nach erneutem Laden sichtbaren Bestand. |
| `entwuerfe.cjs` und `ausfall.cjs` | Mehrere Fassungen eines Entwurfs, Auswahl und Wiederaufnahme nach einem absichtlich beendeten Chromium-Renderer. Für WebKit wird das Schließen und Wiederöffnen des Tabs untersucht. Beitritt nach Ausfall des Hosts und Abgleich mit dem bestätigten Bestand. |
| `anhaenge.cjs` und `vorschau.cjs` | Lokale Vorschau, Pixel einer PDF-Seite, Dateien in Dokumenten, beschädigte Eingaben, ZIP und frühere Fassungen. Freigabe und Trennung externer Vorschauen mit kontrollierten Antworten. |
| `team.cjs` | Einladungen mit Prüfung des QR-Inhalts, Rollen, Ablehnen, Einlass, Lesen, Bearbeiten, Rückstufung, Entfernen, Dateien und Inhalt der Projektsicherung |
| `assistenz.cjs` und `quellen.cjs` | Lokale Vorschläge, Freigabe vor einer Anfrage, Änderung während der Vorschau, Fehlerantwort, Wiederholungen und gezielte Übernahme. Testdaten für Issues, Branches, Änderungen und Reviews. |
| `webdienst.cjs` und `webbereiche.cjs` | Anmeldung, Webprojekt, Übernahme der lokalen Kopie, Abgleich getrennter Profile, Rechte, Dateigrößen, Organisation, Arbeitsbereiche, Limits und Projektübergabe |
| `anmeldung.cjs`, `zugang.cjs` und `webmeldungen.cjs` | Anmeldung über zwei simulierte Identitätsdienste, Mail-Bestätigung, Freigabe für einen ausgewählten Arbeitsbereich, OAuth mit PKCE, Widerruf, Kanalwahl, Benachrichtigungen und Filter |

Die Inventarprüfung ist auf das mitgelieferte Projekt bezogen. Die übrigen Programme erzeugen zusätzlich bedingte Zustände wie aktive Begrenzungen, offene Konflikte und leere Listen. Alle Bedienelemente können sich durch andere Projektdaten, Rechte und Bildschirmgrößen verändern. Eine bestandene automatisierte Prüfung ersetzt keine Prüfung mit assistiven Technologien am Gerät.

## Verbindungen und Dienste

Bei den Teamprüfungen werden im Standardlauf die Signale lokal vermittelt. Die Übertragung geht über echte Browserkanäle. Für die folgenden optionalen Onlineläufe nutzt das Programm die öffentliche Vermittlung oder bei `--relay` den öffentlichen Testdienst. Ausschließlich erzeugte Testdaten verwenden.

```sh
node tests/team.cjs --mixed --live --mobile
node tests/team.cjs --webkit --mixed --live
node tests/team.cjs --relay --live --webkit --mobile --file
node tests/browser.cjs --pages --axe
```

Für die direkte Verbindung wurden beide Rollenzuordnungen zwischen Chromium und WebKit geprüft. Zwei WebKit-Endpunkte wurden über das Relay geprüft. Alle Profile liefen auf einem Rechner. Erreichbarkeit aus getrennten Unternehmensnetzen, physische Mobilgeräte und die Verfügbarkeit externer Dienste sind gesondert zu prüfen.

Die fünf Kerntests prüfen Regeln, Rechte und atomare Änderungen. Die elf Diensttests in `gateway/test/` prüfen unter anderem SQLite, Konten, Zeitplanung, SMTP, Organisationsgrenzen und die Wirkung von je 92 Werkzeugen über REST und MCP. Der lokale SMTP-Empfänger stellt keine Nachrichten an Dritte zu. Die externen Dienste für Anmeldung, Repository-Zugriff, Dokumentvorschau, Chat und Modellantworten liefern kontrollierte Testantworten. Es wurden weder kostenpflichtige Modellanfragen noch echte Kontobuchungen ausgelöst. Die statische Seite bietet keinen gehosteten Dienst. Für einen eigenen Betrieb gilt die [Anleitung für den Webdienst](../gateway/README.md).

WebMCP wurde ergänzend im installierten Chrome mit aktivierter Vorschaufunktion anhand des tatsächlichen Aufrufs von `scrumpro_status` geprüft. Das Beispielprojekt lieferte zwölf offene, zwei abgeschlossene und zwei blockierte Karten sowie einen aktiven Sprint. Der Aufruf enthält keine Kartentexte.
