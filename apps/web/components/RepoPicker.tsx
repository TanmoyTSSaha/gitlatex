"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { GhRepo } from "@/lib/github";
import { Input } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { cn } from "@/lib/cn";

export function RepoPicker(props: { className?: string }) {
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
    <div className={cn("flex w-full flex-col gap-4", props.className)}>
      <Input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Filter repositories…"
        aria-label="Filter repositories"
      />

      {loading && (
        <p className="text-sm text-zinc-500">Loading repositories…</p>
      )}
      {error && (
        <p className="text-sm text-red-400" role="alert">
          {error}
        </p>
      )}

      {!loading && !error && (
        <ul className="max-h-[32rem] overflow-auto rounded-lg border border-zinc-800">
          {filtered.length === 0 ? (
            <li className="px-4 py-6 text-center text-sm text-zinc-500">
              No repositories match.
            </li>
          ) : (
            filtered.map((repo) => {
              const [owner, name] = repo.full_name.split("/");
              return (
                <li
                  key={repo.id}
                  className="border-b border-zinc-800 last:border-b-0"
                >
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm transition-colors hover:bg-zinc-900"
                    onClick={() =>
                      router.push(
                        `/${owner}/${name}?branch=${encodeURIComponent(repo.default_branch)}`,
                      )
                    }
                  >
                    <span className="font-medium text-zinc-50">
                      {repo.full_name}
                    </span>
                    <Badge>
                      {repo.private ? "private" : "public"} ·{" "}
                      {repo.default_branch}
                    </Badge>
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
