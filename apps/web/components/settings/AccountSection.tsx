import { signOutAction } from "@/lib/actions";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

export function AccountSection(props: {
  user: {
    id?: string;
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}) {
  return (
    <Card>
      <CardBody className="space-y-6">
        <div>
          <h2 className="text-lg font-medium text-zinc-50">Account</h2>
          <p className="mt-1 text-sm text-zinc-400">
            Your GitHub identity in GitLaTeX.
          </p>
        </div>
        <dl className="space-y-4 text-sm">
          {props.user.image && (
            <div>
              <dt className="text-zinc-500">Avatar</dt>
              <dd className="mt-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={props.user.image}
                  alt=""
                  className="h-12 w-12 rounded-full"
                />
              </dd>
            </div>
          )}
          <div>
            <dt className="text-zinc-500">Name</dt>
            <dd className="mt-1 text-zinc-200">{props.user.name ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">Email</dt>
            <dd className="mt-1 text-zinc-200">{props.user.email ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-zinc-500">User ID</dt>
            <dd className="mt-1 font-mono text-xs text-zinc-400">
              {props.user.id ?? "—"}
            </dd>
          </div>
        </dl>
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" size="sm">
            Sign out
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}
