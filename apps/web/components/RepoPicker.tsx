"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GhRepo } from "@/lib/github";

export function RepoPicker() {
  const router = useRouter();
  const [repos, setRepos] = useState<GhRepo[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/repos");
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as {
            error?: string;
          } | null;
          throw new Error(body?.error ?? `Failed to load repos (${res.status})`);
        }
        const data = (await res.json()) as GhRepo[];
        if (!cancelled) setRepos(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load repos");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((repo) => repo.full_name.toLowerCase().includes(q));
  }, [repos, query]);

  return (
    <div className="flex w-full max-w-lg flex-col gap-4 text-left">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
          Import a project
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Choose a connected repository to open in GitLaTeX.
        </p>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter repositories…"
        className="h-10 w-full rounded-md border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none ring-zinc-400 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-50"
        aria-label="Filter repositories"
      />

      {loading && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Loading…</p>
      )}
      {error && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
        <ul className="max-h-80 overflow-auto rounded-md border border-zinc-200 dark:border-zinc-800">
          {filtered.length === 0 ? (
            <li className="px-3 py-4 text-sm text-zinc-500 dark:text-zinc-400">
              No repositories match.
            </li>
          ) : (
            filtered.map((repo) => {
              const [owner, name] = repo.full_name.split("/");
              return (
                <li key={repo.id} className="border-b border-zinc-100 last:border-b-0 dark:border-zinc-800">
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left text-sm transition-colors hover:bg-zinc-100 dark:hover:bg-zinc-900"
                    onClick={() =>
                      router.push(
                        `/${owner}/${name}?branch=${encodeURIComponent(repo.default_branch)}`,
                      )
                    }
                  >
                    <span className="font-medium text-zinc-900 dark:text-zinc-50">
                      {repo.full_name}
                    </span>
                    <span className="shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
                      {repo.private ? "private" : "public"} · {repo.default_branch}
                    </span>
                  </button>
                </li>
              );
            })
          )}
        </ul>
      )}
    </div>
  );
}
