// @module:calendar
import { atom, computed } from 'nanostores';
import type { CalendarBlock } from '../domain/types';
import { $activeDate, $tasks, updateTask } from './taskStore';
import { createBlockFromTask, moveBlock as domainMoveBlock } from '../domain/calendarService';
import { loadBlocks, upsertBlock, deleteBlock as dbDeleteBlock } from '../lib/db';

// ── State ─────────────────────────────────────────────────────────────────────

/** Stored blocks without a task. The slot of a task lives in the task itself (scheduledStart). */
export const $blocks = atom<CalendarBlock[]>([]);

// ── Derived ──────────────────────────────────────────────────────────────────

/** Everything planned on the active day: the slots of its tasks plus the stored blocks. */
export const $todayBlocks = computed([$blocks, $tasks, $activeDate], (blocks, tasks, date) => [
  ...tasks
    .filter((t) => t.scheduledStart && t.plannedDate === date)
    .map((t) => createBlockFromTask(t, new Date(t.scheduledStart!))),
  ...blocks.filter((b) => b.date === date),
]);

// ── Actions ───────────────────────────────────────────────────────────────────

/** Older versions also stored a block per scheduled task; those copies are removed here. */
export function initBlocks(): void {
  for (const block of loadBlocks()) if (block.taskId) dbDeleteBlock(block.id);
  $blocks.set(loadBlocks());
}

export function scheduleTask(taskId: string, start: Date, date: string): void {
  updateTask(taskId, { plannedDate: date, scheduledStart: start.toISOString(), scheduledEnd: null });
}

export function unscheduleTask(taskId: string): void {
  updateTask(taskId, { scheduledStart: null, scheduledEnd: null });
}

export function moveBlock(block: CalendarBlock, newStart: Date): void {
  if (block.taskId) scheduleTask(block.taskId, newStart, block.date);
  else $blocks.set(upsertBlock(domainMoveBlock(block, newStart)));
}

export function removeBlock(block: CalendarBlock): void {
  if (block.taskId) unscheduleTask(block.taskId);
  else $blocks.set(dbDeleteBlock(block.id));
}
