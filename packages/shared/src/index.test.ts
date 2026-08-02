import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CompileRequestSchema,
  SaveRequestSchema,
  CompileJobDataSchema,
} from "./index.js";

describe("CompileRequestSchema", () => {
  it("accepts a minimal valid request", () => {
    const parsed = CompileRequestSchema.parse({
      workspaceId: "ws-1",
      mainFile: "main.tex",
    });
    assert.equal(parsed.workspaceId, "ws-1");
    assert.deepEqual(parsed.files, {});
  });
});

describe("SaveRequestSchema", () => {
  it("requires newBranchName when mode is new_branch", () => {
    assert.throws(() =>
      SaveRequestSchema.parse({
        workspaceId: "ws-1",
        mode: "new_branch",
        commitMessage: "save",
      }),
    );
  });

  it("rejects openPullRequest without new_branch mode", () => {
    assert.throws(() =>
      SaveRequestSchema.parse({
        workspaceId: "ws-1",
        mode: "current_branch",
        commitMessage: "save",
        openPullRequest: true,
      }),
    );
  });
});

describe("CompileJobDataSchema", () => {
  it("accepts a full job payload", () => {
    const parsed = CompileJobDataSchema.parse({
      jobId: "job-1",
      workspaceId: "ws-1",
      mainFile: "main.tex",
      patchKey: "patches/job-1.json",
      owner: "acme",
      repo: "paper",
      branch: "main",
    });
    assert.equal(parsed.jobId, "job-1");
  });
});
