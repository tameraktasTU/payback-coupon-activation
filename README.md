<p align="center">
  <img src="icons/icon-96.png" width="80" height="80" alt="PAYBACK Coupon Activation">
</p>

# PAYBACK Coupon Activation

Aktiviere offene PAYBACK-Coupons mit einem Klick in Firefox. Die Erweiterung nutzt deine bestehende Anmeldung auf payback.de. Du kannst den Fortschritt im Popup oder direkt auf der Seite verfolgen und jederzeit stoppen.

**[Für Firefox installieren](https://addons.mozilla.org/de/firefox/addon/payback-coupon-activation/)** · [Couponseite öffnen](https://www.payback.de/coupons) · [Änderungen je Version](CHANGELOG.md)

## So funktioniert die Aktivierung

![Links sind 60 von 105 Coupons offen. Rechts sind 35 der 60 Aktivierungen bestätigt und 25 noch offen.](docs/screenshots/aktivierung.png)

*Firefox-Screenshots der Version 2.4.0 mit Beispieldaten im hellen und dunklen Design.*

Vor dem Start zeigt der Balken im Popup, wie viele Coupons bereits aktiv sind. Nach dem Start zeigt er die **Bestätigungen im aktuellen Lauf**. Auf der Seite siehst du oben die Klicks und darunter die bestätigten Aktivierungen. Die Miniansicht zeigt zum Beispiel `127 / 186 Klicks`. Ab vier Bestätigungen schätzen Popup und Seitenanzeige die Restzeit anhand der letzten bis zu zehn Bestätigungen.

- **Erkennung.** Die Erweiterung prüft die Coupon-Karten und scrollt bei fehlenden eindeutigen Zählern bis zum stabilen Seitenende. Gleichartige Coupons zählt sie einzeln.
- **Aktivierung.** Bis zu fünf Coupons werden gleichzeitig verarbeitet. Sobald ein Platz frei wird, rückt der nächste Coupon nach. Der Zähler erkennt unter anderem „Aktiviert“, „Online einlösen“, „Vor Ort einlösen“ und „Du nimmst teil“. Auch ein Häkchen auf dem angeklickten Button oder ein eindeutiger Aktivierungsstatus im HTML der Karte kann die Aktivierung bestätigen. Die Erweiterung klickt die erkannten Einlösebuttons nicht an.
- **Firefox-Symbol.** Während der ersten Suche erscheint „…“, danach die Zahl der noch offenen automatischen Aktivierungen. Ein grünes Häkchen zeigt den Abschluss der Automatik an. Manuelle Code-Eingaben zählen separat.
- **Abschluss.** Die Prüfung hat ein Zeitlimit von vier Minuten. Bei Abbruch, Fehlern oder fehlenden Coupons lädt die Erweiterung die Seite nicht automatisch neu.

## Installation

### Über Mozilla Add-ons

1. Öffne [PAYBACK Coupon Activation auf Mozilla Add-ons](https://addons.mozilla.org/de/firefox/addon/payback-coupon-activation/).
2. Füge die Erweiterung zu Firefox hinzu und bestätige die angezeigten Berechtigungen.

Die Mindestversionen des Quellstands in diesem Repository sind **Firefox 140** auf dem Desktop und **Firefox 142** auf Android. Die auf Mozilla Add-ons angebotene Version kann vom Quellstand abweichen.

### Lokal zum Entwickeln oder Testen

1. Lade das Repository herunter und entpacke es oder klone es auf deinen Rechner.
2. Öffne in Firefox auf dem Desktop `about:debugging#/runtime/this-firefox`.
3. Wähle **„Temporäres Add-on laden…“** und öffne die Datei `manifest.json` im Projektordner.

Die temporäre Installation gilt bis zum nächsten Firefox-Neustart. Für eine dauerhafte Installation verwende die Version von Mozilla Add-ons. Die Pakete mit der Endung `-unsigned.xpi` im Ordner `dist/` sind unsigniert.

## Verwendung

1. Öffne die [PAYBACK-Couponseite](https://www.payback.de/coupons) und melde dich bei PAYBACK an.
2. Lass den PAYBACK-Tab geöffnet und klicke auf das Symbol der Erweiterung.
3. Klicke auf die blaue Schaltfläche, etwa **„16 Coupons aktivieren“**. Wenn noch keine Coupons sichtbar sind, wähle **„Coupons suchen“**.
4. Verfolge den Fortschritt im Popup oder direkt auf der Seite. Mit **„−“** und **„+“** verkleinerst oder vergrößerst du die Anzeige auf der Seite. Du kannst den Vorgang in beiden Ansichten stoppen.

Über **„PAYBACK-Couponseite öffnen“** im Popup kannst du die Coupon-Übersicht direkt in einem neuen Tab öffnen.

Ein Lauf startet nur durch deinen Klick. Auch nach dem automatischen Neuladen beginnt keine neue Aktivierung von selbst. Mit **„Erneut prüfen“** kannst du einen weiteren Lauf anstoßen.

### Einstellungen

Öffne die Einstellungen über das Zahnrad oben rechts. Mit dem Zurück-Pfeil oder der Escape-Taste kommst du zur Übersicht zurück. Alle drei Optionen sind standardmäßig eingeschaltet. Änderungen gelten ab dem nächsten Start.

- **Teilnahme-Coupons** schließt „Jetzt teilnehmen“ und „Teilnehmen“ ein. Wenn du diese Option ausschaltest, überspringt die Erweiterung solche Coupons. Die Zahl der offenen Aktivierungen kann dann vom PAYBACK-Zähler abweichen.
- **Code-Eingaben öffnen** öffnet „Zur Code-Eingabe“ einmal pro Coupon und Seitenaufruf. Auch bei ausgeschalteter Option siehst du, ob noch ein Code erforderlich ist.
- **Automatisch neu laden** aktualisiert die PAYBACK-Zähler 1,5 Sekunden nach erfolgreichem Abschluss ohne Cache. Bei ausgeschalteten Teilnahme-Coupons oder ausstehender Code-Eingabe bleibt die Seite geöffnet.

![Links die Einstellungen mit deaktiviertem Neuladen. Rechts sind alle automatischen Aktivierungen bestätigt und zwei Codes noch offen.](docs/screenshots/einstellungen.png)

### Nicht bestätigte Coupons

Klappe den Hinweis unter der Fortschrittsanzeige auf, um die betroffenen Coupons zu sehen. Die Erweiterung unterscheidet zwischen einem fehlgeschlagenen Klick und einer fehlenden Bestätigung nach einem Klick.

Mit **„1 Coupon erneut aktivieren“** oder der entsprechenden Anzahl wiederholst du nur die betroffenen Aktivierungen. Die Erweiterung klickt ausschließlich auf noch eindeutig erkennbare Buttons derselben Karten. Frühere Erfolge bleiben erhalten. Für eine vollständige Suche wähle **„Alle erneut prüfen“**.

![Ein Coupon ist unbestätigt. Nach dem gezielten Wiederholen sind alle 60 Aktivierungen bestätigt.](docs/screenshots/wiederholen.png)

Die Fehlerliste bleibt nur im aktuellen Tab bis zum nächsten vollständigen Lauf oder Neuladen verfügbar.

### Coupons mit Code-Eingabe

Den Code gibst du selbst ein. Das Öffnen des Eingabefelds zählt nicht als Aktivierung. Deshalb kann der Fortschrittsbalken **100 %** anzeigen, während noch die Meldung **„Code-Eingabe offen“** erscheint. Auch bei einem erneuten Lauf öffnet die Erweiterung dasselbe Feld erst nach einem Neuladen wieder.

## Datenschutz und Berechtigungen

Die Erweiterung arbeitet innerhalb der PAYBACK-Webseite und nutzt deine bestehende Browser-Sitzung. Sie liest oder speichert keine Zugangsdaten, enthält kein Tracking und sendet keine persönlichen Daten an externe Dienste. Die Aktivierung selbst erfolgt über die PAYBACK-Webseite.

Firefox speichert nur die Einstellungen lokal im Browserprofil. Das aktuelle Ergebnis bleibt bis zum Neuladen im Tab sichtbar.

Die Berechtigungen sind in [`manifest.json`](manifest.json) festgelegt:

| Berechtigung | Zweck |
| --- | --- |
| Zugriff auf `https://www.payback.de/*` und `https://payback.de/*` | Coupon-Karten und Status auf PAYBACK lesen sowie die Aktivierungsbuttons betätigen. |
| `scripting` | Die Inhaltsskripte bei Bedarf im geöffneten PAYBACK-Tab nachladen. |
| `storage` | Einstellungen lokal in Firefox speichern. |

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
├── CHANGELOG.md        # Änderungen je Version
├── docs/screenshots/   # Firefox-Ansichten mit Beispieldaten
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

Die Tests simulieren unter anderem unveränderte PAYBACK-Zähler, nachgeladene Coupons und Coupons mit Code, fehlgeschlagene Aktivierungen, Abbrüche und das automatische Neuladen. Sie prüfen auch die Einstellungen, gezielte Wiederholungen und die Kommunikation zwischen Popup, Inhaltsskript und Hintergrundskript. Ein Test auf der echten PAYBACK-Webseite bleibt für Änderungen an der Coupon-Erkennung sinnvoll.

### Fehler melden und beitragen

Beschreibe bei einer Fehlermeldung deine Firefox-Version, die Version der Erweiterung, die angezeigte Statusmeldung und die Schritte, mit denen sich das Problem nachstellen lässt. Screenshots können helfen; entferne vorher persönliche Angaben wie Name oder Kundennummer.

Verbesserungen und Fehlerkorrekturen sind willkommen. Prüfe Änderungen mit den automatisierten Tests und, sofern sie die Webseite betreffen, zusätzlich mit dem temporär geladenen Add-on.

---

PAYBACK Coupon Activation ist eine inoffizielle Erweiterung und steht in keiner Verbindung zu PAYBACK oder der PAYBACK GROUP.
