import { connectReposAction } from "@/lib/actions";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";

export function GitHubSection(props: {
  hasRepoScope: boolean;
  scope?: string;
}) {
  return (
    <Card>
      <CardBody className="space-y-6">
        <div>
          <h2 className="text-lg font-medium text-zinc-50">GitHub</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Manage repository access for GitLaTeX.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-zinc-300">Repository access</span>
          <Badge
            className={
              props.hasRepoScope
                ? "border-emerald-900 text-emerald-400"
                : "border-amber-900 text-amber-400"
            }
          >
            {props.hasRepoScope ? "Connected" : "Not connected"}
          </Badge>
        </div>
        {props.scope && (
          <p className="font-mono text-xs text-zinc-500">
            Scopes: {props.scope}
          </p>
        )}
        <form action={connectReposAction}>
          <Button type="submit" variant="ghost" size="sm">
            {props.hasRepoScope ? "Reconnect repositories" : "Connect repositories"}
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
