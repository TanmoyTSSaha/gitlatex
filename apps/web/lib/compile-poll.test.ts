import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compileStartMessage,
  COMPILE_POLL_INITIAL_MS,
  COMPILE_POLL_MAX_MS,
  COMPILE_POLL_TIMEOUT_MS,
  QUEUED_COMPILE_HINT,
  compileStatusHint,
  nextCompilePollDelayMs,
} from "./compile-poll.ts";

describe("nextCompilePollDelayMs", () => {
  it("starts at 3s and doubles up to 15s", () => {
    assert.equal(nextCompilePollDelayMs(0), 3_000);
    assert.equal(nextCompilePollDelayMs(1), 6_000);
    assert.equal(nextCompilePollDelayMs(2), 12_000);
    assert.equal(nextCompilePollDelayMs(3), 15_000);
    assert.equal(nextCompilePollDelayMs(8), 15_000);
  });

  it("never polls as fast as once per second", () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      assert.ok(nextCompilePollDelayMs(attempt) > 1_000);
      assert.ok(nextCompilePollDelayMs(attempt) <= COMPILE_POLL_MAX_MS);
    }
    assert.ok(COMPILE_POLL_INITIAL_MS > 1_000);
    assert.ok(COMPILE_POLL_TIMEOUT_MS >= 15 * 60 * 1000);
  });
});

describe("compileStatusHint", () => {
  it("explains queued jobs wait on the worker, not the VM RUNNING flag", () => {
    assert.equal(compileStatusHint("queued"), QUEUED_COMPILE_HINT);
    assert.match(compileStatusHint("active") ?? "", /latexmk/i);
    assert.equal(compileStatusHint("completed"), undefined);
  });
});

describe("compileStartMessage", () => {
  it("gives a different wait for a new, a stopped and a running server", () => {
    assert.match(compileStartMessage({ state: "pending", started: true, created: true }), /10–20 minutes/);
    assert.match(compileStartMessage({ state: "starting", started: true }), /1–3 minutes/);
    assert.match(compileStartMessage({ state: "running", started: false }), /under a minute/);
    assert.match(compileStartMessage(undefined), /few minutes/);
  });
});
