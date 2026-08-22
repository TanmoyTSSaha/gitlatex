import { cn } from "@/lib/cn";

export function Badge(props: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-xs text-zinc-400",
        props.className,
      )}
    >
      {props.children}
    </span>
  );
}
