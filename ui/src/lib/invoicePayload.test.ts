import { describe, expect, it } from "vitest";
import type { Client, Invoice } from "../domain/types";
import type { UserProfile } from "../stores/configStore";
import { buildInvoicePayload } from "./invoicePayload";

const client = { id: "c", name: "Praxis Nord", address: "Ringstraße 12, 20095 Hamburg" } as Client;
const profile = { invoice_footer_text: "Vielen Dank." } as UserProfile;
const invoice: Invoice = {
  id: "i", clientId: "c", invoiceNumber: "RE-7", date: "2026-11-12", dueDate: "2026-11-26", performancePeriod: "11/2026", status: "draft",
  createdAt: "",
  lineItems: [
    { id: "l1", name: "Beratung", description: "Workshop", unit: "Stunde", unitPrice: 33.333, quantity: 3, vatRate: 19, taskIds: [] },
    { id: "l2", name: "Buch", description: "", unit: "Stück", unitPrice: 10, quantity: 1, vatRate: 7, taskIds: [] },
  ],
};

describe("buildInvoicePayload", () => {
  it("builds an invoice whose amounts add up in cents", () => {
    const p = buildInvoicePayload(invoice, client, profile);
    expect(p.metadata).toMatchObject({ invoice_number: "RE-7", due_date: { date: "2026-11-26" }, performance_period: "11/2026" });
    expect(p.recipient.address).toMatchObject({ street: "Ringstraße", house_number: "12", postal_code: "20095", city: "Hamburg" });
    expect(p.items[0]).toMatchObject({ description: "Beratung\nWorkshop", unit_price: { amount: 33.33 } });
    const sum = p.items.reduce((s, i) => s + Number(i.total.amount), 0);
    expect(sum).toBeCloseTo(Number(p.totals.subtotal.amount), 2);
    expect(p.totals.vat_breakdown).toHaveLength(2);
    expect(p.payment?.bank_transfer_note).toBe("RE-7");
  });
  it("prints no VAT lines when nothing is taxed", () => {
    const free = { ...invoice, lineItems: [{ ...invoice.lineItems[1], vatRate: 0 }] };
    expect(buildInvoicePayload(free, client, profile).totals.vat_breakdown).toEqual([]);
  });
  it("turns a cancellation into a credit note without payment terms", () => {
    const p = buildInvoicePayload({ ...invoice, invoiceNumber: "RE-8", cancels: "i" }, client, profile, invoice);
    expect(p.metadata).toMatchObject({ credit_note_number: "RE-8", invoice_reference: "RE-7", date: { date: "2026-11-12" } });
    expect(p.metadata.invoice_number).toBeUndefined();
    expect(p.payment).toBeUndefined();
    expect(p.salutation?.introduction).toContain("RE-7");
  });
});
