import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildWorkerUserData } from "./worker-user-data.ts";

describe("buildWorkerUserData", () => {
  const script = buildWorkerUserData({
    gitUrl: "https://github.com/example/gitlatex.git",
    gitRef: "master",
    redisUrl: "rediss://redis.example/0",
    databaseUrl: "postgresql://db",
    blobToken: "blob-token",
    excloudToken: "exc-token",
    vmName: "gitlatex-compilation-vm",
    idleStopMs: "600000",
  });

  it("is a bash cloud-init script that installs Node and TeX, not Docker", () => {
    assert.match(script, /^#!/);
    assert.match(script, /nodesource.com\/setup_22/);
    assert.match(script, /texlive-full/);
    assert.match(script, /latexmk/);
    assert.equal(script.includes("docker"), false);
  });

  it("clones the repo, writes worker env, and enables systemd", () => {
    assert.match(script, /git clone/);
    assert.match(script, /github.com\/example\/gitlatex.git/);
    assert.match(script, /--branch "master"/);
    assert.match(script, /EXCLOUD_VM_NAME="gitlatex-compilation-vm"/);
    assert.match(script, /REDIS_URL="rediss:\/\/redis.example\/0"/);
    assert.match(script, /gitlatex-tex-worker.service/);
    assert.match(script, /systemctl enable --now gitlatex-tex-worker/);
    assert.match(script, /file:\.\.\/\.\.\/packages\/shared/);
  });

  it("installs the linked shared package's own dependencies", () => {
    assert.match(script, /cd \/opt\/gitlatex\/repo\/packages\/shared && npm install --omit=dev/);
  });

  it("finishes installing TeX before the worker can take jobs or idle-stop", () => {
    const workerAt = script.indexOf(
      "systemctl enable --now gitlatex-tex-worker",
    );
    const texAt = script.lastIndexOf("texlive-full");
    assert.ok(workerAt >= 0, "worker unit must be enabled");
    assert.ok(texAt < workerAt, "TeX install must finish before the worker starts");
    assert.doesNotMatch(script, /texlive-full.*&\s*$/m);
  });

  it("embeds a git token in the clone URL when provided", () => {
    const withToken = buildWorkerUserData({
      gitUrl: "https://github.com/example/gitlatex.git",
      gitRef: "master",
      gitToken: "ghs_secret",
      redisUrl: "redis://localhost",
      databaseUrl: "postgresql://db",
      blobToken: "blob",
      excloudToken: "exc",
      vmName: "gitlatex-compilation-vm",
    });
    assert.match(withToken, /x-access-token:ghs_secret@github.com/);
  });
});
