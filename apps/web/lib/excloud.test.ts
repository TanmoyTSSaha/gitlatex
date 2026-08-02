import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { ensureWorkerRunning, type VmStatus } from "./excloud.ts";

function status(state: VmStatus["state"], vmId = 42): VmStatus {
  return { vmId, state, rawState: state.toUpperCase() };
}

describe("ensureWorkerRunning", () => {
  it("no-ops when Excloud env is missing", async () => {
    const prevToken = process.env.EXCLOUD_API_TOKEN;
    const prevKey = process.env.EXCLOUD_API_KEY;
    const prevVm = process.env.EXCLOUD_VM_ID;
    delete process.env.EXCLOUD_API_TOKEN;
    delete process.env.EXCLOUD_API_KEY;
    delete process.env.EXCLOUD_VM_ID;

    try {
      const fetchStatus = mock.fn(async () => status("stopped"));
      const start = mock.fn(async () => status("starting"));
      const result = await ensureWorkerRunning({
        fetchStatus: fetchStatus as never,
        start: start as never,
      });
      assert.equal(result.skipped, true);
      assert.equal(fetchStatus.mock.callCount(), 0);
      assert.equal(start.mock.callCount(), 0);
    } finally {
      if (prevToken !== undefined) process.env.EXCLOUD_API_TOKEN = prevToken;
      if (prevKey !== undefined) process.env.EXCLOUD_API_KEY = prevKey;
      if (prevVm !== undefined) process.env.EXCLOUD_VM_ID = prevVm;
    }
  });

  it("does not call start when VM is already running", async () => {
    process.env.EXCLOUD_API_TOKEN = "test-token";
    process.env.EXCLOUD_VM_ID = "42";

    const fetchStatus = mock.fn(async () => status("running"));
    const start = mock.fn(async () => status("starting"));

    const result = await ensureWorkerRunning({
      fetchStatus: fetchStatus as never,
      start: start as never,
      budgetMs: 100,
      sleepFn: async () => {},
    });

    assert.equal(result.skipped, false);
    assert.equal(result.started, false);
    assert.equal(result.state, "running");
    assert.equal(fetchStatus.mock.callCount(), 1);
    assert.equal(start.mock.callCount(), 0);
  });

  it("calls start when VM is stopped", async () => {
    process.env.EXCLOUD_API_TOKEN = "test-token";
    process.env.EXCLOUD_VM_ID = "42";

    let calls = 0;
    const fetchStatus = mock.fn(async () => {
      calls += 1;
      return calls === 1 ? status("stopped") : status("running");
    });
    const start = mock.fn(async () => status("starting"));

    const result = await ensureWorkerRunning({
      fetchStatus: fetchStatus as never,
      start: start as never,
      budgetMs: 5_000,
      sleepFn: async () => {},
    });

    assert.equal(result.skipped, false);
    assert.equal(result.started, true);
    assert.equal(result.state, "running");
    assert.equal(start.mock.callCount(), 1);
    assert.ok(fetchStatus.mock.callCount() >= 2);
  });
});
