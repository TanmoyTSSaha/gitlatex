import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { compileLatex, latexmkInvocation } from "./compile.js";
import { applyPatchFiles } from "./clone.js";

describe("applyPatchFiles", () => {
  it("writes relative files under workspace", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "gitlatex-patch-"));
    try {
      await applyPatchFiles(dir, {
        "main.tex": "hello",
        "nested/a.tex": "world",
      });
      const { readFile } = await import("node:fs/promises");
      assert.equal(await readFile(path.join(dir, "main.tex"), "utf8"), "hello");
      assert.equal(
        await readFile(path.join(dir, "nested/a.tex"), "utf8"),
        "world",
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("rejects parent traversal paths", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "gitlatex-patch-"));
    try {
      await assert.rejects(
        () => applyPatchFiles(dir, { "../x.tex": "nope" }),
        /Unsafe/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("latexmkInvocation", () => {
  it("ignores rc files, options-like names and worker secrets", () => {
    const { args, env } = latexmkInvocation("-e.tex", {
      PATH: "/bin",
      DATABASE_URL: "secret",
      REDIS_URL: "secret",
    });
    assert.equal(args[0], "-norc");
    assert.equal(args.at(-1), "./-e.tex");
    assert.deepEqual(env, { PATH: "/bin" });
  });
});

describe("compileLatex", () => {
  const hasLatexmk =
    spawnSync("latexmk", ["-version"], { encoding: "utf8" }).status === 0;

  it("compiles a minimal document when latexmk is available", async (t) => {
    if (!hasLatexmk) {
      t.skip("latexmk not installed — skipping integration");
      return;
    }

    const dir = await mkdtemp(path.join(tmpdir(), "gitlatex-tex-"));
    try {
      await writeFile(
        path.join(dir, "main.tex"),
        String.raw`\documentclass{article}\begin{document}Hi\end{document}`,
        "utf8",
      );
      const result = await compileLatex({
        workspaceDir: dir,
        mainFile: "main.tex",
        timeoutMs: 60_000,
      });
      assert.equal(result.ok, true);
      assert.ok(result.pdfPath);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("fails when main file is missing", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "gitlatex-tex-miss-"));
    try {
      await mkdir(dir, { recursive: true });
      await assert.rejects(
        () =>
          compileLatex({
            workspaceDir: dir,
            mainFile: "missing.tex",
            timeoutMs: 5_000,
          }),
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
