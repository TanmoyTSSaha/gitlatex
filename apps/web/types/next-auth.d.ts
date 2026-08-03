import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    scope?: string;
    user: DefaultSession["user"] & {
      id?: string;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    accessToken?: string;
    scope?: string;
    userId?: string;
  }
}
