import { auth, signIn, signOut, hasRepoScope } from "@/lib/auth";
import { RepoPicker } from "@/components/RepoPicker";
import { ConnectRepos } from "@/components/ConnectRepos";

export default async function Home() {
  const session = await auth();

  if (session?.user) {
    const canListRepos = await hasRepoScope();

    return (
      <div className="flex flex-1 flex-col items-center bg-zinc-50 px-6 py-16 font-sans dark:bg-black">
        <main className="flex w-full max-w-lg flex-col items-center gap-8">
          <div className="flex w-full flex-col items-center gap-2 text-center">
            <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
              GitLaTeX
            </h1>
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              Signed in as {session.user.name ?? session.user.email ?? "GitHub user"}
            </p>
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/" });
              }}
            >
              <button
                type="submit"
                className="text-xs text-zinc-500 underline-offset-2 hover:underline dark:text-zinc-400"
              >
                Sign out
              </button>
            </form>
          </div>
          {canListRepos ? <RepoPicker /> : <ConnectRepos />}
        </main>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center bg-zinc-50 px-6 font-sans dark:bg-black">
      <main className="flex w-full max-w-lg flex-col items-center gap-8 text-center">
        <div className="flex flex-col gap-3">
          <h1 className="text-4xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
            GitLaTeX
          </h1>
          <p className="text-lg leading-7 text-zinc-600 dark:text-zinc-400">
            Edit LaTeX in any GitHub repo — compile, preview, commit.
          </p>
        </div>
        <form
          action={async () => {
            "use server";
            await signIn("github");
          }}
        >
          <button
            type="submit"
            className="inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Sign in with GitHub
          </button>
        </form>
      </main>
    </div>
  );
}
