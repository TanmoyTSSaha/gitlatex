export function StudioShell(props: {
  toolbar: React.ReactNode;
  banners?: React.ReactNode;
  sidebar: React.ReactNode;
  editor: React.ReactNode;
  preview: React.ReactNode;
  dialogs?: React.ReactNode;
}) {
  return (
    <div className="dark flex h-dvh flex-col bg-black text-zinc-50">
      {props.toolbar}
      {props.banners}
      {props.dialogs}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[auto_1fr_minmax(280px,40%)]">
        {props.sidebar}
        {props.editor}
        {props.preview}
      </div>
    </div>
  );
}
