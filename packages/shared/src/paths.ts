import path from "node:path";

/**
 * Reject path traversal, absolute paths, and null bytes.
 * Returns the trimmed relative path on success.
 */
export function assertSafeRelPath(rel: string): string {
  if (typeof rel !== "string") {
    throw new Error("Path must be a string");
  }
  const trimmed = rel.trim();
  if (!trimmed) {
    throw new Error("Path must not be empty");
  }
  if (trimmed.includes("\0")) {
    throw new Error("Path must not contain null bytes");
  }
  if (path.isAbsolute(trimmed) || trimmed.startsWith("/") || trimmed.startsWith("\\")) {
    throw new Error("Path must be relative");
  }
  // Windows drive / UNC
  if (/^[a-zA-Z]:[\\/]/.test(trimmed) || trimmed.startsWith("\\\\")) {
    throw new Error("Path must be relative");
  }
  const segments = trimmed.split(/[/\\]/);
  if (segments.some((s) => s === "..")) {
    throw new Error("Path must not contain '..'");
  }
  return trimmed;
}

/**
 * Resolve `rel` under `root`, ensuring the result cannot escape the root.
 */
export function resolveUnderRoot(root: string, rel: string): string {
  const safe = assertSafeRelPath(rel);
  const rootResolved = path.resolve(root);
  const resolved = path.resolve(rootResolved, safe);
  const prefix = rootResolved.endsWith(path.sep)
    ? rootResolved
    : rootResolved + path.sep;
  if (resolved !== rootResolved && !resolved.startsWith(prefix)) {
    throw new Error("Path escapes workspace root");
  }
  return resolved;
}
