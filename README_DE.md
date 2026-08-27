# Kommentar-Beweise Assistent — Chrome, Version 0.4

Die Erweiterung führt in vier Schritten von der Beweissicherung zu einem kontrollierbaren deutschen Entwurf einer Strafanzeige:

1. Kommentar und öffentlich sichtbares Profil sichern;
2. Kontext per Kontrollkästchen auswählen;
3. ChatGPT manuell fragen und die Antwort zurückkopieren;
4. Anzeigeentwurf prüfen und alle Unterlagen als ZIP exportieren.

Die Oberfläche ist auf eine kompakte mittlere Spalte begrenzt. Es wird jeweils nur der aktuelle Arbeitsschritt angezeigt.

## Aktualisierung einer früheren Version

Ersetzen Sie die Dateien im bereits von Chrome verwendeten Erweiterungsordner und klicken Sie unter `chrome://extensions` auf „Neu laden“. Entfernen Sie die alte Erweiterung nicht, solange Sie dort gespeicherte Fälle noch benötigen.

Version 0.4 verwendet keinen OpenAI-API-Schlüssel und keinen lokalen KI-Assistenten. Gespeicherte Fälle früherer Versionen werden weiter geöffnet.

## Installation

1. Öffnen Sie `chrome://extensions`.
2. Aktivieren Sie den Entwicklermodus.
3. Klicken Sie auf „Entpackte Erweiterung laden“.
4. Wählen Sie den vollständigen Ordner `kommentar-beweise-assistent`.
5. Heften Sie das Erweiterungssymbol an die Chrome-Symbolleiste an.

## Schritt 1: Kommentar und Profil sichern

1. Öffnen Sie die Veröffentlichung und scrollen Sie so, dass Kommentar, Benutzername und hilfreicher Kontext sichtbar sind.
2. Klicken Sie auf das Erweiterungssymbol und dann auf „Kommentar auswählen“.
3. Klicken Sie direkt auf den Kommentartext. „Antworten“, Zeitangaben und Zähler werden automatisch entfernt. Kontrollieren Sie anschließend Kommentartext, Username und Profil-Link.
4. Die Erweiterung erstellt eine Vollansicht und, soweit technisch möglich, einen separaten Ausschnitt des Kommentars. Beide Dateien erhalten eine eigene SHA-256-Prüfsumme.
5. Öffnen Sie das Dossier. Im ersten Schritt können Sie den erkannten Profil-Link kontrollieren und über „Profil öffnen“ aufrufen.
6. Auf der sichtbaren Profilseite klicken Sie erneut auf das Erweiterungssymbol und wählen „Diese Profilseite fotografieren“.

Chrome kann keine Aufnahme einer noch nicht geöffneten Profilseite erstellen. Die Profilseite muss deshalb einmal sichtbar geöffnet werden. Die Erweiterung greift nur auf öffentlich angezeigte Angaben zu und umgeht keine Zugangsbeschränkungen.

## Schritt 2: Kontext auswählen

Sie müssen keinen freien Kontexttext mehr schreiben. Wählen Sie per Kontrollkästchen, ob die Veröffentlichung Israel, jüdische Traditionen, jüdische Kultur, jüdische Geschichte, religiöses Leben oder Antisemitismus/Schoah/Erinnerungskultur behandelte. Die standardmäßig aktivierte Beschreibung Ihrer Tätigkeit als Rabbiner kann abgewählt und die Plattform angepasst werden.

Optional kann ChatGPT um eine begrenzte Recherche zu öffentlich zugänglichen Profilangaben gebeten werden. Zulässig sind nur überprüfbare Angaben mit Quellen-URL. Private Kontaktdaten, Angehörige, Datenbroker, geleakte Daten, Gesichtserkennung und Spekulationen über die bürgerliche Identität sind ausgeschlossen. Nach Änderungen wird die alte Vorprüfung verworfen.

## Schritt 3: ChatGPT manuell verwenden

1. Klicken Sie auf „Anfrage kopieren und ChatGPT öffnen“.
2. Fügen Sie den vorbereiteten Text selbst in ChatGPT ein und senden Sie ihn ab. Eine Webrecherche funktioniert nur, wenn der gewählte ChatGPT-Modus sie unterstützt.
3. Kopieren Sie die gesamte ChatGPT-Antwort.
4. Kehren Sie zum Dossier zurück, fügen Sie die Antwort in das vorgesehene Feld ein und klicken Sie auf „Antwort übernehmen und Anzeige erstellen“.

Die Erweiterung meldet sich nicht bei ChatGPT an, liest keine ChatGPT-Cookies und sendet nichts automatisch. Erst Ihr manuelles Einfügen in ChatGPT übermittelt Daten.

Der vorbereitete Text enthält Kommentar, Kontext, Plattform, Username, Post- und Profil-Link sowie von Ihnen eingetragene öffentliche Profilangaben. Screenshots und Ihre im vierten Schritt gespeicherten persönlichen Kontaktdaten werden nicht in die ChatGPT-Anfrage aufgenommen.

ChatGPT wird um ein deutsches Ergebnis mit klaren Überschriften und einen vorsichtig formulierten Anzeigeentwurf gebeten. Die Erweiterung akzeptiert normalen Text, Markdown und JSON. Wird kein eigener Anzeigeentwurf erkannt, verwendet sie einen lokalen Standardentwurf. Die Antwort bleibt eine abgeleitete Vorprüfung und ist kein Beweis, Rechtsgutachten oder Identitätsnachweis.

## Schritt 4: Anzeige und Export

Ergänzen Sie Name, Anschrift und Kontaktdaten, prüfen und bearbeiten Sie den Entwurf und speichern Sie ihn. Der ZIP-Export kann enthalten:

- `01-strafanzeige-entwurf.txt`;
- `02-dossier-druckansicht.html`;
- `03-beweisverzeichnis.json`;
- `04-chatgpt-vorpruefung.json`;
- Kommentar-Ausschnitt, vollständige Kommentaransicht und Profilaufnahme als PNG.

Öffnen Sie anschließend bei Bedarf [Hass im Netz — Onlinewache Baden-Württemberg](https://portal.onlinewache.polizei.de/de/bw/hass/). Die Erweiterung übermittelt die Anzeige nicht automatisch.

## Wichtige Grenzen

- Antisemitisch, verletzend oder menschenfeindlich bedeutet nicht automatisch strafbar. Die abschließende Bewertung obliegt Polizei, Staatsanwaltschaft, Gericht oder qualifizierter Rechtsberatung.
- Bei unmittelbarer Gefahr für Leben oder Gesundheit nicht auf ChatGPT warten, sondern 110 wählen.
- Original-PNG-Dateien nicht verändern. Für Schwärzungen separate Kopien erstellen.
- Der Exportname folgt dem Muster `Fall-07-Instagram-username-Anzeige.zip`.
- Safari wird in Version 0.4 noch nicht unterstützt.
