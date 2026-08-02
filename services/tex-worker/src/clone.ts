import { spawn } from "node:child_process";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

function cleanGithubUrl(owner: string, repo: string): string {
  return `https://github.com/${owner}/${repo}.git`;
}

function run(
  cmd: string,
  args: string[],
  opts: { cwd?: string; env?: NodeJS.ProcessEnv },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: opts.cwd,
      env: opts.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr.on("data", (d: Buffer) => {
      stderr += d.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `Command failed (${cmd} ${args.join(" ")}): exit ${code}${stderr ? `: ${stderr.slice(0, 2000)}` : ""}`,
        ),
      );
    });
  });
}

/**
 * Shallow-clone a GitHub repo using GIT_ASKPASS.
 * Scrubs origin URL immediately so the token never persists in .git/config.
 */
export async function cloneRepo(opts: {
  owner: string;
  repo: string;
  branch: string;
  targetDir: string;
  cloneToken: string;
}): Promise<void> {
  const cleanUrl = cleanGithubUrl(opts.owner, opts.repo);
  await mkdir(path.dirname(opts.targetDir), { recursive: true });
  await rm(opts.targetDir, { recursive: true, force: true });

  const askpassDir = path.join(
    path.dirname(opts.targetDir),
    `.askpass-${path.basename(opts.targetDir)}`,
  );
  await mkdir(askpassDir, { recursive: true });

  const askpassPath = path.join(askpassDir, "askpass.sh");
  const askpassScript = `#!/bin/sh
case "$1" in
  *Username*|*username*)
    printf '%s\\n' "x-access-token"
    ;;
  *)
    printf '%s\\n' "$GITLATEX_CLONE_TOKEN"
    ;;
esac
`;
  await writeFile(askpassPath, askpassScript, { encoding: "utf8" });
  await chmod(askpassPath, 0o755);

  try {
    await run(
      "git",
      [
        "clone",
        "--depth",
        "1",
        "--branch",
        opts.branch,
        cleanUrl,
        opts.targetDir,
      ],
      {
        env: {
          ...process.env,
          GIT_ASKPASS: askpassPath,
          GIT_TERMINAL_PROMPT: "0",
          GITLATEX_CLONE_TOKEN: opts.cloneToken,
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: "credential.helper",
          GIT_CONFIG_VALUE_0: "",
        },
      },
    );

    await run("git", ["remote", "set-url", "origin", cleanUrl], {
      cwd: opts.targetDir,
    });
  } finally {
    await rm(askpassDir, { recursive: true, force: true });
  }
}

export async function applyPatchFiles(
  workspaceDir: string,
  files: Record<string, string>,
): Promise<void> {
  for (const [rel, content] of Object.entries(files)) {
    if (
      rel.includes("..") ||
      path.isAbsolute(rel) ||
      rel.startsWith("/") ||
      rel.startsWith("\\")
    ) {
      throw new Error(`Unsafe patch path: ${rel}`);
    }
    const dest = path.join(workspaceDir, rel);
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, content, "utf8");
  }
}
