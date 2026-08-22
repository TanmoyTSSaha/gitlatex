import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Pool } from "pg";
import { buildPgPoolConfig } from "@gitlatex/shared";

describe("pg Pool SSL config", () => {
  it("does not emit the sslmode SECURITY WARNING for Vercel Postgres URLs", async () => {
    const warnings: string[] = [];
    const onWarning = (warning: Error) => {
      warnings.push(warning.message);
    };
    process.on("warning", onWarning);
    const pool = new Pool({
      ...buildPgPoolConfig(
        "postgresql://gitlatex:secret@ep-example.neon.tech/neondb?sslmode=require",
      ),
      max: 1,
    });
    try {
      await Promise.resolve();
      assert.equal(
        warnings.some((msg) => /SECURITY WARNING|sslmode/i.test(msg)),
        false,
        warnings.join("\n"),
      );
    } finally {
      process.off("warning", onWarning);
      await pool.end();
    }
  });
});
