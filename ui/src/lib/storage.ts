// @core
import { isTauriAvailable } from "./platform";
import { command } from "@casoon/origin-client";
import { dbWrite } from "./dbWrites";
import { logger } from "./logger";
import { toast } from "../stores/toastStore";

// Desktop app: rows of the open workspace, loaded from SQLite. SQLite stays the only persistent copy.
// Browser mode without localStorage (tests, SSR) uses it as well.
let cache = new Map<string, string>();

function isLocalStorageAvailable(): boolean {
  return (
    typeof window !== "undefined" && typeof window.localStorage !== "undefined"
  );
}

/** Browser mode has no database, there localStorage is the store. */
function usesLocalStorage(): boolean {
  return !isTauriAvailable() && isLocalStorageAvailable();
}

const WRITE_ERROR_TOAST_INTERVAL_MS = 10_000;
let lastWriteErrorToast = 0;

/** Logs every failed write; shows one toast per burst so a broken DB doesn't spam. */
export function reportDbWriteError(
  cmd: string,
  error: unknown,
  message = "Speichern fehlgeschlagen. Änderungen gehen beim Neustart verloren.",
): void {
  logger.error(`DB-Schreibfehler (${cmd}): ${error}`);
  const now = Date.now();
  if (now - lastWriteErrorToast < WRITE_ERROR_TOAST_INTERVAL_MS) return;
  lastWriteErrorToast = now;
  toast(message, "error", 6000);
}

function isEntityBackedKey(key: string): boolean {
  return ENTITY_BACKED_KEYS.has(key);
}

// Pure UI preferences that are not tenant data survive a workspace switch.
const UI_PREF_PREFIXES = ["etasks:kanban:", "etasks:planning:"];

/** Earlier versions mirrored the workspace into localStorage. */
function clearLegacyMirror(): void {
  if (!isLocalStorageAvailable()) return;
  const stale: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (
      key?.startsWith("etasks:") &&
      !UI_PREF_PREFIXES.some((p) => key.startsWith(p))
    ) {
      stale.push(key);
    }
  }
  for (const key of stale) localStorage.removeItem(key);
}

/**
 * Loads the open workspace from SQLite into the cache the stores read from. Called after db_open().
 *
 * All or nothing: if one table cannot be read, this throws and the cache stays as it was. A partly
 * loaded workspace would look like deleted data, and the cleanup at start would write that back.
 */
export async function syncFromDatabase(): Promise<void> {
  if (!isTauriAvailable()) return;
  const next = new Map<string, string>();
  try {
    const rows = await Promise.all(
      ENTITY_LOADS.map(([cmd]) => command<unknown[]>(cmd)),
    );
    rows.forEach((list, i) => next.set(ENTITY_LOADS[i][1], JSON.stringify(list)));
    for (const key of await command<string[]>("db_all_keys")) {
      if (isEntityBackedKey(key)) continue;
      const raw = await command<string | null>("db_get", { key });
      if (raw !== null) next.set(key, raw);
    }
  } catch (e) {
    logger.error(`syncFromDatabase fehlgeschlagen: ${e}`);
    throw e;
  }
  cache = next;
  clearLegacyMirror();
}

export function storageGet<T>(key: string): T | null {
  try {
    const raw = usesLocalStorage()
      ? localStorage.getItem(key)
      : (cache.get(key) ?? null);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function storageSet<T>(key: string, value: T): void {
  const raw = JSON.stringify(value);
  if (usesLocalStorage()) {
    try {
      localStorage.setItem(key, raw);
    } catch (e) {
      reportDbWriteError(
        "localStorage",
        e,
        "Nicht gespeichert: Der Speicher des Browsers ist voll.",
      );
      throw e;
    }
  } else {
    cache.set(key, raw);
  }
  // Only legacy key/value state belongs in the KV table.
  if (isTauriAvailable() && !isEntityBackedKey(key)) {
    dbWrite("db_set", { key, value: raw }).catch((e) =>
      reportDbWriteError("db_set", e),
    );
  }
}

export function storageRemove(key: string): void {
  if (usesLocalStorage()) {
    localStorage.removeItem(key);
  } else {
    cache.delete(key);
  }
  if (isTauriAvailable() && !isEntityBackedKey(key)) {
    dbWrite("db_remove", { key }).catch((e) =>
      reportDbWriteError("db_remove", e),
    );
  }
}

export const KEYS = {
  tasks: "etasks:tasks",
  blocks: "etasks:blocks",
  goals: "etasks:goals",
  notes: "etasks:notes",
  clients: "etasks:clients",
  projects: "etasks:projects",
  timeEntries: "etasks:timeEntries",
  templates: "etasks:templates",
  exportMeta: "etasks:exportMeta",
  billingItems: "etasks:billingItems",
  billingItemTasks: "etasks:billingItemTasks",
  dayPlans: "etasks:dayPlans",
  services: "etasks:services",
  invoices: "etasks:invoices",
  weekPlans: "etasks:weekPlans",
  termine: "etasks:termine",
} as const;

const ENTITY_LOADS: Array<[command: string, key: string]> = [
  ["list_tasks", KEYS.tasks],
  ["list_projects", KEYS.projects],
  ["list_clients", KEYS.clients],
  ["list_services", KEYS.services],
  ["list_billing_items", KEYS.billingItems],
  ["list_billing_item_tasks", KEYS.billingItemTasks],
  ["list_time_entries", KEYS.timeEntries],
  ["list_day_plans", KEYS.dayPlans],
  ["list_blocks", KEYS.blocks],
  ["list_goals", KEYS.goals],
  ["list_notes", KEYS.notes],
  ["list_templates", KEYS.templates],
  ["list_invoices", KEYS.invoices],
  ["list_termine", KEYS.termine],
  ["list_week_plans", KEYS.weekPlans],
];

const ENTITY_BACKED_KEYS = new Set<string>(ENTITY_LOADS.map(([, key]) => key));
