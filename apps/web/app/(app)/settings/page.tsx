import { auth, hasRepoScope } from "@/lib/auth";
import { getUserSettings } from "@/lib/user-settings";
import {
  SettingsNav,
  type SettingsSection,
} from "@/components/settings/SettingsNav";
import { AccountSection } from "@/components/settings/AccountSection";
import { GitHubSection } from "@/components/settings/GitHubSection";
import { EditorSection } from "@/components/settings/EditorSection";
import { CompileSection } from "@/components/settings/CompileSection";
import { AppsSection } from "@/components/settings/AppsSection";
import { listGrants } from "@/lib/oauth-store";
import { SectionHeader } from "@/components/ui/SectionHeader";

type PageProps = {
  searchParams: Promise<{ section?: string }>;
};

function parseSection(value: string | undefined): SettingsSection {
  if (value === "github" || value === "editor" || value === "compile" || value === "apps") {
    return value;
  }
  return "account";
}

export default async function SettingsPage({ searchParams }: PageProps) {
  const { section: sectionParam } = await searchParams;
  const section = parseSection(sectionParam);
  const session = await auth();
  const userId = session!.user!.id!;
  const canListRepos = await hasRepoScope();
  const settings = await getUserSettings(userId);
  const scope = (session as { scope?: string } | null)?.scope;

  return (
    <div className="flex flex-col gap-8">
      <SectionHeader
        title="Settings"
        description="Manage your account, GitHub connection, and editor defaults."
      />
      <div className="grid gap-8 md:grid-cols-[200px_1fr]">
        <SettingsNav active={section} />
        <div>
          {section === "account" && (
            <AccountSection
              user={{
                id: userId,
                name: session!.user!.name,
                email: session!.user!.email,
                image: session!.user!.image,
              }}
            />
          )}
          {section === "github" && (
            <GitHubSection hasRepoScope={canListRepos} scope={scope} />
          )}
          {section === "editor" && (
            <EditorSection initialSettings={settings} />
          )}
          {section === "apps" && <AppsSection grants={await listGrants(userId)} />}
          {section === "compile" && (
            <CompileSection initialSettings={settings} />
          )}
        </div>
      </div>
    </div>
  );
}
