import { revalidatePath } from "next/cache";
import { auth } from "@/lib/auth";
import { revokeGrant, type GrantRow } from "@/lib/oauth-store";
import { Card, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

async function disconnectAction(formData: FormData) {
  "use server";
  const userId = (await auth())?.user?.id;
  if (!userId) return;
  await revokeGrant(String(formData.get("id")), userId);
  revalidatePath("/settings");
}

const day = (d: Date) => d.toISOString().slice(0, 10);

export function AppsSection(props: { grants: GrantRow[] }) {
  return (
    <Card>
      <CardBody className="space-y-6">
        <div>
          <h2 className="text-lg font-medium text-zinc-50">Connected apps</h2>
          <p className="mt-1 text-sm text-zinc-400">
            AI agents that can read and edit your projects through MCP.
          </p>
        </div>
        {props.grants.length === 0 && <p className="text-sm text-zinc-500">Nothing is connected.</p>}
        <ul className="space-y-3">
          {props.grants.map((g) => (
            <li key={g.id} className="flex items-center justify-between gap-4">
              <div>
                <p className="text-sm text-zinc-200">{g.name}</p>
                <p className="text-xs text-zinc-500">
                  Connected {day(g.created_at)}
                  {g.last_used_at && ` · last used ${day(g.last_used_at)}`}
                </p>
              </div>
              <form action={disconnectAction}>
                <input type="hidden" name="id" value={g.id} />
                <Button type="submit" variant="ghost" size="sm">
                  Disconnect
                </Button>
              </form>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
