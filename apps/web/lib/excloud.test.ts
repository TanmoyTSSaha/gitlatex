import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { ensureWorkerRunning, buildCreatePayload, resolveWorkerUserDataInput, type VmStatus } from "./excloud.ts";

function status(state: VmStatus["state"], vmId = 42): VmStatus {
  return { vmId, state, rawState: state.toUpperCase() };
}

function listed(
  state: VmStatus["state"],
  opts?: { vmId?: number; name?: string },
) {
  return {
    vmId: opts?.vmId ?? 42,
    name: opts?.name ?? "gitlatex-compilation-vm",
    state,
    rawState: state.toUpperCase(),
  };
}

function withToken(run: () => Promise<void>): Promise<void> {
  const prevToken = process.env.EXCLOUD_API_TOKEN;
  const prevKey = process.env.EXCLOUD_API_KEY;
  process.env.EXCLOUD_API_TOKEN = "test-token";
  delete process.env.EXCLOUD_API_KEY;
  return run().finally(() => {
    if (prevToken !== undefined) process.env.EXCLOUD_API_TOKEN = prevToken;
    else delete process.env.EXCLOUD_API_TOKEN;
    if (prevKey !== undefined) process.env.EXCLOUD_API_KEY = prevKey;
    else delete process.env.EXCLOUD_API_KEY;
  });
}

describe("ensureWorkerRunning", () => {
  it("throws when Excloud token is missing", async () => {
    const prevToken = process.env.EXCLOUD_API_TOKEN;
    const prevKey = process.env.EXCLOUD_API_KEY;
    delete process.env.EXCLOUD_API_TOKEN;
    delete process.env.EXCLOUD_API_KEY;

    try {
      const listVms = mock.fn(async () => [listed("stopped")]);
      await assert.rejects(
        () =>
          ensureWorkerRunning({
            listVms: listVms as never,
          }),
        /EXCLOUD_API_TOKEN/,
      );
      assert.equal(listVms.mock.callCount(), 0);
    } finally {
      if (prevToken !== undefined) process.env.EXCLOUD_API_TOKEN = prevToken;
      if (prevKey !== undefined) process.env.EXCLOUD_API_KEY = prevKey;
    }
  });

  it("does not call start or create when a named VM is already running", async () => {
    await withToken(async () => {
      const listVms = mock.fn(async () => [listed("running")]);
      const start = mock.fn(async () => status("starting"));
      const createVm = mock.fn(async () => status("pending"));

      const result = await ensureWorkerRunning({
        listVms: listVms as never,
        start: start as never,
        createVm: createVm as never,
        budgetMs: 100,
        sleepFn: async () => {},
      });

      assert.equal(result.skipped, false);
      assert.equal(result.started, false);
      assert.equal(result.state, "running");
      assert.match(result.message, /TeX Live|cloud-init|worker/i);
      assert.equal(start.mock.callCount(), 0);
      assert.equal(createVm.mock.callCount(), 0);
    });
  });

  it("ignores TERMINATED VMs with the same name", async () => {
    await withToken(async () => {
      const listVms = mock.fn(async () => [listed("terminated")]);
      const start = mock.fn(async () => status("starting"));
      const createVm = mock.fn(async () => status("pending", 99));

      const result = await ensureWorkerRunning({
        listVms: listVms as never,
        start: start as never,
        createVm: createVm as never,
      });

      assert.equal(createVm.mock.callCount(), 1);
      assert.equal(start.mock.callCount(), 0);
      assert.equal(result.created, true);
      assert.equal(result.state, "pending");
    });
  });

  it("calls start when a named VM is stopped", async () => {
    await withToken(async () => {
      const listVms = mock.fn(async () => [listed("stopped")]);
      const createVm = mock.fn(async () => status("pending"));
      let calls = 0;
      const fetchStatus = mock.fn(async () => {
        calls += 1;
        return calls === 1 ? status("starting") : status("running");
      });
      const start = mock.fn(async () => status("starting"));

      const result = await ensureWorkerRunning({
        listVms: listVms as never,
        createVm: createVm as never,
        fetchStatus: fetchStatus as never,
        start: start as never,
        budgetMs: 5_000,
        sleepFn: async () => {},
      });

      assert.equal(result.skipped, false);
      assert.equal(result.started, true);
      assert.equal(result.state, "running");
      assert.equal(start.mock.callCount(), 1);
      assert.equal(createVm.mock.callCount(), 0);
      assert.equal(start.mock.calls[0].arguments[0], 42);
    });
  });

  it("creates a VM when none with the name exist", async () => {
    await withToken(async () => {
      const listVms = mock.fn(async () => []);
      const start = mock.fn(async () => status("starting"));
      const createVm = mock.fn(async () => status("pending", 7));

      const result = await ensureWorkerRunning({
        listVms: listVms as never,
        start: start as never,
        createVm: createVm as never,
        budgetMs: 5_000,
        sleepFn: async () => {},
      });

      assert.equal(createVm.mock.callCount(), 1);
      assert.equal(start.mock.callCount(), 0);
      assert.equal(result.created, true);
      assert.equal(result.started, true);
      assert.equal(result.state, "pending");
    });
  });

  it("re-lists and starts when create fails because the name exists", async () => {
    await withToken(async () => {
      let lists = 0;
      const listVms = mock.fn(async () => {
        lists += 1;
        return lists === 1 ? [] : [listed("stopped")];
      });
      const createVm = mock.fn(async () => {
        throw new Error("Excloud create VM failed (409): name already exists");
      });
      const start = mock.fn(async () => status("starting"));
      const fetchStatus = mock.fn(async () => status("running"));

      const result = await ensureWorkerRunning({
        listVms: listVms as never,
        createVm: createVm as never,
        start: start as never,
        fetchStatus: fetchStatus as never,
        budgetMs: 5_000,
        sleepFn: async () => {},
      });

      assert.equal(createVm.mock.callCount(), 1);
      assert.equal(start.mock.callCount(), 1);
      assert.equal(result.started, true);
      assert.equal(result.state, "running");
    });
  });
});

describe("buildCreatePayload", () => {
  it("uses locked hardware defaults", () => {
    const payload = buildCreatePayload("#!/bin/bash\ntrue\n");
    assert.equal(payload.name, "gitlatex-compilation-vm");
    assert.equal(payload.zone_id, 1);
    assert.equal(payload.subnet_id, 1041);
    assert.equal(payload.image_id, 10);
    assert.equal(payload.instance_type, "m1a.large");
    assert.equal(payload.allocate_public_ipv4, true);
    assert.deepEqual(payload.root_volume, { zone_id: 1, size_gib: 40 });
    assert.equal(payload.user_data, "#!/bin/bash\ntrue\n");
  });
});

describe("resolveWorkerUserDataInput git clone", () => {
  function withCreateEnv(run: () => void): void {
    const keys = [
      "EXCLOUD_API_TOKEN",
      "EXCLOUD_WORKER_GIT_URL",
      "EXCLOUD_WORKER_GIT_REF",
      "VERCEL_GIT_REPO_OWNER",
      "VERCEL_GIT_REPO_SLUG",
      "VERCEL_GIT_COMMIT_REF",
      "REDIS_URL",
      "DATABASE_URL",
      "BLOB_READ_WRITE_TOKEN",
    ] as const;
    const prev: Record<string, string | undefined> = {};
    for (const key of keys) prev[key] = process.env[key];
    process.env.EXCLOUD_API_TOKEN = "test-token";
    process.env.REDIS_URL = "redis://localhost";
    process.env.DATABASE_URL = "postgresql://db";
    process.env.BLOB_READ_WRITE_TOKEN = "blob";
    delete process.env.EXCLOUD_WORKER_GIT_URL;
    delete process.env.EXCLOUD_WORKER_GIT_REF;
    delete process.env.VERCEL_GIT_REPO_OWNER;
    delete process.env.VERCEL_GIT_REPO_SLUG;
    delete process.env.VERCEL_GIT_COMMIT_REF;
    try {
      run();
    } finally {
      for (const key of keys) {
        if (prev[key] !== undefined) process.env[key] = prev[key];
        else delete process.env[key];
      }
    }
  }

  it("defaults to this GitHub repo on master", () => {
    withCreateEnv(() => {
      const input = resolveWorkerUserDataInput();
      assert.equal(
        input.gitUrl,
        "https://github.com/TanmoyTSSaha/gitlatex.git",
      );
      assert.equal(input.gitRef, "master");
    });
  });

  it("uses Vercel git metadata when present", () => {
    withCreateEnv(() => {
      process.env.VERCEL_GIT_REPO_OWNER = "acme";
      process.env.VERCEL_GIT_REPO_SLUG = "gitlatex";
      process.env.VERCEL_GIT_COMMIT_REF = "feat/worker";
      const input = resolveWorkerUserDataInput();
      assert.equal(input.gitUrl, "https://github.com/acme/gitlatex.git");
      assert.equal(input.gitRef, "feat/worker");
    });
  });
});
