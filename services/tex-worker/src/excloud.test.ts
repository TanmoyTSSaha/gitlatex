import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseInstanceList,
  pickAliveNamedVm,
  stopExcloudVm,
} from "./excloud.ts";

describe("parseInstanceList", () => {
  it("reads items from the inventory response and skips terminated", () => {
    const items = parseInstanceList({
      items: [
        { name: "gitlatex-compilation-vm", vm_id: 9, state: "STOPPED" },
        { name: "gitlatex-compilation-vm", vm_id: 8, state: "TERMINATED" },
        { name: "other", vm_id: 1, state: "RUNNING" },
      ],
    });
    const found = pickAliveNamedVm(items, "gitlatex-compilation-vm");
    assert.equal(found?.vmId, 9);
    assert.equal(found?.state, "stopped");
  });
});

describe("stopExcloudVm", () => {
  it("lists by name then POSTs stop with that vm_id", async () => {
    process.env.EXCLOUD_API_TOKEN = "test-token";
    const calls: Array<{ url: string; method: string; body: string | null }> =
      [];
    const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method || "GET";
      const body = typeof init?.body === "string" ? init.body : null;
      calls.push({ url, method, body });
      if (method === "GET") {
        return new Response(
          JSON.stringify({
            items: [
              {
                name: "gitlatex-compilation-vm",
                vm_id: 77,
                state: "RUNNING",
              },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 200 });
    };

    await stopExcloudVm(fetchFn as typeof fetch);
    assert.equal(calls.length, 2);
    assert.match(calls[0].url, /\/compute\/instances/);
    assert.equal(calls[0].method, "GET");
    assert.equal(calls[1].method, "POST");
    assert.match(calls[1].url, /\/compute\/stop/);
    assert.equal(calls[1].body, JSON.stringify({ vm_id: 77 }));
  });
});
