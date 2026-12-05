export type GhRepo = {
  id: number;
  full_name: string;
  private: boolean;
  default_branch: string;
  html_url: string;
};

export type GhTreeEntry = {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
};

const GH_HEADERS = (token: string) => ({
  Authorization: `Bearer ${token}`,
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
});

const MAX_REPO_PAGES = 5;

function nextLink(linkHeader: string | null): string | null {
  if (!linkHeader) return null;
  const match = linkHeader.match(/<([^>]+)>;\s*rel="next"/);
  return match?.[1] ?? null;
}

export async function listRepos(token: string): Promise<GhRepo[]> {
  const repos: GhRepo[] = [];
  let url: string | null =
    "https://api.github.com/user/repos?per_page=100&sort=updated";
  let pages = 0;

  while (url && pages < MAX_REPO_PAGES) {
    const res = await fetch(url, { headers: GH_HEADERS(token) });
    if (!res.ok) throw new Error(`GitHub repos failed: ${res.status}`);
    repos.push(...((await res.json()) as GhRepo[]));
    url = nextLink(res.headers.get("link"));
    pages += 1;
  }

  return repos;
}

export async function getRepoTree(
  token: string,
  owner: string,
  repo: string,
  branch: string,
): Promise<GhTreeEntry[]> {
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
    { headers: GH_HEADERS(token) },
  );
  if (!res.ok) throw new Error(`GitHub tree failed: ${res.status}`);
  const data = (await res.json()) as {
    tree: GhTreeEntry[];
    truncated?: boolean;
  };
  if (data.truncated) {
    throw new Error(
      "GitHub tree truncated; repo too large for MVP recursive tree",
    );
  }
  return data.tree.filter((e) => e.type === "blob" || e.type === "tree");
}

export async function getFileContent(
  token: string,
  owner: string,
  repo: string,
  path: string,
  ref: string,
): Promise<{ content: string; sha: string }> {
  const encodedPath = path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`,
    { headers: GH_HEADERS(token) },
  );
  if (!res.ok) throw new Error(`GitHub file failed: ${res.status}`);
  const data = (await res.json()) as {
    content?: string;
    encoding?: string;
    sha: string;
  };
  if (typeof data.content !== "string" || data.encoding !== "base64") {
    throw new Error("Unexpected file payload");
  }
  const content = Buffer.from(data.content, "base64").toString("utf8");
  return { content, sha: data.sha };
}
