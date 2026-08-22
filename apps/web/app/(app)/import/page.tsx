import { hasRepoScope } from "@/lib/auth";
import { ConnectRepos } from "@/components/ConnectRepos";
import { RepoPicker } from "@/components/RepoPicker";
import { SectionHeader } from "@/components/ui/SectionHeader";

export default async function ImportPage() {
  const canListRepos = await hasRepoScope();

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        title="Import"
        description={
          canListRepos
            ? "Choose a connected repository to open in GitLaTeX."
            : "Connect GitHub repositories to get started."
        }
      />
      {canListRepos ? <RepoPicker /> : <ConnectRepos />}
    </div>
  );
}
