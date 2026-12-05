// Pure rules for the studio's open files.

/** CodeMirror reports "\n"; give a CRLF file its line endings back so a save doesn't rewrite every line. */
export function keepEol(original: string, edited: string): string {
  return original.includes("\r\n") ? edited.replace(/\r?\n/g, "\r\n") : edited;
}

/** The repo file a [[wiki]] or relative Markdown link points at, or null. */
export function linkTarget(
  link: string,
  from: string,
  files: string[],
  wiki: boolean,
): string | null {
  const folder = from.split("/").slice(0, -1);
  if (wiki) {
    const wanted = `${link.trim()}.md`.toLowerCase();
    const hits = files.filter((f) => f.split("/").pop()!.toLowerCase() === wanted);
    const beside = [...folder, wanted].join("/").toLowerCase();
    return hits.find((f) => f.toLowerCase() === beside) ?? hits[0] ?? null;
  }
  let path: string;
  try {
    path = decodeURIComponent(link.split(/[?#]/)[0]!);
  } catch {
    return null;
  }
  if (!path) return null;
  const out = path.startsWith("/") ? [] : [...folder];
  for (const part of path.split("/")) {
    if (part === "..") out.pop();
    else if (part && part !== ".") out.push(part);
  }
  const resolved = out.join("/");
  return files.includes(resolved) ? resolved : null;
}
