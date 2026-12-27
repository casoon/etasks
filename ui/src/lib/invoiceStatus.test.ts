import { describe, expect, it } from "vitest";
import {
  displayStatus,
  dueLabel,
  filterInvoices,
  invoiceGrossCents,
  invoiceStep,
  isContentLocked,
  matchesFilter,
  openSummary,
  sendBlockedReason,
} from "./invoiceStatus";

const ok = [{ ok: true, text: "gut" }];

describe("sendBlockedReason", () => {
  it("names the first open check", () => {
    expect(sendBlockedReason({ pdfPath: "/x.pdf" }, [...ok, { ok: false, text: "Zeitraum fehlt." }], true)).toBe("Zeitraum fehlt.");
  });
  it("needs a current PDF in the desktop app only", () => {
    expect(sendBlockedReason({}, ok, true)).toMatch(/Erzeuge zuerst/);
    expect(sendBlockedReason({ pdfPath: "/x.pdf", pdfStale: true }, ok, true)).toMatch(/älter/);
    expect(sendBlockedReason({ pdfPath: "/x.pdf" }, ok, true)).toBe("");
    expect(sendBlockedReason({}, ok, false)).toBe("");
  });
});

describe("isContentLocked", () => {
  it("locks issued invoices and the copy on a cancellation invoice", () => {
    expect(isContentLocked({ status: "draft" })).toBe(false);
    expect(isContentLocked({ status: "sent" })).toBe(true);
    expect(isContentLocked({ status: "draft", cancels: "a" })).toBe(true);
  });
});

describe("cancelled invoices", () => {
  it("are neither open nor overdue; the cancellation counts negative", () => {
    expect(displayStatus({ status: "cancelled", dueDate: "2026-01-01" }, "2026-11-12")).toBe("cancelled");
    expect(displayStatus({ status: "cancelled", dueDate: "2026-01-01", cancels: "a" }, "2026-11-12")).toBe("cancellation");
    expect(matchesFilter({ status: "cancelled" }, "open")).toBe(false);
    expect(matchesFilter({ status: "cancelled" }, "all")).toBe(true);
    expect(invoiceGrossCents({ lineItems: [item(100)], cancels: "a" })).toBe(-11900);
  });
});

const item = (unitPrice: number) => ({ unitPrice, quantity: 1, vatRate: 19 }) as never;

describe("displayStatus", () => {
  it("derives overdue only for sent invoices past their due date", () => {
    expect(displayStatus({ status: "sent", dueDate: "2026-11-08" }, "2026-11-12")).toBe("overdue");
    expect(displayStatus({ status: "sent", dueDate: "2026-11-12" }, "2026-11-12")).toBe("sent");
    expect(displayStatus({ status: "draft", dueDate: "2026-11-01" }, "2026-11-12")).toBe("draft");
    expect(displayStatus({ status: "paid", dueDate: "2026-11-01" }, "2026-11-12")).toBe("paid");
  });
});

describe("matchesFilter / filterInvoices", () => {
  const inv = (invoiceNumber: string, status: "draft" | "sent" | "paid", clientId: string, date: string) =>
    ({ invoiceNumber, status, clientId, date, createdAt: date }) as never;
  const list = [
    inv("RE-1", "paid", "a", "2026-10-01"),
    inv("RE-2", "sent", "b", "2026-11-02"),
    inv("RE-3", "draft", "a", "2026-11-12"),
  ];
  const name = (id: string) => (id === "a" ? "Praxis" : "Bäckerei");
  it("open means not paid, sent includes overdue", () => {
    expect(matchesFilter({ status: "draft" }, "open")).toBe(true);
    expect(matchesFilter({ status: "paid" }, "open")).toBe(false);
    expect(matchesFilter({ status: "sent" }, "sent")).toBe(true);
    expect(matchesFilter({ status: "paid" }, "all")).toBe(true);
  });
  it("filters by status and query, newest first", () => {
    expect(filterInvoices(list, name, "open", "").map((i: any) => i.invoiceNumber)).toEqual(["RE-3", "RE-2"]);
    expect(filterInvoices(list, name, "all", "bäck").map((i: any) => i.invoiceNumber)).toEqual(["RE-2"]);
    expect(filterInvoices(list, name, "all", "re-1").length).toBe(1);
  });
});

describe("openSummary", () => {
  it("sums sent invoices gross and counts overdue ones", () => {
    const s = openSummary(
      [
        { status: "sent", dueDate: "2026-11-08", lineItems: [item(100)] },
        { status: "sent", dueDate: "2026-11-20", lineItems: [item(200)] },
        { status: "draft", dueDate: "2026-11-01", lineItems: [item(999)] },
      ],
      "2026-11-12",
    );
    expect(s).toEqual({ openCents: 35700, overdueCount: 1 });
  });
});

describe("dueLabel", () => {
  it("describes the distance for sent invoices", () => {
    expect(dueLabel({ status: "sent", dueDate: "2026-11-16" }, "2026-11-12")).toEqual({ text: "16.11.2026 · in 4 Tagen", state: "plain" });
    expect(dueLabel({ status: "sent", dueDate: "2026-11-08" }, "2026-11-12")).toEqual({ text: "08.11.2026 · seit 4 Tagen", state: "overdue" });
    expect(dueLabel({ status: "sent", dueDate: "2026-11-11" }, "2026-11-12").text).toBe("11.11.2026 · seit 1 Tag");
    expect(dueLabel({ status: "sent", dueDate: "2026-11-13" }, "2026-11-12").text).toMatch(/morgen/);
    expect(dueLabel({ status: "draft", dueDate: "2026-11-16" }, "2026-11-12")).toEqual({ text: "16.11.2026", state: "plain" });
  });
});

describe("invoiceStep", () => {
  it("follows the flow check, pdf, send, paid", () => {
    expect(invoiceStep({ status: "draft" }, false)).toBe(1);
    expect(invoiceStep({ status: "draft" }, true)).toBe(2);
    expect(invoiceStep({ status: "draft", pdfPath: "/x.pdf" }, true)).toBe(3);
    expect(invoiceStep({ status: "draft", pdfPath: "/x.pdf", pdfStale: true }, true)).toBe(2);
    expect(invoiceStep({ status: "sent" }, true)).toBe(4);
    expect(invoiceStep({ status: "paid" }, true)).toBe(5);
  });
});
