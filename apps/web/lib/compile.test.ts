import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CompileJobDataSchema } from "@gitlatex/shared";
import {
  buildCompileJobPayload,
  validateCompilePaths,
} from "./compile.ts";

describe("validateCompilePaths", () => {
  it("accepts relative mainFile and file keys", () => {
    const result = validateCompilePaths("main.tex", {
      "main.tex": "\\documentclass{article}",
      "sections/intro.tex": "% intro",
    });
    assert.equal(result.mainFile, "main.tex");
    assert.deepEqual(Object.keys(result.files).sort(), [
      "main.tex",
      "sections/intro.tex",
    ]);
  });

  it("rejects absolute or traversing mainFile", () => {
    assert.throws(() => validateCompilePaths("/tmp/main.tex", {}), /relative|\.\./);
    assert.throws(() => validateCompilePaths("../main.tex", {}), /\.\./);
  });

  it("rejects unsafe file keys", () => {
    assert.throws(
      () => validateCompilePaths("main.tex", { "../secret.tex": "x" }),
      /\.\./,
    );
    assert.throws(
      () => validateCompilePaths("main.tex", { "C:\\Windows\\a.tex": "x" }),
      /relative/,
    );
  });
});

describe("buildCompileJobPayload", () => {
  it("builds queue payload with Blob patch pathname and no host paths", () => {
    const payload = buildCompileJobPayload({
      jobId: "job-abc",
      workspaceId: "ws-1",
      mainFile: "resume.tex",
      owner: "acme",
      repo: "papers",
      branch: "main",
      cloneToken: "gho_test",
    });

    assert.equal(payload.patchKey, "patches/job-abc.json");
    assert.equal(payload.mainFile, "resume.tex");
    assert.equal(payload.cloneToken, "gho_test");
    assert.ok(!JSON.stringify(payload).includes("/tmp"));
    assert.ok(!JSON.stringify(payload).includes("C:\\"));

    const parsed = CompileJobDataSchema.parse(payload);
    assert.equal(parsed.jobId, "job-abc");
    assert.equal(parsed.cloneToken, "gho_test");
  });

  it("allows omitting cloneToken", () => {
    const payload = buildCompileJobPayload({
      jobId: "job-1",
      workspaceId: "ws-1",
      mainFile: "a.tex",
      owner: "o",
      repo: "r",
      branch: "main",
    });
    const parsed = CompileJobDataSchema.parse(payload);
    assert.equal(parsed.cloneToken, undefined);
  });
});
