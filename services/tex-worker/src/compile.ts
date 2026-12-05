import { spawn } from "node:child_process";
import { access } from "node:fs/promises";
import path from "node:path";
import { assertSafeRelPath, resolveUnderRoot } from "@gitlatex/shared";

/**
 * The repo being compiled is untrusted: -norc stops its latexmkrc (Perl) running,
 * "./" stops a file name being read as an option, and no worker secrets are inherited.
 * shortcut: same user as the worker, so this is not a sandbox; isolate before opening sign-ups.
 */
export function latexmkInvocation(mainFile: string, env: NodeJS.ProcessEnv = process.env) {
  const keep = ["PATH", "HOME", "LANG", "TMPDIR"];
  return {
    args: ["-norc", "-pdf", "-interaction=nonstopmode", "-halt-on-error", `./${mainFile}`],
    env: Object.fromEntries(keep.flatMap((k) => (env[k] ? [[k, env[k]]] : []))) as NodeJS.ProcessEnv,
  };
}

export async function compileLatex(opts: {
  workspaceDir: string;
  mainFile: string;
  timeoutMs: number;
}): Promise<{ ok: boolean; pdfPath?: string; log: string }> {
  const safeMain = assertSafeRelPath(opts.mainFile);
  const main = resolveUnderRoot(opts.workspaceDir, safeMain);
  await access(main);

  const logChunks: string[] = [];
  let code: number;
  try {
    code = await new Promise<number>((resolve, reject) => {
      const { args, env } = latexmkInvocation(safeMain);
      const child = spawn("latexmk", args, { cwd: opts.workspaceDir, env });
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        reject(new Error("compile timeout"));
      }, opts.timeoutMs);
      child.stdout.on("data", (d: Buffer) => logChunks.push(String(d)));
      child.stderr.on("data", (d: Buffer) => logChunks.push(String(d)));
      child.on("error", (err) => {
        clearTimeout(timer);
        reject(err);
      });
      child.on("close", (c) => {
        clearTimeout(timer);
        resolve(c ?? 1);
      });
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, log: `${logChunks.join("")}\n${message}` };
  }

  const pdfBeside = path.join(
    opts.workspaceDir,
    safeMain.replace(/\.tex$/i, ".pdf"),
  );
  const pdfBasename = path.join(
    opts.workspaceDir,
    path.basename(safeMain).replace(/\.tex$/i, ".pdf"),
  );

  let pdfPath: string | undefined;
  for (const candidate of [pdfBeside, pdfBasename]) {
    try {
      await access(candidate);
      pdfPath = candidate;
      break;
    } catch {
      // try next
    }
  }

  const ok = code === 0 && !!pdfPath;
  return {
    ok,
    pdfPath: ok ? pdfPath : undefined,
    log: logChunks.join(""),
  };
}
