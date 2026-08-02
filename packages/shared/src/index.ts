import { z } from "zod";

export { assertSafeRelPath, resolveUnderRoot } from "./paths.js";

export const CompileRequestSchema = z.object({
  workspaceId: z.string().min(1),
  mainFile: z.string().min(1),
  files: z.record(z.string(), z.string()).default({}),
});

export type CompileRequest = z.infer<typeof CompileRequestSchema>;

export const SaveModeSchema = z.enum(["current_branch", "new_branch"]);

export const SaveRequestSchema = z
  .object({
    workspaceId: z.string().min(1),
    mode: SaveModeSchema,
    commitMessage: z.string().min(1).max(500),
    newBranchName: z.string().min(1).optional(),
    openPullRequest: z.boolean().default(false),
    baseBranch: z.string().min(1).optional(),
    files: z.record(z.string(), z.string()).default({}),
  })
  .superRefine((val, ctx) => {
    if (val.mode === "new_branch" && !val.newBranchName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "newBranchName is required when mode is new_branch",
        path: ["newBranchName"],
      });
    }
    if (val.openPullRequest && val.mode !== "new_branch") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "openPullRequest requires mode new_branch",
        path: ["openPullRequest"],
      });
    }
  });

export type SaveRequest = z.infer<typeof SaveRequestSchema>;

export const CompileJobDataSchema = z.object({
  jobId: z.string().min(1),
  workspaceId: z.string().min(1),
  mainFile: z.string().min(1),
  patchKey: z.string().min(1),
  owner: z.string().min(1),
  repo: z.string().min(1),
  branch: z.string().min(1),
  /** Short-lived GitHub token for shallow clone (MVP). Prefer Redis TLS. */
  cloneToken: z.string().min(1).optional(),
});

export type CompileJobData = z.infer<typeof CompileJobDataSchema>;
