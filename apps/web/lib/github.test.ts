import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { listRepos, getRepoTree, getFileContent } from "./github.ts";

describe("listRepos", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("paginates via Link header and stops at page cap", async () => {
    const pages: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      pages.push(url);
      if (url.includes("page=2") || pages.length === 2) {
        return new Response(JSON.stringify([{ id: 2, full_name: "o/b" }]), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify([{ id: 1, full_name: "o/a" }]), {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          link: '<https://api.github.com/user/repos?per_page=100&page=2>; rel="next"',
        },
      });
    }) as typeof fetch;

    const repos = await listRepos("tok");
    assert.equal(repos.length, 2);
    assert.equal(repos[0].full_name, "o/a");
    assert.equal(repos[1].full_name, "o/b");
    assert.equal(pages.length, 2);
  });

  it("throws on non-ok response", async () => {
    globalThis.fetch = (async () =>
      new Response("nope", { status: 401 })) as typeof fetch;
    await assert.rejects(() => listRepos("tok"), /GitHub repos failed: 401/);
  });
});

describe("getRepoTree", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("returns blob and tree entries", async () => {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          tree: [
            { path: "src", type: "tree", sha: "t1" },
            { path: "src/a.tex", type: "blob", sha: "b1", size: 10 },
            { path: "readme", type: "commit", sha: "c1" },
          ],
        }),
        { status: 200 },
      )) as typeof fetch;

    const tree = await getRepoTree("tok", "o", "r", "main");
    assert.equal(tree.length, 2);
    assert.equal(tree[0].path, "src");
    assert.equal(tree[1].path, "src/a.tex");
  });

  it("throws when tree is truncated", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ tree: [], truncated: true }), {
        status: 200,
      })) as typeof fetch;

    await assert.rejects(
      () => getRepoTree("tok", "o", "r", "main"),
      /truncated/,
    );
  });
});

describe("getFileContent", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("decodes base64 content to utf8", async () => {
    const text = "hello \\documentclass{article}";
    const b64 = Buffer.from(text, "utf8").toString("base64");
    let requested = "";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      requested = String(input);
      return new Response(
        JSON.stringify({ content: b64, encoding: "base64", sha: "abc" }),
        { status: 200 },
      );
    }) as typeof fetch;

    const result = await getFileContent("tok", "o", "r", "docs/main.tex", "main");
    assert.equal(result.content, text);
    assert.equal(result.sha, "abc");
    assert.match(requested, /contents\/docs\/main\.tex/);
    assert.match(requested, /ref=main/);
  });

  it("throws on unexpected encoding", async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ content: "x", encoding: "utf-8", sha: "s" }), {
        status: 200,
      })) as typeof fetch;

    await assert.rejects(
      () => getFileContent("tok", "o", "r", "a.tex", "main"),
      /Unexpected file payload/,
    );
  });
});
