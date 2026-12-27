import { beforeEach, describe, expect, it, vi } from "vitest";

const openTenant = vi.fn();
const syncFromDatabase = vi.fn();
const reinitStores = vi.fn();
const command = vi.fn();

vi.mock("@casoon/origin-client", () => ({ command }));
vi.mock("./platform", () => ({ isTauriAvailable: () => true }));
vi.mock("../stores/configStore", () => ({ openTenant }));
vi.mock("./storage", () => ({ syncFromDatabase }));
vi.mock("./storeInit", () => ({ reinitStores }));
vi.mock("./notificationScheduler", () => ({ startNotificationScheduler: vi.fn() }));
vi.mock("./exportService", () => ({ scheduleDailySnapshot: vi.fn() }));

describe("activateTenant", () => {
  beforeEach(() => {
    vi.resetModules();
    for (const m of [openTenant, syncFromDatabase, reinitStores, command]) m.mockReset();
    command.mockResolvedValue(null);
  });

  it("does not initialise the stores when the workspace cannot be read", async () => {
    syncFromDatabase.mockRejectedValue(new Error("boom"));
    const { activateTenant } = await import("./appBootstrap");
    await expect(activateTenant("/a.db")).rejects.toThrow("boom");
    expect(reinitStores).not.toHaveBeenCalled();
  });

  it("opens the previous workspace again when a switch fails", async () => {
    const { activateTenant } = await import("./appBootstrap");
    const { dbWrite } = await import("./dbWrites");
    await activateTenant("/a.db");
    syncFromDatabase.mockRejectedValueOnce(new Error("boom"));
    await expect(activateTenant("/b.db")).rejects.toThrow("boom");
    expect(openTenant).toHaveBeenLastCalledWith("/a.db");
    expect(reinitStores).toHaveBeenCalledTimes(1);
    await dbWrite("db_set", {});
    expect(command).toHaveBeenCalledTimes(1);
  });

  it("rejects writes when the previous workspace cannot be opened either", async () => {
    const { activateTenant } = await import("./appBootstrap");
    const { dbWrite } = await import("./dbWrites");
    await activateTenant("/a.db");
    openTenant.mockRejectedValue(new Error("weg"));
    await expect(activateTenant("/b.db")).rejects.toThrow("weg");
    await expect(dbWrite("db_set", {})).rejects.toThrow("Kein Arbeitsbereich");
    expect(command).not.toHaveBeenCalled();
  });
});
