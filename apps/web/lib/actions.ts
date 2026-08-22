"use server";

import { signIn, signOut, GITHUB_REPO_SCOPES } from "@/lib/auth";

export async function signOutAction() {
  await signOut({ redirectTo: "/" });
}

export async function connectReposAction() {
  await signIn(
    "github",
    { redirectTo: "/import" },
    { scope: GITHUB_REPO_SCOPES, prompt: "consent" },
  );
}

export async function signInAction() {
  await signIn("github", { redirectTo: "/dashboard" });
}
