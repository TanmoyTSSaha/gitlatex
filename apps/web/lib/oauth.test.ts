import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  decryptToken,
  encryptToken,
  isAllowedRedirectUri,
  redirectMatches,
  sha256,
  verifyPkce,
} from "./oauth";
import { editText } from "./mcp-edit";

describe("MCP login rules", () => {
  it("checks PKCE", () => {
    const verifier = "a".repeat(43);
    assert.ok(verifyPkce(verifier, sha256(verifier)));
    assert.ok(!verifyPkce("b".repeat(43), sha256(verifier)));
    assert.ok(!verifyPkce("short", sha256("short")));
  });

  it("allows only safe redirect URIs, any port on loopback only", () => {
    assert.ok(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback"));
    assert.ok(isAllowedRedirectUri("cursor://anysphere.cursor-mcp/oauth/callback"));
    for (const bad of ["javascript:alert(1)", "http://evil.example/cb", "data:text/html,x", "x"]) {
      assert.ok(!isAllowedRedirectUri(bad), bad);
    }
    const local = ["http://localhost:3118/callback"];
    assert.ok(redirectMatches(local, "http://localhost:50000/callback"));
    assert.ok(!redirectMatches(local, "http://localhost:50000/other"));
    assert.ok(!redirectMatches(["https://a.example/cb"], "https://a.example:444/cb"));
  });

  it("encrypts the GitHub token and rejects a wrong key", () => {
    const sealed = encryptToken("gho_example", "secret-one");
    assert.ok(!sealed.includes("gho_example"));
    assert.equal(decryptToken(sealed, "secret-one"), "gho_example");
    assert.throws(() => decryptToken(sealed, "secret-two"));
  });
});

describe("editText", () => {
  it("replaces a unique match, keeping CRLF and literal $", () => {
    assert.equal(editText("a\r\nb\r\nc", "a\nb", "x $& y\nz"), "x $& y\r\nz\r\nc");
  });
  it("refuses missing or repeated text", () => {
    assert.throws(() => editText("abc", "z", "y"), /not found/);
    assert.throws(() => editText("aa", "a", "y"), /2 times/);
  });
});
