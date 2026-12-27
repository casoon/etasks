// @core
import { command } from '@casoon/origin-client';
import { openTenant } from '../stores/configStore';
import { syncFromDatabase } from './storage';
import { blockDbWrites, runWorkspaceSwitch } from './dbWrites';
import { reinitStores } from './storeInit';
import { startNotificationScheduler } from './notificationScheduler';
import { scheduleDailySnapshot } from './exportService';

let loadedPath: string | null = null;

/**
 * Opens a tenant, loads it from SQLite, then reinitializes all stores.
 * This keeps tenant switching consistent across setup, settings, and sidebar UI.
 *
 * If the workspace cannot be read, the previous one is opened again and the error is thrown on.
 */
export async function activateTenant(path: string, displayName?: string): Promise<void> {
  await runWorkspaceSwitch(async () => {
    try {
      await openTenant(path, displayName);
      await syncFromDatabase();
    } catch (error) {
      if (loadedPath) await reopen(loadedPath);
      throw error;
    }
  });
  loadedPath = path;
  reinitStores();
  startNotificationScheduler();
  void scheduleDailySnapshot();
}

// The cache still holds this workspace, only the database connection has to follow.
async function reopen(path: string): Promise<void> {
  try {
    await openTenant(path);
  } catch {
    blockDbWrites('Kein Arbeitsbereich geöffnet. Bitte die App neu starten.');
  }
}

/** True, wenn die Datenbankdatei des Arbeitsbereichs noch existiert (db_open würde sonst eine leere anlegen). */
export async function tenantDbExists(path: string): Promise<boolean> {
  return command<boolean>('file_exists', { path });
}
