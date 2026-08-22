import Link from "next/link";
import { UserMenu } from "@/components/UserMenu";

export function AppShell(props: {
  children: React.ReactNode;
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}) {
  return (
    <div className="dark app-page flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-black/80 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-8">
            <Link
              href="/dashboard"
              className="text-sm font-semibold tracking-tight text-zinc-50"
            >
              GitLaTeX
            </Link>
            <nav className="flex items-center gap-1">
              <Link
                href="/dashboard"
                className="rounded-md px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-50"
              >
                Dashboard
              </Link>
              <Link
                href="/import"
                className="rounded-md px-3 py-1.5 text-sm text-zinc-400 transition-colors hover:bg-zinc-900 hover:text-zinc-50"
              >
                Import
              </Link>
            </nav>
          </div>
          <UserMenu user={props.user} />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {props.children}
      </main>
    </div>
  );
}
