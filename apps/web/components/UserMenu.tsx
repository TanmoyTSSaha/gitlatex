"use client";

import Link from "next/link";
import { useState } from "react";
import { signOutAction } from "@/lib/actions";

export function UserMenu(props: {
  user: {
    name?: string | null;
    email?: string | null;
    image?: string | null;
  };
}) {
  const [open, setOpen] = useState(false);
  const label = props.user.name ?? props.user.email ?? "Account";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-950 px-2 py-1.5 text-sm text-zinc-300 transition-colors hover:border-zinc-700 hover:text-zinc-50"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        {props.user.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={props.user.image}
            alt=""
            className="h-6 w-6 rounded-full"
          />
        ) : (
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-zinc-800 text-xs text-zinc-300">
            {label.charAt(0).toUpperCase()}
          </span>
        )}
        <span className="max-w-32 truncate">{label}</span>
      </button>
      {open && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-40"
            aria-label="Close menu"
            onClick={() => setOpen(false)}
          />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-2 w-48 rounded-lg border border-zinc-800 bg-zinc-950 py-1 shadow-xl"
          >
            <Link
              href="/settings"
              role="menuitem"
              className="block px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-50"
              onClick={() => setOpen(false)}
            >
              Settings
            </Link>
            <form action={signOutAction}>
              <button
                type="submit"
                role="menuitem"
                className="block w-full px-3 py-2 text-left text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-50"
              >
                Sign out
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
}
