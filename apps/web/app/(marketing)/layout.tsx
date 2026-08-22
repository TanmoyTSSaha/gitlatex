import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "GitLaTeX — Edit LaTeX in GitHub",
  description:
    "Edit LaTeX in any GitHub repo — compile, preview, commit.",
};

export default function MarketingLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="dark overflow-hidden">{children}</div>
  );
}
