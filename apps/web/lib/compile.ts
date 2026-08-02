import type { CompileJobData } from "@gitlatex/shared";
import { assertSafeRelPath } from "./workspace";

export function validateCompilePaths(
  mainFile: string,
  files: Record<string, string>,
): { mainFile: string; files: Record<string, string> } {
  const safeMain = assertSafeRelPath(mainFile);
  const safeFiles: Record<string, string> = {};
  for (const [rel, content] of Object.entries(files)) {
    const safeKey = assertSafeRelPath(rel);
    safeFiles[safeKey] = content;
  }
  return { mainFile: safeMain, files: safeFiles };
}

export function buildCompileJobPayload(input: {
  jobId: string;
  workspaceId: string;
  mainFile: string;
  owner: string;
  repo: string;
  branch: string;
  cloneToken?: string;
}): CompileJobData {
  const payload: CompileJobData = {
    jobId: input.jobId,
    workspaceId: input.workspaceId,
    mainFile: input.mainFile,
    patchKey: `patches/${input.jobId}.json`,
    owner: input.owner,
    repo: input.repo,
    branch: input.branch,
  };
  if (input.cloneToken) {
    payload.cloneToken = input.cloneToken;
  }
  return payload;
}
