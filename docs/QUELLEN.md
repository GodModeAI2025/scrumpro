# Quellen und Lizenzstand

Die App und ihre grafischen Bedienelemente sind Eigenentwicklungen. Das GitHub-Zeichen gehört GitHub, Inc. und verlinkt auf das jeweilige Repository. Siehe https://github.com/logos für die Markenvorgaben.

Die Verbindungslogik stammt aus der eigenen HTML-Projektfamilie und wurde für diese Anwendung angepasst. Grundlage sind https://github.com/GodModeAI2025/mosaikbucht/tree/1af3e040277187173f60c7da43ed26090f3ff06b und https://github.com/GodModeAI2025/orbitrennen/tree/498676e5e1a13c548a56cfce5c71c4b6977c497b. Die eingebundenen Komponenten qrcode-generator 2.0.4 von Kazuhiko Arase und @daviroo/iroh-web 0.1.2 von David Borthwick werden unter ihren MIT-Bedingungen verwendet. TRANSPORT.txt und RELAY-NOTICES.txt enthalten die Lizenztexte und weitere Hinweise der eingebetteten Komponenten. Beide sind über die App offline zugänglich.

Die Gestaltung orientiert sich an den beiden Apple-Design-Leitfäden von Peilin Wu und Emil Kowalski. Die Referenzen und ihre MIT-Hinweise stehen in TRANSPORT.txt. Sie werden bei der Gestaltung herangezogen. Die App verwendet Systemschrift, eigene Piktogramme, native Browsersteuerung und respektiert die Systemeinstellungen für Kontrast und reduzierte Bewegung.

Die optionale Netzvermittlung verwendet das PeerServer-Protokoll (https://github.com/peers/peerjs-server), WebRTC (https://www.w3.org/TR/webrtc/) und auf Wunsch ein iroh-Relay (https://docs.iroh.computer/add-a-relay). Der Betrieb externer Dienste unterliegt deren Bedingungen. Es wird kein Servercode dieser Dienste ausgeliefert.

Entwicklungswerkzeuge sind Node.js (MIT und weitere Komponenten), Playwright (Apache-2.0), axe-core (MPL-2.0), pngjs (MIT) und jsQR (Apache-2.0). Sie sind nicht in die Browserdatei eingebunden.


Die Dokumentansicht verwendet PDF.js von Mozilla unter Apache-2.0. Die Archivverarbeitung verwendet fflate unter MIT. Die separat lizenzierten Feiertagsdaten wurden aus date-holidays erzeugt. Einzelheiten und Lizenztexte stehen in COMPONENTS.txt. Die Komponenten des getrennt installierten optionalen Webdienstes sind im Verzeichnis gateway dokumentiert.

[Versionen und Lizenzen der npm-Pakete](ABHAENGIGKEITEN.md) aus den jeweiligen Sperrdateien.

Die [Chrome-Dokumentation zu WebMCP](https://developer.chrome.com/docs/ai/webmcp) beschreibt die Browser-Schnittstelle, das Freischalten der Vorschaufunktion und die Prüfung der Werkzeuge. Die Hilfe zeigt ein eigenes Beispiel für diese Anwendung.

## Externe Schnittstellen

- Aktive Dokumentvorschau nach Bestätigung. Siehe die Hinweise zu [veröffentlichten Dokumenten](https://support.google.com/docs/answer/183965) und [Dropbox-Links](https://help.dropbox.com/share/force-download). Die Dienste können die Einbettung je nach Freigabe und Browser blockieren. Über „Öffnen“ gelangst du dann direkt zum Anbieter.
- Git-Daten werden über die veröffentlichten Schnittstellen von [GitHub](https://docs.github.com/rest), [GitLab](https://docs.gitlab.com/api/) und [Bitbucket](https://developer.atlassian.com/cloud/bitbucket/rest/intro/) gelesen. Für die Abfragen wird kein Client dieser Dienste mitgeliefert.
- Der optionale Dienst unterstützt [Slack-Dialoge](https://docs.slack.dev/surfaces/modals/) und [interaktive Aktionen](https://docs.slack.dev/reference/interaction-payloads/view-interactions-payload/). Hinweise zu Berechtigungen und Serveranbindung stehen im [Betriebshandbuch](../gateway/README.md).
