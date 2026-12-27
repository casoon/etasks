// @core
import { $tasks, removeTask, updateTask } from '../stores/taskStore';
import { $activeEntry, stopActiveTimer, removeTimeEntriesWhere } from '../stores/timerStore';
import { $billingItems, removeBillingItem, removeTaskLinks } from '../stores/billingStore';
import { removeTermineWhere } from '../stores/terminStore';
import { $projects, removeProject, removeClient } from '../stores/projectStore';

// Delete a task together with its billing item links and stop a timer
// running on it. Time entries stay: they are recorded work, the views label them
// "Gelöschte Aufgabe".
export function deleteTaskCascade(id: string): void {
  if ($activeEntry.get()?.taskId === id) stopActiveTimer();
  removeTaskLinks(id);
  removeTask(id);
}

// Plan the task for another day: its slot and Top-3 rank belong to the old one.
export function postponeTask(id: string, plannedDate: string): void {
  updateTask(id, { plannedDate, scheduledStart: null, scheduledEnd: null, priorityRank: null });
}

// Take the task off its day (no planned date, slot or Top-3 rank), so it is back among the unplanned tasks.
export function moveTaskToPool(id: string): void {
  updateTask(id, { plannedDate: null, scheduledStart: null, scheduledEnd: null, priorityRank: null });
}

// Delete a project with everything that belongs to it: tasks, their time entries,
// billing items (with links) and appointments. Invoices are kept.
export function deleteProjectCascade(projectId: string): void {
  const taskIds = new Set($tasks.get().filter((t) => t.projectId === projectId).map((t) => t.id));
  for (const id of taskIds) deleteTaskCascade(id);
  removeTimeEntriesWhere((e) => taskIds.has(e.taskId) || e.projectId === projectId);
  for (const item of $billingItems.get().filter((i) => i.projectId === projectId)) {
    removeBillingItem(item.id);
  }
  removeTermineWhere((t) => t.projectId === projectId);
  removeProject(projectId);
}

// Delete a client with all its projects (see deleteProjectCascade) and its appointments.
// Invoices are kept with their clientId; the invoice list shows them without a client.
export function deleteClientCascade(clientId: string): void {
  for (const p of $projects.get().filter((p) => p.clientId === clientId)) {
    deleteProjectCascade(p.id);
  }
  removeTermineWhere((t) => t.clientId === clientId);
  removeClient(clientId);
}
