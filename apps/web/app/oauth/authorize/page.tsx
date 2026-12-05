// Consent screen: an AI agent asks to read and edit the signed-in user's projects.
import { redirect } from "next/navigation";
import { auth, getAccessToken, hasRepoScope, signIn, GITHUB_REPO_SCOPES } from "@/lib/auth";
import { redirectMatches } from "@/lib/oauth";
import { createCode, getClient } from "@/lib/oauth-store";
import { Button } from "@/components/ui/Button";

type Params = Record<string, string | undefined>;

const NAMES = [
  "response_type",
  "client_id",
  "redirect_uri",
  "state",
  "code_challenge",
  "code_challenge_method",
] as const;

async function validate(params: Params) {
  const client = params.client_id ? await getClient(params.client_id) : null;
  const redirectUri = params.redirect_uri ?? "";
  if (!client || !redirectMatches(client.redirect_uris, redirectUri)) return null;
  if (params.response_type !== "code" || params.code_challenge_method !== "S256") return null;
  if (!params.code_challenge) return null;
  return { client, redirectUri, codeChallenge: params.code_challenge };
}

const read = (form: FormData): Params =>
  Object.fromEntries(NAMES.map((n) => [n, (form.get(n) as string | null) ?? undefined]));

const here = (params: Params) =>
  `/oauth/authorize?${new URLSearchParams(
    NAMES.flatMap((n) => (params[n] ? [[n, params[n]!]] : [])),
  )}`;

async function connectAction(form: FormData) {
  "use server";
  await signIn("github", { redirectTo: here(read(form)) }, { scope: GITHUB_REPO_SCOPES });
}

async function decideAction(form: FormData) {
  "use server";
  const params = read(form);
  const request = await validate(params);
  const userId = (await auth())?.user?.id;
  const githubToken = await getAccessToken();
  if (!request || !userId || !githubToken) redirect(here(params));

  const target = new URL(request.redirectUri);
  if (form.get("decision") === "approve" && (await hasRepoScope())) {
    target.searchParams.set(
      "code",
      await createCode({
        userId,
        clientId: request.client.id,
        githubToken,
        redirectUri: request.redirectUri,
        codeChallenge: request.codeChallenge,
      }),
    );
  } else {
    target.searchParams.set("error", "access_denied");
  }
  if (params.state) target.searchParams.set("state", params.state);
  redirect(target.href);
}

export default async function AuthorizePage(props: { searchParams: Promise<Params> }) {
  const params = await props.searchParams;
  const request = await validate(params);
  const session = await auth();
  const ready = Boolean(session?.user?.id) && (await hasRepoScope());
  const target = request ? new URL(request.redirectUri) : null;

  const hidden = NAMES.map(
    (n) => params[n] && <input key={n} type="hidden" name={n} value={params[n]} />,
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-6 px-4">
      {!request || !target ? (
        <p className="text-sm text-zinc-300" role="alert">
          This connection request is not valid. Start again from your AI app.
        </p>
      ) : (
        <>
          <h1 className="text-lg font-medium text-zinc-50">
            Connect {request.client.name} to GitLaTeX?
          </h1>
          <p className="text-sm text-zinc-400">
            It will be able to read your imported projects and <strong>commit changes</strong> to
            their branches. GitLaTeX will store your GitHub token, encrypted, until you disconnect
            it in Settings.
          </p>
          <p className="text-sm text-zinc-400">
            The app named itself. You will be sent back to{" "}
            <span className="font-mono text-zinc-200">{target.host || target.protocol}</span> —
            approve only if you just started this.
          </p>
          {ready ? (
            <form action={decideAction} className="flex gap-3">
              {hidden}
              <Button type="submit" name="decision" value="approve" size="sm">
                Approve
              </Button>
              <Button type="submit" name="decision" value="deny" variant="ghost" size="sm">
                Deny
              </Button>
            </form>
          ) : (
            <form action={connectAction}>
              {hidden}
              <Button type="submit" size="sm">
                Sign in with GitHub and connect repositories
              </Button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
