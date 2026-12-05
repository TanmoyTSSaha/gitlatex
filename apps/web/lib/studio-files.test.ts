import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { keepEol, linkTarget } from "./studio-files";
import { renderMarkdownToHtml } from "./markdown";

describe("keepEol", () => {
  it("keeps a file's line endings", () => {
    assert.equal(keepEol("a\r\nb", "a\nc\nd"), "a\r\nc\r\nd");
    assert.equal(keepEol("a\nb", "a\nc"), "a\nc");
  });
});

describe("linkTarget", () => {
  const files = ["Notes.md", "docs/Notes.md", "docs/a b.md", "main.tex"];
  it("resolves wiki and relative links to repo files only", () => {
    assert.equal(linkTarget("notes", "docs/x.md", files, true), "docs/Notes.md");
    assert.equal(linkTarget("Notes", "x.md", files, true), "Notes.md");
    assert.equal(linkTarget("a%20b.md#top", "docs/x.md", files, false), "docs/a b.md");
    assert.equal(linkTarget("../main.tex", "docs/x.md", files, false), "main.tex");
    assert.equal(linkTarget("/dashboard", "x.md", files, false), null);
    assert.equal(linkTarget("%", "x.md", files, false), null);
  });
});

describe("markdown preview of untrusted files", () => {
  it("drops raw HTML and script URLs, and renders math", async () => {
    const html = await renderMarkdownToHtml(
      '<script>x</script>\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1)) [b](data:text/html,x) [[" onmouseover="y]] $x^2$',
    );
    assert.doesNotMatch(html, /<script|<img|href="(javascript|data):|<[^>]* onmouseover="/);
    assert.match(html, /class="katex"/);
  });
});
