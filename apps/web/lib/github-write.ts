import { assertSafeRelPath } from "./workspace";

export type SaveWriteMode = "current_branch" | "new_branch";

export type GithubWriteInput = {
  token: string;
  owner: string;
  repo: string;
  /** Workspace / current branch */
  branch: string;
  mode: SaveWriteMode;
  commitMessage: string;
  files: Record<string, string>;
  newBranchName?: string;
  baseBranch?: string;
  openPullRequest?: boolean;
  /** Blob sha each file had when it was read (null: the file must not exist yet). */
  baseShas?: Record<string, string | null>;
};

export type GithubWriteResult = {
  commitSha: string;
  branch: string;
  pullRequestUrl?: string;
  /** New blob sha of every committed file. */
  shas: Record<string, string>;
};

export type SaveTargets = {
  baseBranch: string;
  targetBranch: string;
  createNewRef: boolean;
  openPullRequest: boolean;
};

export class GithubWriteError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "GithubWriteError";
  }
}

const GH_HEADERS = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "Content-Type": "application/json",
});

/**
 * Resolve which branch to read from / write to based on save mode.
 * Pure helper — unit-tested without hitting GitHub.
 */
export function resolveSaveTargets(input: {
  mode: SaveWriteMode;
  branch: string;
  newBranchName?: string;
  baseBranch?: string;
  openPullRequest?: boolean;
}): SaveTargets {
  if (input.mode === "current_branch") {
    if (input.openPullRequest) {
      throw new GithubWriteError(
        400,
        "openPullRequest requires mode new_branch",
      );
    }
    return {
      baseBranch: input.branch,
      targetBranch: input.branch,
      createNewRef: false,
      openPullRequest: false,
    };
  }

  if (!input.newBranchName?.trim()) {
    throw new GithubWriteError(
      400,
      "newBranchName is required when mode is new_branch",
    );
  }

  return {
    baseBranch: input.baseBranch?.trim() || input.branch,
    targetBranch: input.newBranchName.trim(),
    createNewRef: true,
    openPullRequest: Boolean(input.openPullRequest),
  };
}

/** Validate and normalize relative paths for save payloads. */
export function validateSaveFiles(
  files: Record<string, string>,
): Record<string, string> {
  const safe: Record<string, string> = {};
  for (const [rel, content] of Object.entries(files)) {
    const key = assertSafeRelPath(rel);
    if (typeof content !== "string") {
      throw new GithubWriteError(400, `File content must be a string: ${key}`);
    }
    safe[key] = content;
  }
  return safe;
}

async function ghJson<T>(
  token: string,
  url: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...GH_HEADERS(token),
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as {
      message?: string;
    } | null;
    const message = body?.message ?? `GitHub request failed: ${res.status}`;

    if (
      res.status === 422 &&
      /not a fast.forward|update is not a fast forward/i.test(message)
    ) {
      throw new GithubWriteError(
        409,
        "Branch has new commits; refresh and try again (no force-push).",
      );
    }

    throw new GithubWriteError(
      res.status === 404 ? 404 : res.status >= 500 ? 502 : res.status,
      message,
    );
  }

  if (res.status === 204) {
    return undefined as T;
  }
  return (await res.json()) as T;
}

/**
 * Commit dirty text files via GitHub Git Data API (no local clone).
 * Never force-pushes.
 */
export async function commitViaGithubApi(
  input: GithubWriteInput,
): Promise<GithubWriteResult> {
  const files = validateSaveFiles(input.files);
  if (Object.keys(files).length === 0) {
    throw new GithubWriteError(400, "No files to save");
  }

  const targets = resolveSaveTargets({
    mode: input.mode,
    branch: input.branch,
    newBranchName: input.newBranchName,
    baseBranch: input.baseBranch,
    openPullRequest: input.openPullRequest,
  });

  const { owner, repo, token } = input;
  const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  // 1. Resolve base branch tip SHA
  const ref = await ghJson<{ object: { sha: string } }>(
    token,
    `${base}/git/ref/heads/${encodeURIComponent(targets.baseBranch)}`,
  );
  const baseCommitSha = ref.object.sha;

  // 2. Base tree from that commit
  const baseCommit = await ghJson<{ tree: { sha: string } }>(
    token,
    `${base}/git/commits/${baseCommitSha}`,
  );
  const baseTreeSha = baseCommit.tree.sha;

  // Refuse to overwrite a file that changed since it was read. A later push
  // is caught by the non-force ref update below.
  if (input.baseShas) {
    const current = await ghJson<{
      tree: { path: string; sha: string }[];
      truncated?: boolean;
    }>(token, `${base}/git/trees/${baseTreeSha}?recursive=1`);
    if (current.truncated) {
      throw new GithubWriteError(422, "Repository too large to check for conflicts");
    }
    const now = new Map(current.tree.map((e) => [e.path, e.sha]));
    for (const [path, sha] of Object.entries(input.baseShas)) {
      if ((now.get(path) ?? null) !== sha) {
        throw new GithubWriteError(
          409,
          `${path} changed on GitHub since it was read; reload it and apply your change again.`,
        );
      }
    }
  }

  // 3. Blobs for each dirty file
  const treeEntries: Array<{
    path: string;
    mode: "100644";
    type: "blob";
    sha: string;
  }> = [];

  for (const [path, content] of Object.entries(files)) {
    const blob = await ghJson<{ sha: string }>(token, `${base}/git/blobs`, {
      method: "POST",
      body: JSON.stringify({ content, encoding: "utf-8" }),
    });
    treeEntries.push({
      path,
      mode: "100644",
      type: "blob",
      sha: blob.sha,
    });
  }

  // 4. New tree rooted on base
  const newTree = await ghJson<{ sha: string }>(token, `${base}/git/trees`, {
    method: "POST",
    body: JSON.stringify({
      base_tree: baseTreeSha,
      tree: treeEntries,
    }),
  });

  // 5. Commit
  const commit = await ghJson<{ sha: string }>(token, `${base}/git/commits`, {
    method: "POST",
    body: JSON.stringify({
      message: input.commitMessage,
      tree: newTree.sha,
      parents: [baseCommitSha],
    }),
  });

  // 6. Update current branch OR create new branch ref (never force)
  if (targets.createNewRef) {
    await ghJson(token, `${base}/git/refs`, {
      method: "POST",
      body: JSON.stringify({
        ref: `refs/heads/${targets.targetBranch}`,
        sha: commit.sha,
      }),
    });
  } else {
    await ghJson(
      token,
      `${base}/git/refs/heads/${encodeURIComponent(targets.targetBranch)}`,
      {
        method: "PATCH",
        body: JSON.stringify({
          sha: commit.sha,
          force: false,
        }),
      },
    );
  }

  const result: GithubWriteResult = {
    commitSha: commit.sha,
    branch: targets.targetBranch,
    shas: Object.fromEntries(treeEntries.map((e) => [e.path, e.sha])),
  };

  // 7. Optional PR
  if (targets.openPullRequest) {
    const pr = await ghJson<{ html_url: string }>(token, `${base}/pulls`, {
      method: "POST",
      body: JSON.stringify({
        title: input.commitMessage,
        head: targets.targetBranch,
        base: targets.baseBranch,
        body: input.commitMessage,
      }),
    });
    result.pullRequestUrl = pr.html_url;
  }

  return result;
}
