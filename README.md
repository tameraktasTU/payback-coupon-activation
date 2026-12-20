<p align="center">
  <img src="icons/icon-96.png" width="80" height="80" alt="PAYBACK Coupon Activation">
</p>

# PAYBACK Coupon Activation

**PAYBACK-Coupons gesammelt aktivieren – mit einem Klick und übersichtlichem Live-Fortschritt.**

Diese Firefox-Erweiterung erkennt offene Coupons auf der PAYBACK-Couponseite und aktiviert sie automatisch in kleinen Batches. Sie nutzt deine bestehende Anmeldung im Browser und zeigt dir während des Laufs, wie viele Coupons bereits aktiviert sind, noch offen sind oder nicht bestätigt werden konnten.

**[Für Firefox installieren](https://addons.mozilla.org/de/firefox/addon/payback-coupon-activation/)** · [PAYBACK-Couponseite öffnen](https://www.payback.de/coupons)

## Funktionen

- **Gesammelt aktivieren:** Verarbeitet bis zu fünf Coupons gleichzeitig mit kurzem Abstand zwischen den Klicks und prüft das Ergebnis für jeden Coupon einzeln. Nur ein sichtbarer Aktiviert-Status am Button oder ein neu erschienener Aktiviert-Hinweis auf derselben Karte zählt als Bestätigung.
- **Nachgeladene Coupons finden:** Wenn eindeutige Seitenzähler fehlen, scrollt die Erweiterung bis zum stabilen Seitenende, um weitere Coupon-Karten zu erfassen. Auch gleichartige Coupons werden einzeln gezählt.
- **Fortschritt live verfolgen:** Vor dem Start zeigt der Balken den Anteil der bereits aktivierten Coupons. Während des Laufs zeigt er, wie viele Aktivierungen im aktuellen Lauf bestätigt wurden. Nach den ersten verarbeiteten Coupons schätzt die Erweiterung die Restzeit.
- **Teilnahme-Coupons erkennen:** Unterstützt neben „Jetzt aktivieren“ und „Aktivieren“ auch „Jetzt teilnehmen“ und „Teilnehmen“, sofern diese im Coupon-Kontext stehen.
- **Coupons mit Code berücksichtigen:** Öffnet „Zur Code-Eingabe“ standardmäßig einmal pro Coupon und Seitenaufruf. Die Eingabe des Codes bleibt manuell; das Öffnen zählt nicht als erfolgreiche Aktivierung.
- **Automatisch abschließen:** Beendet den Lauf, sobald keine offenen Aktivierungen mehr erkannt werden. Ein Lauf lässt sich über „Stoppen“ abbrechen und hat eine Zeitgrenze von vier Minuten.
- **Seitenzähler aktualisieren:** Lädt die Seite standardmäßig 1,5 Sekunden nach einem fehlerfreien Abschluss automatisch ohne Cache neu. Bei manueller Code-Eingabe, Abbruch, Fehlern oder ohne erkannte Coupons erfolgt kein automatisches Neuladen.

## Installation

### Über Mozilla Add-ons

1. Öffne [PAYBACK Coupon Activation auf Mozilla Add-ons](https://addons.mozilla.org/de/firefox/addon/payback-coupon-activation/).
2. Füge die Erweiterung zu Firefox hinzu und bestätige die angezeigten Berechtigungen.

Die Mindestversionen des Quellstands in diesem Repository sind **Firefox 140** auf dem Desktop und **Firefox 142** auf Android. Die auf Mozilla Add-ons angebotene Version kann vom Quellstand abweichen.

### Lokal zum Entwickeln oder Testen

1. Lade das Repository herunter und entpacke es oder klone es auf deinen Rechner.
2. Öffne in Firefox auf dem Desktop `about:debugging#/runtime/this-firefox`.
3. Wähle **„Temporäres Add-on laden…“** und öffne die Datei `manifest.json` im Projektordner.

Die temporäre Installation gilt bis zum nächsten Firefox-Neustart. Für eine dauerhafte Installation verwende die Version von Mozilla Add-ons. Die Datei mit der Endung `-unsigned.xpi` im Ordner `dist/` ist ein unsigniertes Paket.

## Verwendung

1. Öffne die [PAYBACK-Couponseite](https://www.payback.de/coupons) und melde dich bei PAYBACK an.
2. Lass den PAYBACK-Tab geöffnet und klicke auf das Symbol der Erweiterung.
3. Klicke auf die blaue Schaltfläche, etwa **„16 Coupons aktivieren“**. Wenn noch keine Coupons sichtbar sind, wähle **„Coupons suchen“**.
4. Verfolge den Fortschritt im Popup oder direkt auf der Seite. Mit **„−“** und **„+“** verkleinerst oder vergrößerst du die Anzeige auf der Seite. Du kannst den Vorgang in beiden Ansichten stoppen.
5. **„Letzter Lauf“** zeigt das gespeicherte Ergebnis auch nach dem Neuladen an. Über das Papierkorbsymbol löschst du diese Zusammenfassung.

Über **„PAYBACK-Couponseite öffnen“** im Popup kannst du die Coupon-Übersicht direkt in einem neuen Tab öffnen.

Ein Lauf startet nur durch deinen Klick. Auch nach dem automatischen Neuladen beginnt keine neue Aktivierung von selbst. Mit **„Erneut prüfen“** kannst du einen weiteren Lauf anstoßen.

### Einstellungen

Öffne die Einstellungen über das Zahnrad oben rechts. Mit dem Zurück-Pfeil oder der Escape-Taste kommst du zur Übersicht zurück. Alle drei Optionen sind standardmäßig eingeschaltet. Änderungen gelten ab dem nächsten Start.

- **Teilnahme-Coupons** schließt Coupons mit „Jetzt teilnehmen“ oder „Teilnehmen“ ein. Bei ausgeschalteter Option überspringt die Erweiterung diese Coupons und zählt nur die erkannten automatischen Aktivierungen. Die Anzeige kann dann von den PAYBACK-Zählern abweichen.
- **Code-Eingaben öffnen** öffnet die Eingabe einmal pro Coupon. Bei ausgeschalteter Option bleibt der Hinweis auf die manuelle Eingabe sichtbar.
- **Nach Erfolg automatisch neu laden** aktualisiert die PAYBACK-Zähler nach 1,5 Sekunden. Bei ausgeschalteten Teilnahme-Coupons oder manueller Code-Eingabe bleibt die Seite geöffnet.

### Fehlgeschlagene Aktivierungen

Klappe den Hinweis unter der Fortschrittsanzeige auf, um die betroffenen Coupons zu sehen. Die Erweiterung unterscheidet zwischen einem fehlgeschlagenen Klick und einer fehlenden Bestätigung nach einem Klick.

Mit **„1 Coupon erneut aktivieren“** oder der entsprechenden Anzahl wiederholst du nur die betroffenen Aktivierungen. Die Erweiterung klickt ausschließlich auf noch eindeutig erkennbare Buttons derselben Karten. Frühere Erfolge bleiben erhalten. Für eine vollständige Suche wähle **„Alle erneut prüfen“**.

Die Fehlerliste bleibt nur im aktuellen Tab bis zum nächsten vollständigen Lauf oder Neuladen verfügbar.

### Coupons mit Code-Eingabe

Bei Coupons mit **„Zur Code-Eingabe“** öffnet die Erweiterung die Eingabe bei eingeschalteter Option einmal. Du musst den benötigten Code selbst eingeben. Diese Coupons werden vom automatischen Aktivierungsziel abgezogen und im Abschlussstatus separat genannt. Bis zum Neuladen wird dieselbe Code-Eingabe auch bei einem erneuten Lauf nicht nochmals geöffnet.

## Datenschutz und Berechtigungen

Die Erweiterung arbeitet innerhalb der PAYBACK-Webseite und nutzt deine bestehende Browser-Sitzung. Sie liest oder speichert keine Zugangsdaten, enthält kein Tracking und sendet keine persönlichen Daten an externe Dienste. Die Aktivierung selbst erfolgt über die PAYBACK-Webseite.

Firefox speichert die Einstellungen und eine einzige Zusammenfassung lokal im Browserprofil. Sie enthält Zeitpunkt, Status und Zähler des letzten Laufs, keine Coupon-Texte, Codes oder Kontokennungen. Die Zusammenfassung ist profilweit und kann daher auch von einem anderen PAYBACK-Tab stammen. Private Fenster zeigen und speichern keine Zusammenfassung.

Die Berechtigungen sind in [`manifest.json`](manifest.json) festgelegt:

| Berechtigung | Zweck |
| --- | --- |
| Zugriff auf `https://www.payback.de/*` und `https://payback.de/*` | Coupon-Karten und Status auf PAYBACK lesen sowie die Aktivierungsbuttons betätigen. |
| `scripting` | Die Inhaltsskripte bei Bedarf im geöffneten PAYBACK-Tab nachladen. |
| `storage` | Einstellungen und die letzte Zusammenfassung lokal in Firefox speichern. |

Das Manifest deklariert ausdrücklich, dass keine Datenerhebung erforderlich ist (`data_collection_permissions.required: ["none"]`).

## Häufige Fragen

### Warum ändern sich PAYBACKs Zähler während des Laufs nicht?

PAYBACK aktualisiert seine Zähler teilweise erst nach einem Neuladen. Die Erweiterung verwendet deshalb die beim Start erkannten Werte als Ausgangsbasis und berechnet ihren Fortschritt selbst. Bei **„Code-Eingabe offen“** bleibt die Seite geöffnet. Lade sie erst nach der Eingabe selbst neu, um die Zähler zu aktualisieren.

### Das Popup fordert mich auf, die Couponseite zu öffnen.

Wechsle zur PAYBACK-Couponseite und öffne das Popup dort erneut. Die Erweiterung bezieht sich auf den aktuell ausgewählten Tab.

### Das Popup meldet „Keine Coupons erkannt“.

Prüfe, ob du angemeldet bist und die Übersicht vollständig geladen ist. Auch eine leere Übersicht kann diese Meldung auslösen. Ohne erkennbare Coupons kann die Erweiterung nicht bestätigen, dass alle aktiviert sind.

### Eine Aktivierung wurde nicht bestätigt oder die Verbindung ist fehlgeschlagen.

Prüfe, ob du noch angemeldet bist und die Couponseite vollständig geladen ist. Lade den PAYBACK-Tab neu und starte anschließend erneut. Falls das automatische Neuladen fehlschlägt, kannst du die Seite auf dem Desktop mit **Strg + F5** manuell neu laden.

Die Erkennung hängt von der Struktur und den Beschriftungen der PAYBACK-Webseite ab. Änderungen an der Webseite können Anpassungen an der Erweiterung erforderlich machen.

## Entwicklung

Die Erweiterung verwendet **JavaScript, HTML und CSS** mit **WebExtension Manifest V3**. Es gibt keinen Build-Schritt, keinen Bundler und keine Minifizierung. Die Erweiterungsdateien können direkt als temporäres Add-on geladen werden.

### Projektstruktur

```text
.
├── manifest.json       # Metadaten, Berechtigungen und Skriptregistrierung
├── content/
│   ├── detection.js    # Karten, Buttons und Erkennungsmerkmale
│   ├── counters.js     # PAYBACK-Seitenzähler
│   ├── verification.js # Aktivierungsbestätigung
│   ├── activation.js   # Verarbeitung in kleinen Gruppen
│   ├── overlay.js      # Fortschrittsanzeige auf der Seite
│   └── controller.js   # Ablauf, Nachrichten und Wiederholungen
├── background.js       # Symbol-Badge und kontrolliertes Neuladen des Tabs
├── popup.html          # Oberfläche der Erweiterung
├── popup.css           # Gestaltung des Popups
├── popup.js            # Popup-Steuerung und Kommunikation mit dem Tab
├── icons/              # Erweiterungssymbole
├── tests/              # Automatisierte Tests mit Node.js
└── dist/               # Gepackte Erweiterung
```

### Tests ausführen

Die Tests verwenden den integrierten Test-Runner von Node.js und benötigen keine zusätzlichen npm-Pakete. Führe im Projektordner aus:

```sh
node --test tests/background.test.cjs tests/content.test.cjs tests/popup.test.cjs
```

Die Tests simulieren unter anderem unveränderte PAYBACK-Zähler, nachgeladene Coupons und Coupons mit Code, fehlgeschlagene Aktivierungen, Abbrüche und das automatische Neuladen. Sie prüfen auch die Einstellungen, gezielte Wiederholungen, lokale Zusammenfassungen und die Kommunikation zwischen Popup, Inhaltsskript und Hintergrundskript. Ein Test auf der echten PAYBACK-Webseite bleibt für Änderungen an der Coupon-Erkennung sinnvoll.

### Fehler melden und beitragen

Beschreibe bei einer Fehlermeldung deine Firefox-Version, die Version der Erweiterung, die angezeigte Statusmeldung und die Schritte, mit denen sich das Problem nachstellen lässt. Screenshots können helfen; entferne vorher persönliche Angaben wie Name oder Kundennummer.

Verbesserungen und Fehlerkorrekturen sind willkommen. Prüfe Änderungen mit den automatisierten Tests und, sofern sie die Webseite betreffen, zusätzlich mit dem temporär geladenen Add-on.

---

PAYBACK Coupon Activation ist eine inoffizielle Erweiterung und steht in keiner Verbindung zu PAYBACK oder der PAYBACK GROUP.
