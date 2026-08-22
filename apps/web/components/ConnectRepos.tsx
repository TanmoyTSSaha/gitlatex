import { connectReposAction } from "@/lib/actions";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";

/**
 * Second step after identity login (Vercel-style):
 * user grants repo access, then picks a repo inside the app.
 */
export function ConnectRepos() {
  return (
    <Card className="max-w-2xl">
      <CardBody className="flex flex-col items-center gap-6 py-10 text-center">
        <div className="flex flex-col gap-2">
          <h2 className="text-lg font-medium text-zinc-50">
            Connect repositories
          </h2>
          <p className="text-sm text-zinc-400">
            Grant GitHub repository access, then choose which project to open.
          </p>
        </div>
        <form action={connectReposAction}>
          <Button type="submit">Connect repositories</Button>
        </form>
      </CardBody>
    </Card>
  );
}
