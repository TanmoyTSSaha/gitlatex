import Link from "next/link";
import { auth } from "@/lib/auth";
import { listWorkspaces } from "@/lib/workspace";
import { RecentProjectsGrid } from "@/components/RecentProjectsGrid";
import { Button } from "@/components/ui/Button";
import { SectionHeader } from "@/components/ui/SectionHeader";

export default async function DashboardPage() {
  const session = await auth();
  const userId = session?.user?.id;
  const workspaces = userId ? await listWorkspaces(userId) : [];

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        title="Projects"
        description="Recently opened repositories"
        action={
          <Link href="/import">
            <Button>Import project</Button>
          </Link>
        }
      />
      <RecentProjectsGrid workspaces={workspaces} />
    </div>
  );
}
