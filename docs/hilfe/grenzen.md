---
title: Grenzen
description: Was eTasks heute nicht leistet, ehrlich und vollständig.
order: 1
---

eTasks steht in einer frühen Alpha. Diese Punkte sind bewusste Entscheidungen oder noch nicht gebaut.

- **Alpha-Stand.** Aktuell ist `0.1.0-alpha.1`. Funktionen, Datenformat und Oberfläche können sich noch
  ändern. Der JSON-Export ist deshalb die Rückversicherung, kein Nebenschauplatz.
- **Noch kein Release.** Es gibt bisher keinen Tag und keine Installer. Siehe
  [Installation](../../erste-schritte/installation/).
- **Kein Sync, keine Zusammenarbeit.** Kein Account, kein Server, keine geteilten Boards. Gedacht ist die App
  für eine Person auf einem Gerät.
- **Kein Linux-Build.** Vorgesehen sind macOS (Apple Silicon) und Windows. Wer Linux braucht, baut aus dem
  Quellcode; dafür gibt es hier keine Zusage.
- **Ad-hoc signiert.** Ohne kostenpflichtiges Apple-Entwicklerkonto gibt es keine Notarisierung. Der erste
  Start auf macOS braucht eine ausdrückliche Bestätigung.
- **Keine Buchhaltung.** Rechnungen und Angebote entstehen als PDF. Buchführung, Zahlungsabgleich und
  Steuererklärung bleiben im Buchhaltungswerkzeug.
- **E-Rechnung noch nicht extern geprüft.** Die App bettet auf Wunsch ZUGFeRD-Daten ein, sie sind aber nicht mit
  einem externen Prüfwerkzeug validiert.
- **Kein Land im Adressfeld.** Die PDFs drucken Straße, Postleitzahl und Ort des Kunden, aber kein Land. Das
  betrifft Rechnungen und Angebote ins Ausland.
- **Kein Rückweg bei der Datenbank.** Eine ältere App-Version öffnet eine umgestellte Datenbank nicht mehr. Siehe
  [Daten und Sicherung](../../rechnungen-und-daten/daten-und-sicherung/#datenbank-und-app-version).
- **Sicherung bleibt Aufgabe der Nutzerin oder des Nutzers.** Die App sichert lokal und behält die letzten 14
  Stände; eine Cloud-Sicherung gibt es nicht.
- **PDF-Erzeugung nur in der Desktop-App.** Außerhalb davon sind die PDF-Knöpfe deaktiviert.
