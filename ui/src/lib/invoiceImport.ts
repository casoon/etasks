// @module:billing
// Rechnungspositionen aus Abrechnungsdaten: Projekt-Positionen und erfasste Zeit.
import type { BillingItem, Invoice, InvoiceLineItem, Project, TimeEntry, Termin } from "../domain/types";
import { entrySeconds, formatDateDe, toDateKeyFromIso } from "../domain/dateUtils";

export interface BilledReferences {
  timeEntryIds: Set<string>;
  terminIds: Set<string>;
  /** Projekt-Position → Nummer der Rechnung, auf der sie zuletzt steht. */
  billingItems: Map<string, string>;
}

/** Was schon auf einer Rechnung steht. Stornierte Rechnungen geben ihre Leistungen wieder frei. */
export function billedReferences(invoices: readonly Invoice[]): BilledReferences {
  const billed: BilledReferences = { timeEntryIds: new Set(), terminIds: new Set(), billingItems: new Map() };
  for (const invoice of invoices) {
    if (invoice.status === "cancelled") continue;
    for (const line of invoice.lineItems) {
      line.timeEntryIds?.forEach((id) => billed.timeEntryIds.add(id));
      line.terminIds?.forEach((id) => billed.terminIds.add(id));
      if (line.billingItemId) billed.billingItems.set(line.billingItemId, invoice.invoiceNumber);
    }
  }
  return billed;
}

/** Position ohne Bezug zu Aufgaben, Zeiten und Terminen (Kundenwechsel, Stornorechnung). */
export function withoutSources(line: InvoiceLineItem): InvoiceLineItem {
  const { timeEntryIds: _times, terminIds: _termine, billingItemId: _item, ...rest } = line;
  return { ...rest, taskIds: [] };
}

const UNIT_BY_TYPE = { hourly: "Stunde", fixed: "Pauschal", unit: "Einheit" } as const;

export function billingItemToLineItem(item: BillingItem, vatRate: number): InvoiceLineItem {
  return {
    id: crypto.randomUUID(),
    name: item.title,
    description: item.description?.trim() ?? "",
    unit: UNIT_BY_TYPE[item.billingType],
    unitPrice: (item.unitPriceCents ?? 0) / 100,
    quantity: item.billingType === "fixed" ? 1 : item.quantity && item.quantity > 0 ? item.quantity : 1,
    vatRate,
    taskIds: [],
    billingItemId: item.id,
  };
}

/** Erfasste Zeit in Stunden, auf Viertelstunden gerundet (mindestens 0,25 h bei Zeit > 0). */
export function minutesToQuarterHours(minutes: number): number {
  if (minutes <= 0) return 0;
  return Math.max(0.25, Math.round(minutes / 15) / 4);
}

export interface TrackedProject {
  projectId: string;
  projectName: string;
  /** Noch nicht abgerechnete Zeit. */
  minutes: number;
  /** Zeit im Zeitraum, die schon auf einer Rechnung steht. */
  billedMinutes: number;
  entryIds: string[];
  tasks: Array<{ taskId: string; minutes: number }>;
}

/** Erfasste Minuten je Projekt des Kunden im Zeitraum [from, to] (nach Starttag des Eintrags). */
export function trackedTimeByProject(
  entries: readonly TimeEntry[],
  taskProjectId: (taskId: string) => string | undefined,
  projects: readonly Pick<Project, "id" | "name" | "clientId">[],
  clientId: string,
  from: string,
  to: string,
  billedEntryIds: ReadonlySet<string> = new Set(),
): TrackedProject[] {
  const byProject = new Map<string, TrackedProject>();
  for (const entry of entries) {
    const minutes = entrySeconds(entry) / 60;
    if (minutes <= 0) continue;
    const day = toDateKeyFromIso(entry.startAt);
    if (!day || (from && day < from) || (to && day > to)) continue;
    const projectId = entry.projectId ?? taskProjectId(entry.taskId);
    const project = projects.find((p) => p.id === projectId);
    if (!project || project.clientId !== clientId) continue;
    const row = byProject.get(project.id) ?? {
      projectId: project.id,
      projectName: project.name,
      minutes: 0,
      billedMinutes: 0,
      entryIds: [],
      tasks: [],
    };
    byProject.set(project.id, row);
    if (billedEntryIds.has(entry.id)) {
      row.billedMinutes += minutes;
      continue;
    }
    row.minutes += minutes;
    row.entryIds.push(entry.id);
    const taskRow = row.tasks.find((t) => t.taskId === entry.taskId);
    if (taskRow) taskRow.minutes += minutes;
    else row.tasks.push({ taskId: entry.taskId, minutes });
  }
  // Sum exact seconds first, round to whole minutes only once per row.
  for (const row of byProject.values()) {
    row.minutes = Math.round(row.minutes);
    row.billedMinutes = Math.round(row.billedMinutes);
    for (const t of row.tasks) t.minutes = Math.round(t.minutes);
  }
  return [...byProject.values()].sort((a, b) => a.projectName.localeCompare(b.projectName));
}

export function trackedTimeToLineItem(
  row: TrackedProject,
  hourlyRate: number,
  vatRate: number,
  from: string,
  to: string,
): InvoiceLineItem {
  return {
    id: crypto.randomUUID(),
    name: row.projectName,
    description: `Erfasste Zeit${from || to ? ` ${formatDateDe(from)}–${formatDateDe(to)}` : ""}`,
    unit: "Stunde",
    unitPrice: hourlyRate,
    quantity: minutesToQuarterHours(row.minutes),
    vatRate,
    taskIds: [],
    timeEntryIds: row.entryIds,
  };
}

export interface TerminSummary {
  count: number;
  minutes: number;
  terminIds: string[];
  billedCount: number;
}

/** Abrechenbare Termine des Kunden im Zeitraum [from, to]: Kunde über das Projekt, sonst direkt am Termin. */
export function billableTermineForClient(
  termine: readonly Termin[],
  projects: readonly Pick<Project, "id" | "clientId">[],
  clientId: string,
  from: string,
  to: string,
  billedTerminIds: ReadonlySet<string> = new Set(),
): TerminSummary {
  const summary: TerminSummary = { count: 0, minutes: 0, terminIds: [], billedCount: 0 };
  for (const t of termine) {
    if (!t.billable || t.durationMinutes <= 0) continue;
    if ((from && t.date < from) || (to && t.date > to)) continue;
    const owner = t.projectId ? projects.find((p) => p.id === t.projectId)?.clientId : t.clientId;
    if (owner !== clientId) continue;
    if (billedTerminIds.has(t.id)) {
      summary.billedCount += 1;
      continue;
    }
    summary.count += 1;
    summary.minutes += t.durationMinutes;
    summary.terminIds.push(t.id);
  }
  return summary;
}

export function termineToLineItem(
  summary: TerminSummary,
  hourlyRate: number,
  vatRate: number,
  from: string,
  to: string,
): InvoiceLineItem {
  return {
    id: crypto.randomUUID(),
    name: "Termine",
    description: `${summary.count} Termin${summary.count === 1 ? "" : "e"}${from || to ? ` ${formatDateDe(from)}–${formatDateDe(to)}` : ""}`,
    unit: "Stunde",
    unitPrice: hourlyRate,
    quantity: minutesToQuarterHours(summary.minutes),
    vatRate,
    taskIds: [],
    terminIds: summary.terminIds,
  };
}
