import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getUserSettings } from "@/lib/user-settings";
import { StudioBrowser } from "@/components/StudioBrowser";

type PageProps = {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ branch?: string }>;
};

export default async function StudioPage({ params, searchParams }: PageProps) {
  const { owner, repo } = await params;
  const { branch } = await searchParams;
  const session = await auth();
  // The layout redirects too, but the page renders alongside it.
  if (!session?.user?.id) redirect("/");
  const userId = session.user.id;
  const settings = await getUserSettings(userId);

  return (
    <StudioBrowser
      owner={owner}
      repo={repo}
      branch={branch?.trim() || "main"}
      settings={settings}
    />
  );
}
