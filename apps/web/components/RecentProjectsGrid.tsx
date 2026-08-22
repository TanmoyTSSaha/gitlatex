import Link from "next/link";
import { ProjectCard } from "@/components/ProjectCard";
import { Card, CardBody } from "@/components/ui/Card";
import type { WorkspaceRow } from "@/lib/workspace";

export function RecentProjectsGrid(props: { workspaces: WorkspaceRow[] }) {
  if (props.workspaces.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-6 rounded-lg border border-dashed border-zinc-800 py-20 text-center">
        <div className="space-y-2">
          <h2 className="text-lg font-medium text-zinc-200">No projects yet</h2>
          <p className="max-w-sm text-sm text-zinc-500">
            Import a GitHub repository to start editing LaTeX with compile and
            preview.
          </p>
        </div>
        <Link
          href="/import"
          className="inline-flex h-10 items-center justify-center rounded-full bg-zinc-100 px-4 text-sm font-medium text-zinc-900 transition-colors hover:bg-white"
        >
          Import project
        </Link>
      </div>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {props.workspaces.map((workspace) => (
        <ProjectCard key={workspace.id} workspace={workspace} />
      ))}
    </div>
  );
}
