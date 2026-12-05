import Link from "next/link";
import { cn } from "@/lib/cn";

export type SettingsSection = "account" | "github" | "editor" | "compile" | "apps";

const SECTIONS: { id: SettingsSection; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "github", label: "GitHub" },
  { id: "editor", label: "Editor" },
  { id: "compile", label: "Compile" },
  { id: "apps", label: "Connected apps" },
];

export function SettingsNav(props: { active: SettingsSection }) {
  return (
    <nav className="flex flex-col gap-1">
      {SECTIONS.map((section) => (
        <Link
          key={section.id}
          href={`/settings?section=${section.id}`}
          className={cn(
            "rounded-md px-3 py-2 text-left text-sm transition-colors",
            props.active === section.id
              ? "bg-zinc-900 text-zinc-50"
              : "text-zinc-400 hover:bg-zinc-900/60 hover:text-zinc-200",
          )}
        >
          {section.label}
        </Link>
      ))}
    </nav>
  );
}
