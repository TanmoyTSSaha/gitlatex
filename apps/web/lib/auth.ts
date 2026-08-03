import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { getToken } from "next-auth/jwt";
import { cookies } from "next/headers";

/**
 * Identity scopes for sign-in. Repo access is granted later via
 * "Connect repositories" (OAuth re-consent) — same pattern as Vercel:
 * authenticate first, then grant repo access and pick a project in-app.
 */
export const GITHUB_IDENTITY_SCOPES = "read:user user:email";
export const GITHUB_REPO_SCOPES = "repo read:user user:email";

function trimEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value == null) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function sessionCookieName(): string {
  // Production on Vercel is always HTTPS → Auth.js prefixes __Secure-
  return process.env.NODE_ENV === "production"
    ? "__Secure-authjs.session-token"
    : "authjs.session-token";
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  // Required on Vercel / custom domains.
  trustHost: true,
  secret: trimEnv("AUTH_SECRET"),
  debug: process.env.AUTH_DEBUG === "true",
  providers: [
    GitHub({
      clientId: trimEnv("AUTH_GITHUB_ID"),
      clientSecret: trimEnv("AUTH_GITHUB_SECRET"),
      authorization: {
        params: { scope: GITHUB_IDENTITY_SCOPES },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
        token.scope = account.scope ?? GITHUB_IDENTITY_SCOPES;
      }
      if (profile && "id" in profile) {
        token.userId = String((profile as { id: number | string }).id);
      }
      return token;
    },
    async session({ session, token }) {
      // Presentational fields only — NEVER assign accessToken here
      if (session.user) {
        (session.user as { id?: string }).id = token.userId as string | undefined;
      }
      (session as { scope?: string }).scope = token.scope as string | undefined;
      return session;
    },
  },
});

/** Decode the Auth.js JWT using Next.js cookies (App Router–safe). */
async function readJwt() {
  const secret = trimEnv("AUTH_SECRET");
  if (!secret) return null;

  const cookieStore = await cookies();
  const cookieHeader = cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  if (!cookieHeader) return null;

  const salt = sessionCookieName();
  return getToken({
    req: { headers: { cookie: cookieHeader } } as never,
    secret,
    secureCookie: process.env.NODE_ENV === "production",
    salt,
  });
}

/** Server-only helper for API routes — reads access token from encrypted JWT cookie */
export async function getAccessToken(): Promise<string | null> {
  const token = await readJwt();
  return (token?.accessToken as string | undefined) ?? null;
}

/** True when the stored GitHub token includes repo access. */
export async function hasRepoScope(): Promise<boolean> {
  const token = await readJwt();
  if (!token?.accessToken) return false;
  // Legacy JWTs (before we stored scope) were issued with full repo access.
  if (token.scope == null || token.scope === "") return true;
  return String(token.scope).split(/[\s,]+/).includes("repo");
}
