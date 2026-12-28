import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { notify, config } = vi.hoisted(() => ({
  notify: vi.fn(),
  config: { profile: { shutdown_time: '17:00', break_interval_minutes: 0 } },
}));
vi.mock('./notifications', () => ({ notify }));
vi.mock('../stores/configStore', () => ({ $appConfig: { get: () => config } }));
vi.mock('../stores/uiStore', () => ({ $energyCheckPending: { set: vi.fn() }, openToday: vi.fn() }));

import { startNotificationScheduler, stopNotificationScheduler } from './notificationScheduler';

beforeEach(() => {
  vi.useFakeTimers();
  notify.mockClear();
});
afterEach(() => {
  stopNotificationScheduler();
  vi.useRealTimers();
});

describe('shutdown reminder', () => {
  it('comes once a day, also when the exact minute was slept through', () => {
    vi.setSystemTime(new Date(2026, 2, 10, 16, 58));
    startNotificationScheduler();
    vi.advanceTimersByTime(60_000);
    expect(notify).not.toHaveBeenCalled();
    vi.setSystemTime(new Date(2026, 2, 10, 17, 20));
    vi.advanceTimersByTime(5 * 60_000);
    expect(notify).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date(2026, 2, 11, 17, 0));
    vi.advanceTimersByTime(60_000);
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
