// @module:billing
// Daten für das Rechnungs-PDF (Typst-Paket business-templates) aus Rechnung, Kunde und Profil.
import type { Client, Invoice } from "../domain/types";
import type { UserProfile } from "../stores/configStore";
import { splitClientAddress } from "./clientAddress";
import type { InvoiceData } from "./invoiceService";
import { calcInvoiceTotals, fromCents, lineTotalCents, toCents } from "./invoiceMoney";

const optional = (value?: string) => value?.trim() || undefined;

/** `cancelled`: die stornierte Rechnung, wenn `invoice` eine Stornorechnung ist. */
export function buildInvoicePayload(
  invoice: Invoice,
  client: Client,
  profile: UserProfile,
  cancelled?: Pick<Invoice, "invoiceNumber">,
): InvoiceData {
  const totals = calcInvoiceTotals(invoice.lineItems);
  const greeting = `Hallo ${optional(client.contactPerson) ?? client.name},`;
  return {
    metadata: {
      ...(cancelled
        ? {
            credit_note_number: invoice.invoiceNumber,
            date: { date: invoice.date },
            invoice_reference: cancelled.invoiceNumber,
          }
        : {
            invoice_number: invoice.invoiceNumber,
            invoice_date: { date: invoice.date },
            due_date: { date: invoice.dueDate },
          }),
      customer_number: optional(invoice.customerNumber) ?? optional(client.customerNumber),
      performance_period: optional(invoice.performancePeriod),
      project_reference: optional(invoice.projectReference),
      show_footer: true,
    },
    recipient: {
      name: optional(client.contactPerson) ?? client.name,
      company: client.name,
      address: splitClientAddress(client.address),
      email: optional(client.email),
    },
    salutation: {
      greeting,
      introduction: cancelled
        ? `hiermit stornieren wir die Rechnung ${cancelled.invoiceNumber} vollständig.`
        : optional(profile.invoice_footer_text),
    },
    items: invoice.lineItems.map((item, index) => ({
      position: index + 1,
      description: optional(item.description) ? `${item.name}\n${item.description.trim()}` : item.name,
      quantity: item.quantity,
      unit: item.unit,
      vat_rate: { percentage: item.vatRate },
      unit_price: { amount: fromCents(toCents(item.unitPrice)) },
      total: { amount: fromCents(lineTotalCents(item.unitPrice, item.quantity)) },
    })),
    totals: {
      subtotal: { amount: fromCents(totals.nettoCents) },
      vat_breakdown: (totals.vatCents === 0 ? [] : totals.vatEntries).map((entry) => ({
        rate: { percentage: entry.rate },
        base: { amount: fromCents(entry.baseCents) },
        amount: { amount: fromCents(entry.amountCents) },
      })),
      total: { amount: fromCents(totals.totalCents) },
    },
    payment: cancelled
      ? undefined
      : { due_date: { date: invoice.dueDate }, bank_transfer_note: invoice.invoiceNumber },
  };
}
