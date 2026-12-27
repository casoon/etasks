// @module:billing
// Prüfliste im Rechnungseditor: erst wenn alles erfüllt ist, gibt es PDF und „Gesendet“.
import type { Client, Invoice } from "../domain/types";

export type CheckFix = "client" | "number" | "period" | "client-address" | "profile" | "positions" | "vat";

export interface InvoiceCheck {
  id: string;
  ok: boolean;
  /** Text der Zeile; bei Fehlern der Grund. */
  text: string;
  /** Wo sich das Problem beheben lässt. */
  fix?: { target: CheckFix; label: string };
}

export function buildInvoiceChecks(input: {
  invoice: Pick<Invoice, "clientId" | "lineItems" | "performancePeriod" | "cancels">;
  client: Pick<Client, "address"> | undefined;
  numberProblem: string;
  missingProfileFields: string[];
  smallBusiness?: boolean;
}): InvoiceCheck[] {
  const { invoice, client, numberProblem, missingProfileFields, smallBusiness = false } = input;
  const checks: InvoiceCheck[] = [];

  checks.push(
    invoice.clientId
      ? { id: "client", ok: true, text: "Kunde gewählt" }
      : { id: "client", ok: false, text: "Wähle zuerst einen Kunden.", fix: { target: "client", label: "Kunden wählen" } },
  );
  if (invoice.clientId) {
    checks.push(
      client?.address?.trim()
        ? { id: "address", ok: true, text: "Rechnungsadresse des Kunden vorhanden" }
        : {
            id: "address",
            ok: false,
            text: "Beim Kunden fehlt die Rechnungsadresse.",
            fix: { target: "client-address", label: "Beim Kunden ergänzen" },
          },
    );
  }
  checks.push(
    invoice.lineItems.length === 0
      ? { id: "positions", ok: false, text: "Füge mindestens eine Position hinzu.", fix: { target: "positions", label: "Position hinzufügen" } }
      : {
          id: "positions",
          ok: true,
          text: `${invoice.lineItems.length} ${invoice.lineItems.length === 1 ? "Position" : "Positionen"}`,
        },
  );
  checks.push(
    numberProblem
      ? { id: "number", ok: false, text: numberProblem, fix: { target: "number", label: "Nummer ändern" } }
      : { id: "number", ok: true, text: "Nummer ist frei" },
  );
  // Eine Stornorechnung verweist auf die stornierte Rechnung, ältere davon haben keinen Zeitraum.
  if (!invoice.cancels) checks.push(
    invoice.performancePeriod?.trim()
      ? { id: "period", ok: true, text: "Leistungszeitraum angegeben" }
      : {
          id: "period",
          ok: false,
          text: "Der Leistungszeitraum fehlt.",
          fix: { target: "period", label: "Zeitraum eintragen" },
        },
  );
  // Eine Stornorechnung wiederholt die Steuersätze der stornierten Rechnung.
  if (smallBusiness && !invoice.cancels && invoice.lineItems.some((li) => li.vatRate > 0)) {
    checks.push({
      id: "vat",
      ok: false,
      text: "Als Kleinunternehmer (§ 19 UStG) weist du keine Umsatzsteuer aus.",
      fix: { target: "vat", label: "MwSt. auf 0 % setzen" },
    });
  }
  checks.push(
    missingProfileFields.length
      ? {
          id: "profile",
          ok: false,
          text: `Im Profil fehlt: ${missingProfileFields.join(", ")}.`,
          fix: { target: "profile", label: "Profil öffnen" },
        }
      : { id: "profile", ok: true, text: "Profil vollständig" },
  );
  return checks;
}
