---
title: Rechnungen und Angebote
description: Vom Entwurf über die Prüfliste zum PDF, von der erfassten Zeit zur Position, dazu Storno, § 19 UStG und E-Rechnung.
order: 1
---

Rechnungen und Angebote entstehen in der App und werden lokal als PDF erzeugt, mit Typst und den Vorlagen
der App. Es geht nichts an einen Dienst im Netz. eTasks ist keine Buchhaltung: Zahlungsabgleich und Steuer
bleiben im Buchhaltungswerkzeug, und die Rechnung gehört vor dem Versand geprüft.

## Statusfluss

Die Rechnungsseite führt durch vier Schritte:

1. **Daten prüfen**
2. **PDF erzeugen**
3. **Als gesendet markieren**
4. **Bezahlt**

Der Status **Überfällig** wird abgeleitet: eine gesendete Rechnung nach dem Fälligkeitsdatum. Er ist kein
eigener Schritt.

**Als gesendet markieren** braucht eine vollständige Prüfliste und in der Desktop-App ein PDF, das nicht älter
ist als die letzte Änderung. Danach ist die Rechnung gesperrt: Kopf und Positionen lassen sich nicht mehr
ändern und die Rechnung nicht mehr löschen, nur die internen Anmerkungen bleiben offen. Ist eine gesendete
Rechnung noch nicht beim Kunden, setzt **Zurück auf „Entwurf“** sie nach einer Rückfrage zurück. In allen
anderen Fällen führt der Weg über eine [Stornorechnung](#stornieren).

Die Liste filtert nach Offen, Entwürfen, Gesendet, Bezahlt und Alle, sucht in Nummer und Kunde und nennt
Fälligkeiten in Worten.

## Prüfliste vor dem PDF

Neben der Summe steht eine Prüfliste: Kunde, Kundenadresse, Positionen, Nummer, Leistungszeitraum und ein
vollständiges Profil. **PDF erzeugen** bleibt deaktiviert, bis sie erfüllt ist, und nennt den Grund samt Link zur
Stelle, an der er sich beheben lässt. Ein PDF überschreibt nie die Datei einer anderen Rechnung: bei
gleichem Namen hängt die App `-2`, `-3` und so weiter an.

Bankname und BIC sind freiwillig. Fehlen sie unter **Einstellungen › Rechnungen und Angebote**, lässt das PDF
die Zeilen weg.

## Stornieren

Eine gesendete oder bezahlte Rechnung wird mit einer Stornorechnung korrigiert:

1. **Rechnung stornieren** legt einen Entwurf mit eigener Nummer aus demselben Zähler an. Er übernimmt
   Kunde, Leistungszeitraum und Positionen und nennt die stornierte Rechnung. Ändern lassen sich Nummer,
   Stornodatum und Anmerkungen.
2. **PDF erzeugen** schreibt die Stornorechnung.
3. **Storno als gesendet markieren** schließt den Vorgang ab. Erst jetzt gilt die ursprüngliche Rechnung als
   storniert.

Zeiten, Termine und Positionen der stornierten Rechnung sind danach wieder frei und lassen sich auf einer neuen
Rechnung abrechnen. Teilstornos gibt es nicht.

## Positionen

Positionen entstehen auf vier Wegen:

- **Erfasste Zeit übernehmen:** die erfasste Zeit je Projekt für einen Datumsbereich, bepreist mit dem
  Stundensatz des Kunden (ersatzweise dem des Profils) und auf Viertelstunden gerundet.
- **Aus Projekt übernehmen:** die Abrechnungspositionen eines Projekts. Eine Stundenposition ohne Menge kommt
  mit einer Stunde auf die Rechnung; das Angebot nimmt dafür die Schätzung der verknüpften Aufgaben.
- **Aus Leistungskatalog:** Einträge aus dem Katalog unter Leistungen.
- **Freie Position.**

Abrechenbare Termine lassen sich ebenfalls als eine Zeile übernehmen, bepreist mit dem Stundensatz des
Kunden.

Was schon auf einer Rechnung steht, wird nicht versehentlich zweimal berechnet: Abgerechnete Zeiten und Termine
fehlen in der Auswahl, und die App nennt ihren Umfang. Projektpositionen tragen die Nummer ihrer Rechnung; sie
noch einmal zu übernehmen fragt nach.

Die Nettosumme ist die Summe der gerundeten Zeilenbeträge; Netto, Umsatzsteuer je Satz und Brutto
werden in Cent gerechnet, sodass Editor und PDF dieselben Zahlen zeigen.

## Nummern und Zähler

Der Rechnungszähler gilt je Arbeitsbereich und wird nacheinander vergeben, ein Doppelklick erzeugt also
keine zwei gleichen Nummern. Eine doppelte oder leere Nummer blockiert PDF und Versand. Den Startwert setzt
das Feld **Nächste Rechnungsnummer** unter **Einstellungen › Arbeitsbereiche**, nie unter eine bereits
vergebene Nummer. Angebote haben einen eigenen Zähler je Arbeitsbereich.

## Kleinunternehmer nach § 19 UStG

Die Option **Kleinunternehmer nach § 19 UStG** steht unter **Einstellungen › Rechnungen und Angebote**. Neue
Positionen haben dann keine Umsatzsteuer, und Rechnungen und Angebote tragen den Hinweis „Gemäß § 19 UStG wird
keine Umsatzsteuer berechnet.“ Enthält ein Entwurf noch Positionen mit Umsatzsteuer, meldet das die Prüfliste
und setzt sie auf Wunsch auf 0 %.

## E-Rechnung (ZUGFeRD)

Mit **E-Rechnung (ZUGFeRD) in das Rechnungs-PDF einbetten** enthält jedes Rechnungs- und Storno-PDF zusätzlich
die strukturierten Daten als `factur-x.xml`. Die Option steht unter **Einstellungen › Rechnungen und Angebote**
und ist zunächst aus. Sie braucht:

- vollständige Adressen, beim Kunden in der Form „Straße 1, 12345 Ort“, bei Bedarf mit dem Land am Ende,
- übliche Einheiten wie Stunde, Tag, Stück oder Pauschal.

Reichen die Angaben nicht, entsteht kein PDF, und die App nennt den Grund. Die erzeugten Daten sind bisher nicht
mit einem externen Prüfwerkzeug validiert. Vor dem ersten Versand gehört eine Rechnung deshalb durch einen
E-Rechnungs-Validator.

## Angebote

Ein Angebot entsteht vom Projekt aus über **Angebot als PDF**. Es zeigt Netto, Umsatzsteuer und Gesamtsumme.
Der Steuersatz ist der Standardsatz aus dem Profil (19 %, wenn keiner gesetzt ist; keiner bei
Kleinunternehmern), weil Projektpositionen keinen eigenen Satz haben. Der Einleitungstext kommt aus dem optionalen Feld „Angebotstext“, die Gültigkeit aus der
Einstellung „Gültigkeit (Tage)“. Interne Projektnotizen erscheinen nie im Angebot.

## Statusbericht

Der Statusbericht eines Projekts ist ein PDF mit den Aufgaben und der erfassten Zeit je Aufgabe, auch der
Zeit auf gelöschten Aufgaben.
