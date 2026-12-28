import { beforeEach, describe, expect, it, vi } from "vitest";

const command = vi.fn(() => Promise.resolve(null));

vi.mock("./platform", () => ({
  isTauriAvailable: () => true,
}));

vi.mock("@casoon/origin-client", () => ({
  command,
}));

describe("storage entity key routing", () => {
  beforeEach(() => {
    command.mockReset();
  });

  it("does not mirror entity-backed keys into the KV table", async () => {
    const { storageSet, storageRemove, KEYS } = await import("./storage");

    storageSet(KEYS.tasks, [{ id: "task-1" }]);
    storageRemove(KEYS.tasks);

    expect(command).not.toHaveBeenCalledWith("db_set", expect.anything());
    expect(command).not.toHaveBeenCalledWith("db_remove", expect.anything());
  });

  it("still mirrors legacy keys into the KV table", async () => {
    const { storageSet, storageRemove, KEYS } = await import("./storage");

    storageSet(KEYS.exportMeta, { lastSnapshotDate: "2026-03-28" });
    storageRemove(KEYS.exportMeta);

    expect(command).toHaveBeenCalledWith("db_set", {
      key: KEYS.exportMeta,
      value: JSON.stringify({ lastSnapshotDate: "2026-03-28" }),
    });
    expect(command).toHaveBeenCalledWith("db_remove", {
      key: KEYS.exportMeta,
    });
  });
});

describe("syncFromDatabase", () => {
  const store = new Map<string, string>();
  const toast = vi.fn();

  beforeEach(() => {
    store.clear();
    command.mockReset();
    toast.mockReset();
    vi.resetModules();
    vi.doMock("./logger", () => ({
      logger: { error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() },
    }));
    vi.doMock("../stores/toastStore", () => ({ toast }));
    vi.stubGlobal("window", { localStorage: {} });
    vi.stubGlobal("localStorage", {
      get length() {
        return store.size;
      },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  function mockDb(failing: string[] = [], kv: Record<string, string> = {}) {
    command.mockImplementation(((cmd: string, args?: { key: string }) => {
      if (failing.includes(cmd)) return Promise.reject(new Error("boom"));
      if (cmd === "db_all_keys") return Promise.resolve(Object.keys(kv));
      if (cmd === "db_get") return Promise.resolve(kv[args!.key] ?? null);
      return Promise.resolve([]);
    }) as never);
  }

  it("replaces the data of the previous workspace, keeps UI prefs and clears the old mirror", async () => {
    store.set("etasks:tasks", '[{"id":"mirror"}]');
    store.set("etasks:kanban:collapsed:x", "1");
    const { syncFromDatabase, storageGet, KEYS } = await import("./storage");
    mockDb([], { "etasks:exportMeta": '{"v":1}', "etasks:old": "[1]" });
    await syncFromDatabase();
    mockDb([], { "etasks:exportMeta": '{"v":2}' });

    await syncFromDatabase();

    expect(storageGet(KEYS.exportMeta)).toEqual({ v: 2 });
    expect(storageGet("etasks:old")).toBeNull();
    expect(storageGet(KEYS.tasks)).toEqual([]);
    expect([...store.keys()]).toEqual(["etasks:kanban:collapsed:x"]);
  });

  it.each(["list_tasks", "db_all_keys", "db_get"])("throws and keeps the loaded data when %s fails", async (failing) => {
    const { syncFromDatabase, storageGet, storageSet, KEYS } = await import("./storage");
    storageSet(KEYS.tasks, [{ id: "loaded" }]);
    mockDb([failing], { "etasks:exportMeta": "{}" });

    await expect(syncFromDatabase()).rejects.toThrow("boom");

    expect(storageGet(KEYS.tasks)).toEqual([{ id: "loaded" }]);
  });

  it("does not depend on localStorage in the desktop app", async () => {
    const { storageGet, storageSet, KEYS } = await import("./storage");
    storageSet(KEYS.tasks, [{ id: "t" }]);
    expect(storageGet(KEYS.tasks)).toEqual([{ id: "t" }]);
    expect(store.size).toBe(0);
  });
});

describe("DB write failures", () => {
  it("logs every failure but shows a single toast per burst", async () => {
    const toast = vi.fn();
    const error = vi.fn();
    vi.resetModules();
    vi.doMock("./logger", () => ({ logger: { error } }));
    vi.doMock("../stores/toastStore", () => ({ toast }));
    command.mockReset();
    command.mockRejectedValue(new Error("disk full"));
    const { storageSet, storageRemove, KEYS } = await import("./storage");

    storageSet(KEYS.exportMeta, { a: 1 });
    storageSet(KEYS.exportMeta, { a: 2 });
    storageRemove(KEYS.exportMeta);
    await new Promise((r) => setTimeout(r, 0));

    expect(error).toHaveBeenCalledTimes(3);
    expect(toast).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(expect.stringContaining("Speichern fehlgeschlagen"), "error", 6000);
  });
});
