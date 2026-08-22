import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildPgPoolConfig } from "./pg-pool.ts";

describe("buildPgPoolConfig", () => {
  it("strips sslmode=require so pg does not emit the verify-full SECURITY WARNING", () => {
    const config = buildPgPoolConfig(
      "postgresql://gitlatex:secret@ep-example.neon.tech/neondb?sslmode=require",
    );

    assert.equal(config.connectionString.includes("sslmode="), false);
    assert.deepEqual(config.ssl, { rejectUnauthorized: false });
  });

  it("keeps TLS disabled-verify for Neon hosts even without sslmode", () => {
    const config = buildPgPoolConfig(
      "postgresql://gitlatex:secret@ep-example.neon.tech/neondb",
    );

    assert.deepEqual(config.ssl, { rejectUnauthorized: false });
  });

  it("does not force SSL for local Postgres URLs", () => {
    const config = buildPgPoolConfig(
      "postgresql://gitlatex:gitlatex@localhost:5432/gitlatex",
    );

    assert.equal(config.ssl, undefined);
    assert.match(config.connectionString, /localhost/);
  });
});
