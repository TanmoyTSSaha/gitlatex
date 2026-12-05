import { keepEol } from "./studio-files";

/** Replace the single occurrence of oldText, keeping the file's line endings. */
export function editText(content: string, oldText: string, newText: string): string {
  const parts = content.split(keepEol(content, oldText));
  if (parts.length === 1) throw new Error("old_text was not found in the file");
  if (parts.length > 2) {
    throw new Error(`old_text occurs ${parts.length - 1} times; include more surrounding text`);
  }
  return parts.join(keepEol(content, newText));
}
