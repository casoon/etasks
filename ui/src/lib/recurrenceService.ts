// @core
import type { Task, RecurrenceRule } from '../domain/types';
import { today, isRecurringDueOn } from '../domain/dateUtils';
import { createTask } from '../domain/taskService';
import { loadTasks, upsertTask } from './db';

export function isDue(rule: RecurrenceRule, lastDate: string, targetDate: string): boolean {
  if (lastDate && targetDate <= lastDate) return false;
  return isRecurringDueOn(rule, targetDate);
}

/** The task a recurring template creates for `plannedDate`. */
export function createInstance(template: Task, plannedDate: string): Task {
  return createTask({
    title: template.title,
    estimatedMinutes: template.estimatedMinutes,
    tags: template.tags,
    notes: template.notes,
    plannedDate,
    projectId: template.projectId,
    sourceTaskId: template.id,
  });
}

export function generateDueInstances(allTasks: Task[], targetDate: string): Task[] {
  const recurringTemplates = allTasks.filter(t => t.recurrence && !t.sourceTaskId);
  const existingInstances = allTasks.filter(t => t.sourceTaskId && t.plannedDate === targetDate);
  const existingSourceIds = new Set(existingInstances.map(t => t.sourceTaskId!));

  const newTasks: Task[] = [];

  for (const template of recurringTemplates) {
    if (existingSourceIds.has(template.id)) continue;
    if (template.generatedDates?.includes(targetDate)) continue;
    if (!isDue(template.recurrence!, template.plannedDate ?? '', targetDate)) continue;

    newTasks.push(createInstance(template, targetDate));
  }

  return newTasks;
}

const GENERATED_DATES_KEPT = 60;

/** Saves the instance and remembers its day on the template, so one that is removed from
 *  "Heute" or deleted is not generated again. */
export function saveInstance(template: Task, instance: Task): Task[] {
  upsertTask({
    ...template,
    generatedDates: [...(template.generatedDates ?? []), instance.plannedDate!].slice(-GENERATED_DATES_KEPT),
  });
  return upsertTask(instance);
}

// Creates today's instances. Returns whether anything was created.
export function initRecurringTasks(): boolean {
  const allTasks = loadTasks();
  const newInstances = generateDueInstances(allTasks, today());
  for (const task of newInstances) {
    saveInstance(allTasks.find((t) => t.id === task.sourceTaskId)!, task);
  }
  return newInstances.length > 0;
}
