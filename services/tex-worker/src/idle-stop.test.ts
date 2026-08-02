import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { createIdleStopController } from "./idle-stop.ts";

describe("createIdleStopController", () => {
  it("arms idle timer when queue is empty after settle", async () => {
    const timeouts: Array<{ fn: () => void; ms: number }> = [];
    const ctrl = createIdleStopController({
      getQueueDepth: async () => 0,
      stopVm: async () => {},
      idleMs: 1000,
      setTimeoutFn: ((fn: () => void, ms: number) => {
        timeouts.push({ fn: fn as () => void, ms });
        return timeouts.length as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout,
      clearTimeoutFn: (() => {}) as typeof clearTimeout,
      exitFn: () => {},
      log: () => {},
    });

    await ctrl.onJobSettled();
    assert.equal(ctrl.isArmed(), true);
    assert.equal(timeouts.length, 1);
    assert.equal(timeouts[0].ms, 1000);
  });

  it("cancels idle timer when a job becomes active", async () => {
    let cleared = 0;
    const ctrl = createIdleStopController({
      getQueueDepth: async () => 0,
      stopVm: async () => {},
      idleMs: 1000,
      setTimeoutFn: ((fn: () => void) => {
        void fn;
        return 1 as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout,
      clearTimeoutFn: (() => {
        cleared += 1;
      }) as typeof clearTimeout,
      exitFn: () => {},
      log: () => {},
    });

    await ctrl.onJobSettled();
    assert.equal(ctrl.isArmed(), true);
    ctrl.onJobActive();
    assert.equal(ctrl.isArmed(), false);
    assert.ok(cleared >= 1);
  });

  it("stops VM and exits when idle timer fires with empty queue", async () => {
    const stopVm = mock.fn(async () => {});
    const exitFn = mock.fn((_code: number) => {});
    let idleCb: (() => void) | null = null;

    const ctrl = createIdleStopController({
      getQueueDepth: async () => 0,
      stopVm: stopVm as never,
      idleMs: 50,
      setTimeoutFn: ((fn: () => void) => {
        idleCb = fn as () => void;
        return 1 as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout,
      clearTimeoutFn: (() => {}) as typeof clearTimeout,
      exitFn: exitFn as never,
      log: () => {},
    });

    await ctrl.onJobSettled();
    assert.ok(idleCb);
    await (idleCb as () => void | Promise<void>)();
    // allow microtask for async onIdleElapsed
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(stopVm.mock.callCount(), 1);
    assert.equal(exitFn.mock.callCount(), 1);
    assert.equal(exitFn.mock.calls[0].arguments[0], 0);
    void ctrl;
  });

  it("does not stop when queue has jobs at timer fire", async () => {
    const stopVm = mock.fn(async () => {});
    const exitFn = mock.fn((_code: number) => {});
    let depth = 0;
    let idleCb: (() => void) | null = null;

    createIdleStopController({
      getQueueDepth: async () => depth,
      stopVm: stopVm as never,
      idleMs: 50,
      setTimeoutFn: ((fn: () => void) => {
        idleCb = fn as () => void;
        return 1 as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout,
      clearTimeoutFn: (() => {}) as typeof clearTimeout,
      exitFn: exitFn as never,
      log: () => {},
    }).armIdleTimer();

    depth = 2;
    await (idleCb as () => void | Promise<void>)();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(stopVm.mock.callCount(), 0);
    assert.equal(exitFn.mock.callCount(), 0);
  });
});
