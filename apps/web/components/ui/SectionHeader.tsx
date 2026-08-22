export function SectionHeader(props: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-50">
          {props.title}
        </h1>
        {props.description && (
          <p className="mt-1 text-sm text-zinc-400">{props.description}</p>
        )}
      </div>
      {props.action}
    </div>
  );
}
