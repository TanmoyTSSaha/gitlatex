import { StudioBrowser } from "@/components/StudioBrowser";

type PageProps = {
  params: Promise<{ owner: string; repo: string }>;
  searchParams: Promise<{ branch?: string }>;
};

export default async function StudioPage({ params, searchParams }: PageProps) {
  const { owner, repo } = await params;
  const { branch } = await searchParams;

  return (
    <StudioBrowser
      owner={owner}
      repo={repo}
      branch={branch?.trim() || "main"}
    />
  );
}
