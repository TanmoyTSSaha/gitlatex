import { signInAction } from "@/lib/actions";
import { LandingBackground } from "@/components/LandingBackground";
import { Button } from "@/components/ui/Button";

export default function LandingPage() {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center px-6 py-12 font-sans">
      <LandingBackground />
      <main className="relative z-10 flex w-full max-w-3xl flex-col items-center gap-10 text-center">
        <div className="flex flex-col gap-4">
          <h1 className="text-5xl font-semibold tracking-tight text-zinc-50 sm:text-6xl md:text-7xl">
            GitLaTeX
          </h1>
          <p className="mx-auto max-w-xl text-lg leading-relaxed text-zinc-400 sm:text-xl">
            Edit LaTeX in any GitHub repo — compile, preview, commit.
          </p>
        </div>
        <form action={signInAction}>
          <Button type="submit" size="lg">
            Sign in with GitHub
          </Button>
        </form>
      </main>
    </div>
  );
}
