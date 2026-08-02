import { describe, it } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { assertSafeRelPath, resolveUnderRoot } from "./paths.js";

describe("assertSafeRelPath", () => {
  it("accepts simple relative paths", () => {
    assert.equal(assertSafeRelPath("main.tex"), "main.tex");
    assert.equal(assertSafeRelPath("src/chapters/intro.tex"), "src/chapters/intro.tex");
    assert.equal(assertSafeRelPath("  figs/a.png  "), "figs/a.png");
  });

  it("rejects empty paths", () => {
    assert.throws(() => assertSafeRelPath(""), /empty/);
    assert.throws(() => assertSafeRelPath("   "), /empty/);
  });

  it("rejects null bytes", () => {
    assert.throws(() => assertSafeRelPath("foo\0bar"), /null/);
  });

  it("rejects absolute paths", () => {
    assert.throws(() => assertSafeRelPath("/etc/passwd"), /relative/);
    assert.throws(() => assertSafeRelPath("\\Windows\\System32"), /relative/);
    assert.throws(() => assertSafeRelPath("C:\\Users\\x"), /relative/);
    assert.throws(() => assertSafeRelPath("D:/tmp/x"), /relative/);
  });

  it("rejects parent traversal", () => {
    assert.throws(() => assertSafeRelPath("../secret"), /\.\./);
    assert.throws(() => assertSafeRelPath("a/../../b"), /\.\./);
    assert.throws(() => assertSafeRelPath("a\\..\\b"), /\.\./);
  });

  it("allows a segment named with dots that is not '..'", () => {
    assert.equal(assertSafeRelPath("file..tex"), "file..tex");
    assert.equal(assertSafeRelPath(".gitignore"), ".gitignore");
  });
});

describe("resolveUnderRoot", () => {
  it("resolves under the workspace root", () => {
    const root = path.resolve("/tmp/ws");
    assert.equal(
      resolveUnderRoot(root, "nested/a.tex"),
      path.resolve(root, "nested/a.tex"),
    );
  });

  it("rejects traversal that would escape", () => {
    const root = path.resolve("/tmp/ws");
    assert.throws(() => resolveUnderRoot(root, "../outside.tex"), /\.\.|escapes/);
  });
});
