# Versionsverlauf

Die Einträge beschreiben die Änderungen zwischen den Paketen. Die Daten bei lokalen Versionen beziehen sich auf das Repository. Den Veröffentlichungsstand zeigt die [Versionsübersicht bei Mozilla](https://addons.mozilla.org/de/firefox/addon/payback-coupon-activation/versions/).

## 2.5.2 – 21.12.2026 · Lokal

- Die Erweiterung erkennt auch einen geänderten Aktivierungsstatus im HTML der Karte, ein Häkchen oder einen eingeschalteten Aktivierungsschalter. Damit kann sie die Aktivierung auch bei unbekannter Beschriftung bestätigen.
- Weitere Einlösebuttons und Teilnahmebestätigungen werden erkannt. Ein verschwundener oder deaktivierter Button allein reicht weiterhin nicht als Bestätigung.

## 2.5.1 – 21.12.2026 · Lokal

- Der Wechsel zu „Online einlösen“ oder „Vor Ort einlösen“ zählt jetzt als Bestätigung der Aktivierung.
- Die Seitenanzeige zählt Klicks sofort. Darunter steht separat, wie viele Aktivierungen PAYBACK bestätigt hat.
- Die Erweiterung prüft verspätete Bestätigungen erneut und erkennt auch ersetzte Karten mit eindeutiger Coupon- oder Angebots-ID.

## 2.5.0 – 21.12.2026 · Lokal

- Die Erweiterung verarbeitet bis zu fünf Coupons gleichzeitig. Sobald ein Platz frei wird, startet die nächste Aktivierung. Das gilt auch beim Wiederholen.
- Popup, Seitenanzeige und Firefox-Symbol zeigen jede bestätigte Aktivierung direkt an.
- Die Miniansicht zeigt bestätigte Coupons und das Ziel als `127 / 186`. Die Restzeit richtet sich nach dem Tempo der letzten bis zu zehn Bestätigungen.
- Die Erweiterung beobachtet Änderungen an den betroffenen Karten und prüft die gesamte Liste seltener. Vor jedem Klick prüft sie erneut, ob Button und Karte noch zusammengehören.

## 2.4.0 – 21.12.2026 · Lokal

- Das neue blaue P kennzeichnet die Erweiterung in der Symbolleiste, im Popup und auf der Couponseite.
- Das Popup zeigt vor dem Start den Anteil aktiver Coupons und während des Laufs die bestätigten Aktivierungen. Die wichtigsten Schaltflächen stehen unten.
- Das Firefox-Symbol zählt die offenen automatischen Aktivierungen herunter und zeigt zum Abschluss ein grünes Häkchen.
- Die Fortschrittsanzeige auf der Seite lässt sich verkleinern. Du kannst den Lauf dort direkt stoppen.
- Das Popup unterscheidet fehlgeschlagene Klicks von ausstehenden Bestätigungen. Eigene Hinweise erklären, wenn die Anmeldung fehlt oder keine Coupons erkennbar sind.
- Die Einstellungen erreichst du über das Zahnrad. Tastaturbedienung, Kontrast, schmale Ansichten und reduzierte Bewegung wurden verbessert.
- Die Zusammenfassung des letzten Laufs entfällt. Die Erweiterung speichert keine neuen Laufergebnisse und liest frühere Zusammenfassungen nicht mehr aus.

## 2.3.0 – 21.12.2026 · Lokal

- Teilnahme-Coupons, das Öffnen der Code-Eingabe und automatisches Neuladen lassen sich einzeln ein- und ausschalten.
- Nicht bestätigte Coupons lassen sich im selben Tab gezielt erneut aktivieren, solange der ursprüngliche Button auf derselben Karte erkennbar bleibt.
- Das Popup zeigt eine geschätzte Restzeit. Fortschrittsmeldungen ersetzen viele regelmäßige Statusabfragen.
- Die neue Berechtigung `storage` speicherte Einstellungen und die letzte Zusammenfassung lokal. Ab 2.4.0 speichert die Erweiterung damit nur noch Einstellungen.
- Die Inhaltsskripte sind in sechs Module aufgeteilt. Die Anzeige auf der Webseite verwendet ihre vorhandenen Elemente bei Aktualisierungen weiter.

## 2.2.0 – 21.12.2026 · Lokal

- Die Aktivierung ist auf erkennbare Coupon-Karten auf der PAYBACK-Couponseite beschränkt.
- Ein verschwundener oder deaktivierter Button und eine geänderte Beschriftung allein zählen nicht mehr als Erfolg. Eine sichtbare Bestätigung auf derselben Karte ist erforderlich.
- Bei unklaren Zählern sucht die Erweiterung auch weiter unten auf der Seite nach nachgeladenen Coupons.
- Bei ausstehender Code-Eingabe bleibt die Seite geöffnet. Eine leere Ansicht wird nicht mehr als erfolgreiche Aktivierung gemeldet.
- Das Vier-Minuten-Limit gilt auch innerhalb einer laufenden Gruppe von Klicks.

## 2.1.4 – 06.10.2026 · Mozilla Add-ons

- Die Erweiterung erkennt „Zur Code-Eingabe“, öffnet das Feld einmal pro Coupon und Seitenaufruf und zählt diese Coupons separat.
- Nach erfolgreichem Abschluss aktualisiert ein verzögertes Neuladen ohne Cache die PAYBACK-Zähler. Bei Abbruch oder Fehlern bleibt die Seite geöffnet.

## 2.1.3 – 22.09.2026 · Mozilla Add-ons

Frühester Stand in der geprüften öffentlichen Versionsliste. Die Erweiterung verarbeitet bis zu fünf Coupons gleichzeitig, erkennt „Jetzt teilnehmen“ und zeigt den Fortschritt im Popup und auf der Seite an. Ein Lauf lässt sich stoppen und hat ein Zeitlimit von vier Minuten.
