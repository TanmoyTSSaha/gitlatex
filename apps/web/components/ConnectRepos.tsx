import { signIn, GITHUB_REPO_SCOPES } from "@/lib/auth";

/**
 * Second step after identity login (Vercel-style):
 * user grants repo access, then picks a repo inside the app.
 */
export function ConnectRepos() {
  return (
    <div className="flex w-full max-w-lg flex-col items-center gap-4 text-center">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">
          Import a project
        </h2>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Connect GitHub repositories, then choose which one to open in GitLaTeX.
        </p>
      </div>
      <form
        action={async () => {
          "use server";
          await signIn(
            "github",
            { redirectTo: "/" },
            { scope: GITHUB_REPO_SCOPES, prompt: "consent" },
          );
        }}
      >
        <button
          type="submit"
          className="inline-flex h-11 items-center justify-center rounded-full bg-zinc-900 px-6 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          Connect repositories
        </button>
      </form>
    </div>
  );
}
