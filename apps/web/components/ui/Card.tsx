import { cn } from "@/lib/cn";

export function Card(props: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      className={cn(
        "rounded-lg border border-zinc-800 bg-zinc-950/60 transition-colors",
        props.onClick && "cursor-pointer hover:border-zinc-700 hover:bg-zinc-900/60",
        props.className,
      )}
      onClick={props.onClick}
      onKeyDown={
        props.onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") props.onClick?.();
            }
          : undefined
      }
      role={props.onClick ? "button" : undefined}
      tabIndex={props.onClick ? 0 : undefined}
    >
      {props.children}
    </div>
  );
}

export function CardBody(props: { children: React.ReactNode; className?: string }) {
  return <div className={cn("p-4", props.className)}>{props.children}</div>;
}
