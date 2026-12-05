import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  resolveSaveTargets,
  validateSaveFiles,
  commitViaGithubApi,
  GithubWriteError,
} from "./github-write.ts";

describe("resolveSaveTargets", () => {
  it("commits to current branch without creating a ref or PR", () => {
    const targets = resolveSaveTargets({
      mode: "current_branch",
      branch: "main",
    });
    assert.deepEqual(targets, {
      baseBranch: "main",
      targetBranch: "main",
      createNewRef: false,
      openPullRequest: false,
    });
  });

  it("rejects openPullRequest on current_branch", () => {
    assert.throws(
      () =>
        resolveSaveTargets({
          mode: "current_branch",
          branch: "main",
          openPullRequest: true,
        }),
      (err: unknown) =>
        err instanceof GithubWriteError &&
        err.status === 400 &&
        /openPullRequest/.test(err.message),
    );
  });

  it("creates new branch from baseBranch (or workspace branch)", () => {
    assert.deepEqual(
      resolveSaveTargets({
        mode: "new_branch",
        branch: "main",
        newBranchName: "feat/tweaks",
        openPullRequest: true,
      }),
      {
        baseBranch: "main",
        targetBranch: "feat/tweaks",
        createNewRef: true,
        openPullRequest: true,
      },
    );

    assert.deepEqual(
      resolveSaveTargets({
        mode: "new_branch",
        branch: "main",
        newBranchName: "feat/tweaks",
        baseBranch: "develop",
        openPullRequest: false,
      }),
      {
        baseBranch: "develop",
        targetBranch: "feat/tweaks",
        createNewRef: true,
        openPullRequest: false,
      },
    );
  });

  it("requires newBranchName for new_branch mode", () => {
    assert.throws(
      () =>
        resolveSaveTargets({
          mode: "new_branch",
          branch: "main",
        }),
      /newBranchName/,
    );
  });
});

describe("validateSaveFiles", () => {
  it("keeps safe relative paths", () => {
    const files = validateSaveFiles({
      "main.tex": "% ok",
      "src/a.tex": "x",
    });
    assert.equal(files["main.tex"], "% ok");
    assert.equal(files["src/a.tex"], "x");
  });

  it("rejects path traversal", () => {
    assert.throws(() => validateSaveFiles({ "../secret": "x" }), /\.\./);
  });
});

describe("commitViaGithubApi", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  function mockGithubSequence(
    handlers: Array<(url: string, init?: RequestInit) => Response | undefined>,
  ) {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method ?? "GET").toUpperCase();
      let body: unknown;
      if (init?.body && typeof init.body === "string") {
        body = JSON.parse(init.body);
      }
      calls.push({ url, method, body });

      for (const handler of handlers) {
        const res = handler(url, init);
        if (res) return res;
      }
      return new Response(JSON.stringify({ message: `unhandled ${method} ${url}` }), {
        status: 500,
      });
    }) as typeof fetch;
    return calls;
  }

  it("updates current branch ref without force and without PR", async () => {
    const calls = mockGithubSequence([
      (url) =>
        url.includes("/git/ref/heads/main") && !url.includes("/git/refs/")
          ? new Response(JSON.stringify({ object: { sha: "base-commit" } }), {
              status: 200,
            })
          : undefined,
      (url) =>
        url.includes("/git/commits/base-commit")
          ? new Response(JSON.stringify({ tree: { sha: "base-tree" } }), {
              status: 200,
            })
          : undefined,
      (url, init) =>
        url.endsWith("/git/blobs") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "blob-1" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/trees") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-tree" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/commits") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-commit" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.includes("/git/refs/heads/main") && init?.method === "PATCH"
          ? new Response(JSON.stringify({ ref: "refs/heads/main" }), {
              status: 200,
            })
          : undefined,
    ]);

    const result = await commitViaGithubApi({
      token: "tok",
      owner: "acme",
      repo: "paper",
      branch: "main",
      mode: "current_branch",
      commitMessage: "save edits",
      files: { "main.tex": "% draft" },
    });

    assert.equal(result.commitSha, "new-commit");
    assert.equal(result.branch, "main");
    assert.equal(result.pullRequestUrl, undefined);

    const patch = calls.find((c) => c.method === "PATCH");
    assert.ok(patch);
    assert.deepEqual(patch!.body, { sha: "new-commit", force: false });
    assert.equal(
      calls.some((c) => c.url.includes("/pulls")),
      false,
    );
  });

  it("creates new branch ref and opens a PR when requested", async () => {
    const calls = mockGithubSequence([
      (url) =>
        url.includes("/git/ref/heads/main")
          ? new Response(JSON.stringify({ object: { sha: "base-commit" } }), {
              status: 200,
            })
          : undefined,
      (url) =>
        url.includes("/git/commits/base-commit")
          ? new Response(JSON.stringify({ tree: { sha: "base-tree" } }), {
              status: 200,
            })
          : undefined,
      (url, init) =>
        url.endsWith("/git/blobs") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "blob-1" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/trees") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-tree" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/commits") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-commit" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/refs") && init?.method === "POST"
          ? new Response(JSON.stringify({ ref: "refs/heads/feat/x" }), {
              status: 201,
            })
          : undefined,
      (url, init) =>
        url.endsWith("/pulls") && init?.method === "POST"
          ? new Response(
              JSON.stringify({
                html_url: "https://github.com/acme/paper/pull/7",
              }),
              { status: 201 },
            )
          : undefined,
    ]);

    const result = await commitViaGithubApi({
      token: "tok",
      owner: "acme",
      repo: "paper",
      branch: "main",
      mode: "new_branch",
      commitMessage: "tweaks",
      newBranchName: "feat/x",
      openPullRequest: true,
      files: { "a.tex": "hi" },
    });

    assert.equal(result.branch, "feat/x");
    assert.equal(result.pullRequestUrl, "https://github.com/acme/paper/pull/7");

    const createRef = calls.find(
      (c) => c.method === "POST" && c.url.endsWith("/git/refs"),
    );
    assert.deepEqual(createRef?.body, {
      ref: "refs/heads/feat/x",
      sha: "new-commit",
    });

    const pr = calls.find(
      (c) => c.method === "POST" && c.url.endsWith("/pulls"),
    );
    assert.deepEqual(pr?.body, {
      title: "tweaks",
      head: "feat/x",
      base: "main",
      body: "tweaks",
    });
  });

  it("surfaces non-fast-forward conflicts clearly", async () => {
    mockGithubSequence([
      (url) =>
        url.includes("/git/ref/heads/main")
          ? new Response(JSON.stringify({ object: { sha: "base-commit" } }), {
              status: 200,
            })
          : undefined,
      (url) =>
        url.includes("/git/commits/base-commit")
          ? new Response(JSON.stringify({ tree: { sha: "base-tree" } }), {
              status: 200,
            })
          : undefined,
      (url, init) =>
        url.endsWith("/git/blobs") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "blob-1" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/trees") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-tree" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.endsWith("/git/commits") && init?.method === "POST"
          ? new Response(JSON.stringify({ sha: "new-commit" }), { status: 201 })
          : undefined,
      (url, init) =>
        url.includes("/git/refs/heads/main") && init?.method === "PATCH"
          ? new Response(
              JSON.stringify({
                message: "Update is not a fast forward",
              }),
              { status: 422 },
            )
          : undefined,
    ]);

    await assert.rejects(
      () =>
        commitViaGithubApi({
          token: "tok",
          owner: "acme",
          repo: "paper",
          branch: "main",
          mode: "current_branch",
          commitMessage: "save",
          files: { "main.tex": "x" },
        }),
      (err: unknown) =>
        err instanceof GithubWriteError &&
        err.status === 409 &&
        /no force-push/i.test(err.message),
    );
  });
});

describe("commitViaGithubApi conflict check", () => {
  const realFetch = globalThis.fetch;
  afterEach(() => {
    globalThis.fetch = realFetch;
  });

  it("refuses to overwrite a file that changed since it was read, writing nothing", async () => {
    const writes: string[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      if (init?.method) writes.push(url);
      const body = url.includes("/git/ref/")
        ? { object: { sha: "c1" } }
        : url.includes("/git/commits/")
          ? { tree: { sha: "t1" } }
          : { tree: [{ path: "cv.tex", sha: "newer" }] };
      return Response.json(body);
    }) as typeof fetch;
    for (const baseShas of [{ "cv.tex": "older" }, { "cv.tex": null }]) {
      await assert.rejects(
        commitViaGithubApi({
          token: "t",
          owner: "o",
          repo: "r",
          branch: "main",
          mode: "current_branch",
          commitMessage: "m",
          files: { "cv.tex": "x" },
          baseShas,
        }),
        (err: unknown) => err instanceof GithubWriteError && err.status === 409,
      );
    }
    assert.deepEqual(writes, []);
  });
});
