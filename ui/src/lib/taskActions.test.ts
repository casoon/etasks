import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = new Map<string, unknown>();
vi.mock('./storage', () => ({
  KEYS: new Proxy({}, { get: (_t, k) => `etasks:${String(k)}` }),
  storageGet: (key: string) => storage.get(key) ?? null,
  storageSet: (key: string, value: unknown) => void storage.set(key, value),
  reportDbWriteError: () => {},
}));
vi.mock('./platform', () => ({ isTauriAvailable: () => false, isMac: () => true }));
vi.mock('@casoon/origin-client', () => ({ command: vi.fn() }));
vi.mock('./timerService', () => ({ startTimer: vi.fn(), stopTimer: vi.fn() }));
vi.mock('../stores/coreBridge', () => ({
  $bridgeTimeEntries: { set: () => {}, get: () => [] },
  $bridgeInvoices: { set: () => {}, get: () => [] },
}));

import { $activeDate, $tasks, updateTask } from '../stores/taskStore';
import { $blocks, $todayBlocks, initBlocks, moveBlock, removeBlock, scheduleTask } from '../stores/calendarStore';
import { $timeEntries } from '../stores/timerStore';
import { $billingItems, $billingItemTasks, $unlockedBillingItemIds } from '../stores/billingStore';
import { $termine } from '../stores/terminStore';
import { $clients, $projects } from '../stores/projectStore';
import { deleteClientCascade, deleteProjectCascade, deleteTaskCascade, moveTaskToPool, postponeTask } from './taskActions';

const now = '2026-03-10T10:00:00.000Z';
const task = (id: string, projectId: string, status = 'todo') =>
  ({ id, title: id, projectId, status, tags: [], createdAt: now, updatedAt: now }) as never;
const item = (id: string, projectId: string) =>
  ({ id, projectId, title: id, billingType: 'fixed', sortOrder: 0, createdAt: now, updatedAt: now }) as never;
const termin = (id: string, o: object) =>
  ({ id, date: '2026-03-10', startTime: '10:00', durationMinutes: 30, type: 'meeting', title: id, billable: false, createdAt: now, updatedAt: now, ...o }) as never;

function seed<T>(atom: { set: (v: T) => void }, key: string, value: T) {
  storage.set(`etasks:${key}`, value);
  atom.set(value);
}

beforeEach(() => {
  storage.clear();
  seed($clients, 'clients', [{ id: 'c1', name: 'C1' }, { id: 'c2', name: 'C2' }] as never);
  seed($projects, 'projects', [{ id: 'p1', clientId: 'c1' }, { id: 'p2', clientId: 'c2' }] as never);
  seed($tasks, 'tasks', [task('t1', 'p1'), task('t2', 'p1', 'done'), task('t3', 'p2')]);
  seed($timeEntries, 'timeEntries', [
    { id: 'e1', taskId: 't1', projectId: 'p1' },
    { id: 'e2', taskId: 't3', projectId: 'p2' },
  ] as never);
  seed($billingItems, 'billingItems', [item('b1', 'p1'), item('b2', 'p2')]);
  seed($billingItemTasks, 'billingItemTasks', [
    { billingItemId: 'b1', taskId: 't1', createdAt: now },
    { billingItemId: 'b1', taskId: 't2', createdAt: now },
  ]);
  seed($termine, 'termine', [termin('m1', { projectId: 'p1' }), termin('m2', { clientId: 'c1' }), termin('m3', { clientId: 'c2' })]);
});

describe('deleteTaskCascade', () => {
  it('removes billing item links so the item can become billable', () => {
    deleteTaskCascade('t1');
    expect($billingItemTasks.get().map((l) => l.taskId)).toEqual(['t2']);
    expect($unlockedBillingItemIds.get()).toEqual(['b1']);
  });
});

describe('deleteProjectCascade', () => {
  it('removes tasks, time entries, billing items, links and appointments of the project only', () => {
    deleteProjectCascade('p1');
    expect($projects.get().map((p) => p.id)).toEqual(['p2']);
    expect($tasks.get().map((t) => t.id)).toEqual(['t3']);
    expect($timeEntries.get().map((e) => e.id)).toEqual(['e2']);
    expect($billingItems.get().map((i) => i.id)).toEqual(['b2']);
    expect($billingItemTasks.get()).toEqual([]);
    expect($termine.get().map((t) => t.id)).toEqual(['m2', 'm3']);
  });
});

describe('deleteClientCascade', () => {
  it('removes the client with its projects and appointments', () => {
    deleteClientCascade('c1');
    expect($clients.get().map((c) => c.id)).toEqual(['c2']);
    expect($projects.get().map((p) => p.id)).toEqual(['p2']);
    expect($tasks.get().map((t) => t.id)).toEqual(['t3']);
    expect($termine.get().map((t) => t.id)).toEqual(['m3']);
  });
});

describe('calendar blocks', () => {
  const task1 = () => $tasks.get().find((t) => t.id === 't1')!;

  it('shows the slot of a task with its current estimate, moves and removes it in the task', () => {
    $activeDate.set('2026-03-10');
    scheduleTask('t1', new Date('2026-03-10T09:00:00.000Z'), '2026-03-10');
    updateTask('t1', { estimatedMinutes: 90 });
    const [block] = $todayBlocks.get();
    expect(block.end).toBe('2026-03-10T10:30:00.000Z');
    moveBlock(block, new Date('2026-03-10T11:00:00.000Z'));
    expect(task1().scheduledStart).toBe('2026-03-10T11:00:00.000Z');
    removeBlock($todayBlocks.get()[0]);
    expect(task1().scheduledStart).toBeNull();
    expect(task1().plannedDate).toBe('2026-03-10');
    expect($todayBlocks.get()).toEqual([]);
  });

  it('drops stored copies of task slots on load and keeps blocks without a task', () => {
    const block = (id: string, taskId?: string) => ({ id, taskId, start: now, end: now, date: '2026-03-10' }) as never;
    seed($blocks, 'blocks', [block('b1', 't1'), block('b2')]);
    initBlocks();
    expect($blocks.get().map((b) => b.id)).toEqual(['b2']);
  });
});

describe('updateTask', () => {
  it('keeps updatedAt when touch is false', () => {
    updateTask('t1', { sortOrder: 5 }, { touch: false });
    const t = $tasks.get().find((x) => x.id === 't1')!;
    expect(t.sortOrder).toBe(5);
    expect(t.updatedAt).toBe(now);
  });
});

describe('moveTaskToPool / postponeTask', () => {
  const planned = () =>
    seed($tasks, 'tasks', [
      {
        ...(task('t1', 'p1') as object),
        plannedDate: '2026-03-10',
        scheduledStart: '2026-03-10T09:00:00.000Z',
        scheduledEnd: '2026-03-10T10:00:00.000Z',
        priorityRank: 1,
      } as never,
      { ...(task('t2', 'p1') as object), plannedDate: '2026-03-10', priorityRank: 2 } as never,
    ]);
  it('moves the task to the pool: no date, no slot, no Top-3 rank', () => {
    planned();
    moveTaskToPool('t1');
    const t1 = $tasks.get().find((t) => t.id === 't1')!;
    expect(t1.plannedDate).toBeNull();
    expect(t1.scheduledStart).toBeNull();
    expect(t1.scheduledEnd).toBeNull();
    expect(t1.priorityRank).toBeNull();
    const t2 = $tasks.get().find((t) => t.id === 't2')!;
    expect(t2.plannedDate).toBe('2026-03-10');
    expect(t2.priorityRank).toBe(2);
  });

  it('postpones to the given day and clears slot and rank', () => {
    planned();
    postponeTask('t1', '2026-03-11');
    const t1 = $tasks.get().find((t) => t.id === 't1')!;
    expect(t1.plannedDate).toBe('2026-03-11');
    expect(t1.scheduledStart).toBeNull();
    expect(t1.priorityRank).toBeNull();
  });
});
