import NextAuth from "next-auth";
import GitHub from "next-auth/providers/github";
import { getToken } from "next-auth/jwt";
import type { NextRequest } from "next/server";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
      authorization: {
        params: { scope: "repo read:user user:email" },
      },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.access_token) {
        token.accessToken = account.access_token;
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
      return session;
    },
  },
});

/** Server-only helper for API routes — reads access token from encrypted JWT cookie */
export async function getAccessToken(req?: NextRequest) {
  const token = await getToken({
    req: req as never,
    secret: process.env.AUTH_SECRET,
  });
  return (token?.accessToken as string | undefined) ?? null;
}
