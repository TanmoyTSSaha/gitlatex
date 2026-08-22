import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { Card, CardBody } from "@/components/ui/Card";
import { formatRelativeTime } from "@/lib/format";
import type { WorkspaceRow } from "@/lib/workspace";

export function ProjectCard(props: { workspace: WorkspaceRow }) {
  const { workspace } = props;
  const href = `/${encodeURIComponent(workspace.owner)}/${encodeURIComponent(workspace.repo)}?branch=${encodeURIComponent(workspace.branch)}`;

  return (
    <Link href={href} className="block">
      <Card className="h-full hover:border-zinc-700">
        <CardBody className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-2">
            <h3 className="truncate font-medium text-zinc-50">
              {workspace.owner}/{workspace.repo}
            </h3>
            <Badge>{workspace.branch}</Badge>
          </div>
          <p className="text-xs text-zinc-500">
            Last opened {formatRelativeTime(new Date(workspace.last_active_at))}
          </p>
        </CardBody>
      </Card>
    </Link>
  );
}
