// @core
export type TaskStatus = "todo" | "done" | "archived";
export type KanbanStatus = "backlog" | "in_progress" | "review" | "done";

// Legacy (kept for migration of existing data)
export type RecurrenceFrequency = "daily" | "weekly" | "monthly";

export interface RecurrenceRule {
  weekdays: number[];   // 0=So, 1=Mo, 2=Di, 3=Mi, 4=Do, 5=Fr, 6=Sa
  startDate?: string;   // YYYY-MM-DD
  endDate?: string;     // YYYY-MM-DD, optional
  // Legacy fields – only present on old records, ignored when weekdays is set
  frequency?: RecurrenceFrequency;
  dayOfWeek?: number;
  dayOfMonth?: number;
}

export interface Task {
  id: string;
  title: string;
  estimatedMinutes?: number | null;
  status: TaskStatus;
  tags: string[];
  scheduledStart?: string | null;
  scheduledEnd?: string | null;
  plannedDate?: string | null; // YYYY-MM-DD
  createdAt: string;
  updatedAt: string;
  sortOrder?: number | null;
  priorityRank?: 1 | 2 | 3 | null;
  projectId?: string;
  kanbanStatus?: KanbanStatus;
  notes?: string;
  recurrence?: RecurrenceRule;
  sourceTaskId?: string; // ID des Ursprungs-Tasks bei generierten Instanzen
  generatedDates?: string[]; // Vorlage: Tage, für die schon eine Instanz erzeugt wurde (YYYY-MM-DD)
  trackedSeconds?: number; // akkumulierte Zeit aus TimeEntries
  completedAt?: string | null;
}

export interface TimeEntry {
  id: string;
  taskId: string;
  projectId?: string;
  startAt: string; // ISO
  endAt?: string | null; // ISO, null = läuft noch
  durationMinutes?: number | null; // gerundet aus durationSeconds; null solange läuft
  durationSeconds?: number | null; // sekundengenau; fehlt bei Altdaten (dann durationMinutes * 60)
  isRunning: boolean;
  updatedAt: string;
}

export interface CalendarBlock {
  id: string;
  taskId?: string;
  start: string;
  end: string;
  title?: string;
  color?: string;
  date: string;
}

export interface WeeklyGoal {
  id: string;
  title: string;
  done: boolean;
  weekStart: string;
  taskIds: string[];
  daysCompleted?: string[];
}

export interface WeekPlan {
  weekStart: string;
  focusProjectIds: string[];
  outcomeNote?: string;
}

export interface DayPlan {
  id: string;
  date: string;
  intention?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BillingType = "fixed" | "hourly" | "unit";

export interface BillingItem {
  id: string;
  projectId: string;
  serviceId?: string | null; // optional reference to ServiceItem as template
  title: string;
  description?: string | null;
  billingType: BillingType;
  unitPriceCents?: number | null; // price in cents to avoid float issues
  quantity?: number | null;
  sortOrder?: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface BillingItemTask {
  billingItemId: string;
  taskId: string;
  createdAt: string;
}

export type TerminType = 'video' | 'phone' | 'onsite';

export interface Termin {
  id: string;
  date: string;          // YYYY-MM-DD
  startTime: string;     // HH:MM
  durationMinutes: number;
  type: TerminType;
  title: string;
  clientId?: string;
  projectId?: string;
  notes?: string;
  billable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DailyNote {
  date: string;
  highlight: string;
  createdAt: string;
}

export interface Client {
  id: string;
  name: string;
  color: string;
  createdAt: string;
  customerNumber?: string;
  hourlyRate?: number; // EUR
  currency?: string; // default 'EUR'
  // Contact details
  contactPerson?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
}

export interface ServiceItem {
  id: string;
  name: string; // Kurzbezeichnung z. B. "Webentwicklung"
  description: string; // Rechnungstext (Langtext)
  unit: string; // z. B. "Stunde", "Tag", "Pauschal"
  unitPrice: number; // EUR
  vatRate: number; // Prozent, z. B. 19
  category?: string;
  createdAt: string;
}

export interface Project {
  id: string;
  clientId: string;
  name: string;
  description?: string;
  color: string;
  status: "active" | "paused" | "done";
  notes?: string; // intern, erscheint nie in Angebot oder Bericht
  offerText?: string; // Einleitung im Angebots-PDF
  deadline?: string; // YYYY-MM-DD
  createdAt: string;
}

export interface TemplateTask {
  title: string;
  estimatedMinutes: number;
  kanbanStatus: KanbanStatus;
  tags: string[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  isBuiltIn: boolean;
  tasks: TemplateTask[];
}

/** `cancelled`: a cancelled invoice and the cancellation invoice that settles it. */
export type InvoiceStatus = "draft" | "sent" | "paid" | "cancelled";

export interface InvoiceLineItem {
  id: string;
  serviceItemId?: string; // Katalog-Referenz – unveränderlich sobald gesetzt
  name: string;
  description: string;
  unit: string;
  unitPrice: number;
  quantity: number;
  vatRate: number;
  taskIds: string[];
  // Quelle der Position, damit dieselbe Leistung nicht zweimal abgerechnet wird
  timeEntryIds?: string[];
  terminIds?: string[];
  billingItemId?: string;
}

export interface Invoice {
  id: string;
  clientId: string;
  invoiceNumber: string;
  customerNumber?: string;
  date: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  performancePeriod?: string;
  projectReference?: string;
  status: InvoiceStatus;
  lineItems: InvoiceLineItem[];
  notes?: string;
  pdfPath?: string; // zuletzt erzeugtes PDF; wird bei erneuter Erzeugung ersetzt
  pdfStale?: boolean; // Inhalt seit dem letzten PDF geändert
  cancels?: string; // Stornorechnung: ID der stornierten Rechnung (Mengen positiv)
  createdAt: string;
}

export type NavItem =
  | "overview"
  | "today"
  | "week"
  | "projects"
  | "time"
  | "clients"
  | "invoices"
  | "services"
  | "reports"
  | "settings";

/** Schritt innerhalb von „Heute“. */
export type TodayPhase = "plan" | "work" | "close";

export const PROJECT_STATUS_LABELS: Record<Project["status"], string> = {
  active: "Aktiv",
  paused: "Pausiert",
  done: "Abgeschlossen",
};

export const PROJECT_COLORS = [
  "#3b82f6",
  "#8b5cf6",
  "#ec4899",
  "#f59e0b",
  "#10b981",
  "#ef4444",
  "#06b6d4",
  "#84cc16",
  "#f97316",
  "#6366f1",
];

export const KANBAN_COLUMNS: { id: KanbanStatus; label: string }[] = [
  { id: "backlog", label: "Backlog" },
  { id: "in_progress", label: "In Arbeit" },
  { id: "review", label: "Review" },
  { id: "done", label: "Erledigt" },
];