import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  CompileRequestSchema,
  SaveRequestSchema,
  CompileJobDataSchema,
  UserSettingsPatchSchema,
  UserSettingsSchema,
} from "./index.js";

describe("CompileRequestSchema", () => {
  it("accepts a minimal valid request", () => {
    const parsed = CompileRequestSchema.parse({
      workspaceId: "ws-1",
      mainFile: "software_engineering_resume.tex",
      files: { "software_engineering_resume.tex": "% draft" },
    });
    assert.equal(parsed.mainFile, "software_engineering_resume.tex");
    assert.equal(parsed.files["software_engineering_resume.tex"], "% draft");
  });

  it("rejects empty mainFile", () => {
    assert.throws(() =>
      CompileRequestSchema.parse({ workspaceId: "ws-1", mainFile: "" }),
    );
  });
});

describe("SaveRequestSchema", () => {
  it("requires newBranchName when mode is new_branch", () => {
    assert.throws(() =>
      SaveRequestSchema.parse({
        workspaceId: "ws-1",
        mode: "new_branch",
        commitMessage: "update resume",
        openPullRequest: true,
        baseBranch: "master",
      }),
    );
  });

  it("accepts new_branch with newBranchName", () => {
    const parsed = SaveRequestSchema.parse({
      workspaceId: "ws-1",
      mode: "new_branch",
      commitMessage: "update resume",
      newBranchName: "feat/resume-tweaks",
      openPullRequest: true,
      baseBranch: "master",
    });
    assert.equal(parsed.openPullRequest, true);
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

  it("accepts optional cloneToken", () => {
    const parsed = CompileJobDataSchema.parse({
      jobId: "job-1",
      workspaceId: "ws-1",
      mainFile: "main.tex",
      patchKey: "patches/job-1.json",
      owner: "acme",
      repo: "paper",
      branch: "main",
      cloneToken: "gho_xxx",
    });
    assert.equal(parsed.cloneToken, "gho_xxx");
  });
});

describe("UserSettingsSchema", () => {
  it("applies defaults", () => {
    const parsed = UserSettingsSchema.parse({});
    assert.equal(parsed.editorFontSize, 14);
    assert.equal(parsed.editorWordWrap, true);
    assert.equal(parsed.defaultSaveMode, "current_branch");
  });
});

describe("UserSettingsPatchSchema", () => {
  it("accepts partial updates", () => {
    const parsed = UserSettingsPatchSchema.parse({ editorFontSize: 16 });
    assert.equal(parsed.editorFontSize, 16);
  });
});
